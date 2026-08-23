"use node";

import { action, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import pdfParse from "pdf-parse";
import * as mammoth from "mammoth";
import { MODELS, RAG_CONFIG } from "../lib/constants";
import { requireSuperadminAction } from "./authHelpers";

const CHUNK_SIZE = RAG_CONFIG.chunkSize;
const CHUNK_OVERLAP = RAG_CONFIG.chunkOverlap;
const EMBEDDING_MODEL = MODELS.embedding;
const EMBEDDING_DIMENSIONS = RAG_CONFIG.embeddingDimensions;
const EMBEDDING_BATCH_SIZE = 20;
const CHUNK_STORE_BATCH_SIZE = 50;
const CONTEXT_SUMMARY_BATCH_SIZE = 5;

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY!;

// Map a stored fileType (MIME type or short form) to a canonical image
// media_type for the Anthropic vision API, or null if it is not an image.
function imageMediaType(fileType: string): string | null {
  const ft = fileType.toLowerCase();
  if (ft === "image/png" || ft === "png") return "image/png";
  if (ft === "image/jpeg" || ft === "image/jpg" || ft === "jpg" || ft === "jpeg")
    return "image/jpeg";
  if (ft === "image/webp" || ft === "webp") return "image/webp";
  if (ft === "image/gif" || ft === "gif") return "image/gif";
  return null;
}

const VISION_PROMPT = `You are describing a diagram, schematic, chart, or figure from a university course document so it can be retrieved and reasoned about as text.

Write a thorough, self-contained description in plain prose. Cover:
- The title or caption, if present.
- Every labeled component, part, axis, and node, with its label.
- The relationships, connections, or flow between components.
- Axes, units, scales, and any quantitative values shown.
- A verbatim transcription of any visible text, numbers, or equations.

Do not add a preamble or commentary. Start directly with the description.`;

// Describe an image with Claude vision and return the description as text.
// The description is treated as the chunk content and embedded normally.
async function describeImage(
  fileBuffer: ArrayBuffer,
  mediaType: string,
  model: string
): Promise<string> {
  const base64 = Buffer.from(fileBuffer).toString("base64");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType,
                data: base64,
              },
            },
            { type: "text", text: VISION_PROMPT },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Vision API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  return data.content[0].text;
}

