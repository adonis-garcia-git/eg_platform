"use node";

import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import pdfParse from "pdf-parse";
import * as mammoth from "mammoth";

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;
const EMBEDDING_MODEL = "qwen/qwen3-embedding-8b";
const EMBEDDING_DIMENSIONS = 1536;
const EMBEDDING_BATCH_SIZE = 20;
const CHUNK_STORE_BATCH_SIZE = 50;

async function extractText(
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

async function splitText(text: string): Promise<string[]> {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
    separators: ["\n\n", "\n", ". ", " ", ""],
  });
  const docs = await splitter.createDocuments([text]);
  return docs.map((doc) => doc.pageContent);
}

async function getEmbeddings(texts: string[]): Promise<number[][]> {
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

      // Extract text from the file
      const text = await extractText(fileBuffer, doc.fileType);
      if (!text.trim()) {
        throw new Error("No text content could be extracted from the file");
      }

      // Split text into chunks
      const chunkTexts = await splitText(text);
      if (chunkTexts.length === 0) {
        throw new Error("Text splitting produced no chunks");
      }

      // Generate embeddings for all chunks
      const embeddings = await getEmbeddings(chunkTexts);

      // Store chunks in batches
      let totalStored = 0;
      for (let i = 0; i < chunkTexts.length; i += CHUNK_STORE_BATCH_SIZE) {
        const batchChunks = chunkTexts
          .slice(i, i + CHUNK_STORE_BATCH_SIZE)
          .map((content, batchIdx) => ({
            documentId: args.documentId,
            courseId: doc.courseId,
            content,
            metadata: {
              chunkIndex: i + batchIdx,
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