// Exported for reuse by the continuous Drive sync re-ingest path
// (convex/driveSync.ts), which stages chunks for an atomic swap instead of
// going through processDocument.
export async function extractText(
  fileBuffer: ArrayBuffer,
  fileType: string
): Promise<string> {
  const buffer = Buffer.from(fileBuffer);

  if (fileType === "application/pdf" || fileType === "pdf") {
    const result = await pdfParse(buffer);
    return result.text;
  }

  if (
    fileType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    fileType === "docx"
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  // TXT, MD, and other text formats
  return buffer.toString("utf-8");
}

export async function splitText(text: string): Promise<string[]> {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
    separators: ["\n\n", "\n", ". ", " ", ""],
  });
  const docs = await splitter.createDocuments([text]);
  return docs.map((doc) => doc.pageContent);
}

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  const allEmbeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);

    const response = await fetch(
      "https://openrouter.ai/api/v1/embeddings",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: EMBEDDING_MODEL,
          input: batch,
          dimensions: EMBEDDING_DIMENSIONS,
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Embedding API error (${response.status}): ${errorText}`
      );
    }

    const data = await response.json();
    const batchEmbeddings = data.data
      .sort((a: { index: number }, b: { index: number }) => a.index - b.index)
      .map((item: { embedding: number[] }) => item.embedding);

    allEmbeddings.push(...batchEmbeddings);
  }

  return allEmbeddings;
}

async function generateContextSummary(
  chunkText: string,
  documentTitle: string,
  category: string
): Promise<string> {
  const prompt = `This chunk is from a course document titled "${documentTitle}" (Category: ${category}).

Provide a 1-2 sentence summary of what context this chunk covers, written as if explaining to someone what section of the document this comes from.

Chunk:
${chunkText}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELS.utility,
      max_tokens: 150,
      temperature: 0,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Anthropic API error: ${response.status}`);
  }

  const data = await response.json();
  return data.content[0].text;
}

export async function generateContextSummaries(
  chunkTexts: string[],
  documentTitle: string,
  category: string
): Promise<(string | undefined)[]> {
  const summaries: (string | undefined)[] = new Array(chunkTexts.length);

  // Process in batches to manage rate limits
  for (let i = 0; i < chunkTexts.length; i += CONTEXT_SUMMARY_BATCH_SIZE) {
    const batch = chunkTexts.slice(i, i + CONTEXT_SUMMARY_BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (text, batchIdx) => {
        try {
          return await generateContextSummary(text, documentTitle, category);
        } catch {
          console.warn(
            `Failed to generate context summary for chunk ${i + batchIdx}`
          );
          return undefined;
        }
      })
    );
    for (let j = 0; j < batchResults.length; j++) {
      summaries[i + j] = batchResults[j];
    }
  }

  return summaries;
}

export const processDocument = internalAction({
  args: {
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    // Set status to processing
    await ctx.runMutation(internal.documents.updateStatus, {
      id: args.documentId,
      status: "processing",
    });

    try {
      // Fetch the document record
      const doc = await ctx.runQuery(internal.documents.getInternal, {
        id: args.documentId,
      });
      if (!doc) {
        throw new Error("Document not found");
      }

      // Download the file from Convex storage
      const fileUrl = await ctx.storage.getUrl(doc.storageId);
      if (!fileUrl) {
        throw new Error("File not found in storage");
      }
      const fileResponse = await fetch(fileUrl);
      const fileBuffer = await fileResponse.arrayBuffer();

      // Extract text from the file. For image documents, run Claude vision
      // to produce a text description and keep a reference to the original
      // image so it can be re-displayed in the source drawer.
      const mediaTypeForVision = imageMediaType(doc.fileType);
      const isImage = mediaTypeForVision !== null;
      const chunkImageStorageId: Id<"_storage"> | undefined = isImage
        ? doc.storageId
        : undefined;

      let text: string;
      if (isImage) {
        const course = await ctx.runQuery(internal.courses.getInternal, {
          courseId: doc.courseId,
        });
        const visionModel = course?.settings.visionModel ?? MODELS.vision;
        text = await describeImage(fileBuffer, mediaTypeForVision, visionModel);
      } else {
        text = await extractText(fileBuffer, doc.fileType);
      }
      if (!text.trim()) {
        throw new Error("No text content could be extracted from the file");
      }

      // Persist a preview so admins can verify extraction worked
      await ctx.runMutation(internal.documents.setExtractionPreview, {
        id: args.documentId,
        preview: text.slice(0, 2000),
        charCount: text.length,
      });

      // Split text into chunks
      const chunkTexts = await splitText(text);
      if (chunkTexts.length === 0) {
        throw new Error("Text splitting produced no chunks");
      }

      // Generate context summaries for each chunk
      const category = doc.category ?? "General";
      const contextSummaries = await generateContextSummaries(
        chunkTexts,
        doc.title,
        category
      );

      // Prepend context to chunk text before embedding
      const textsForEmbedding = chunkTexts.map((text, i) => {
        const summary = contextSummaries[i];
        return summary ? `Context: ${summary}\n\n${text}` : text;
      });

      // Generate embeddings for all chunks (with context prepended)
      const embeddings = await getEmbeddings(textsForEmbedding);

      // Store chunks in batches
      let totalStored = 0;
      for (let i = 0; i < chunkTexts.length; i += CHUNK_STORE_BATCH_SIZE) {
        const batchChunks = chunkTexts
          .slice(i, i + CHUNK_STORE_BATCH_SIZE)
          .map((content, batchIdx) => ({
            documentId: args.documentId,
            courseId: doc.courseId,
            content,
            contextSummary: contextSummaries[i + batchIdx],
            metadata: {
              chunkIndex: i + batchIdx,
              mediaType: (isImage ? "diagram" : "text") as
                | "diagram"
                | "text",
              ...(chunkImageStorageId
                ? { imageStorageId: chunkImageStorageId }
                : {}),
            },
            embedding: embeddings[i + batchIdx],
            embeddingModel: EMBEDDING_MODEL,
          }));

        await ctx.runMutation(internal.chunks.storeChunks, {
          chunks: batchChunks,
        });
        totalStored += batchChunks.length;
      }

      // Update document status to ready
      await ctx.runMutation(internal.documents.updateStatus, {
        id: args.documentId,
        status: "ready",
        chunkCount: totalStored,
      });
    } catch (error) {
      // Clean up any partial chunks
      await ctx.runMutation(internal.chunks.deleteByDocument, {
        documentId: args.documentId,
      });

      // Set status to error
      await ctx.runMutation(internal.documents.updateStatus, {
        id: args.documentId,
        status: "error",
        errorMessage:
          error instanceof Error ? error.message : "Unknown error occurred",
      });
    }
  },
});

export const reprocessCourse = action({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireSuperadminAction(ctx);
    // Set status to running
    await ctx.runMutation(internal.courses.setReembedStatus, {
      courseId: args.courseId,
      reembedStatus: "running",
      reembedProgress: 0,
    });

    try {
      // Get all ready docs for this course
      const documents: { _id: Id<"documents"> }[] = await ctx.runQuery(
        internal.documents.listReadyByCourse,
        { courseId: args.courseId }
      );

      if (documents.length === 0) {
        await ctx.runMutation(internal.courses.setReembedStatus, {
          courseId: args.courseId,
          reembedStatus: "complete",
          reembedProgress: 100,
        });
        return;
      }

      for (const doc of documents) {
        // Delete existing chunks
        await ctx.runMutation(internal.chunks.deleteByDocument, {
          documentId: doc._id,
        });

        // Reprocess
        await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
          documentId: doc._id,
        });
      }

      // Schedule completion check
      await ctx.scheduler.runAfter(
        10000,
        internal.ingest.checkReembedComplete,
        {
          courseId: args.courseId,
          expectedCount: documents.length,
          retryCount: 0,
        }
      );
    } catch (error) {
      await ctx.runMutation(internal.courses.setReembedStatus, {
        courseId: args.courseId,
        reembedStatus: "error",
      });
    }
  },
});

export const checkReembedComplete = internalAction({
  args: {
    courseId: v.id("courses"),
    expectedCount: v.number(),
    retryCount: v.number(),
  },
  handler: async (ctx, args) => {
    const MAX_RETRIES = 30;

    const docs: { _id: Id<"documents">; status: string }[] =
      await ctx.runQuery(internal.documents.listReadyByCourse, {
        courseId: args.courseId,
      });

    const allDocs: { _id: Id<"documents">; status: string }[] =
      await ctx.runQuery(internal.documents.listByCourse, {
        courseId: args.courseId,
      });

    const readyCount = allDocs.filter((d) => d.status === "ready").length;
    const errorCount = allDocs.filter((d) => d.status === "error").length;
    const progress = Math.round(
      ((readyCount + errorCount) / Math.max(args.expectedCount, 1)) * 100
    );

    await ctx.runMutation(internal.courses.setReembedStatus, {
      courseId: args.courseId,
      reembedStatus: "running",
      reembedProgress: Math.min(progress, 99),
    });

    if (readyCount + errorCount >= args.expectedCount) {
      await ctx.runMutation(internal.courses.setReembedStatus, {
        courseId: args.courseId,
        reembedStatus: errorCount > 0 ? "error" : "complete",
        reembedProgress: 100,
      });
      return;
    }

    if (args.retryCount >= MAX_RETRIES) {
      await ctx.runMutation(internal.courses.setReembedStatus, {
        courseId: args.courseId,
        reembedStatus: "error",
        reembedProgress: progress,
      });
      return;
    }

    // Re-schedule check
    await ctx.scheduler.runAfter(
      10000,
      internal.ingest.checkReembedComplete,
      {
        courseId: args.courseId,
        expectedCount: args.expectedCount,
        retryCount: args.retryCount + 1,
      }
    );
  },
});

// ── Phase 5: parse an uploaded student submission ─────────────────
// Reuses the same extraction path as documents (text + image vision), then
// stores the extracted text on the studentWork row for the review route.
export const parseStudentWork = internalAction({
  args: { workId: v.id("studentWork") },
  handler: async (ctx, args) => {
    const work = await ctx.runQuery(internal.studentWork.getInternal, {
      workId: args.workId,
    });
    if (!work) return;

    try {
      const fileUrl = await ctx.storage.getUrl(work.storageId);
      if (!fileUrl) {
        throw new Error("File not found in storage");
      }
      const fileResponse = await fetch(fileUrl);
      const fileBuffer = await fileResponse.arrayBuffer();

      const mediaTypeForVision = imageMediaType(work.fileType);
      let text: string;
      if (mediaTypeForVision) {
        const course = await ctx.runQuery(internal.courses.getInternal, {
          courseId: work.courseId,
        });
        const visionModel = course?.settings.visionModel ?? MODELS.vision;
        text = await describeImage(fileBuffer, mediaTypeForVision, visionModel);
      } else {
        text = await extractText(fileBuffer, work.fileType);
      }

      if (!text.trim()) {
        throw new Error("No text content could be extracted from the file");
      }

      await ctx.runMutation(internal.studentWork.setParsed, {
        workId: args.workId,
        extractedText: text,
        extractedCharCount: text.length,
      });
    } catch (error) {
      await ctx.runMutation(internal.studentWork.setParseError, {
        workId: args.workId,
        errorMessage:
          error instanceof Error ? error.message : "Failed to parse submission",
      });
    }
  },
});

export const reprocessAllDocuments = internalAction({
  args: {},
  handler: async (ctx): Promise<{ reprocessed: number }> => {
    // Get all ready documents
    const documents: { _id: Id<"documents"> }[] = await ctx.runQuery(
      internal.documents.listReady
    );

    for (const doc of documents) {
      // Delete existing chunks
      await ctx.runMutation(internal.chunks.deleteByDocument, {
        documentId: doc._id,
      });

      // Reprocess (stagger to avoid rate limits)
      await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
        documentId: doc._id,
      });
    }

    return { reprocessed: documents.length };
  },
});
