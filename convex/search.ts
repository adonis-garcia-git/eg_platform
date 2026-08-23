import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { requireAdminAction } from "./authHelpers";
import { MODELS, RAG_CONFIG } from "../lib/constants";

type ChunkWithScore = Doc<"chunks"> & {
  _score: number;
  documentTitle: string;
};

export const vectorSearch = action({
  args: {
    embedding: v.array(v.float64()),
    courseId: v.id("courses"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<ChunkWithScore[]> => {
    const limit = args.limit ?? 8;

    const results = await ctx.vectorSearch("chunks", "by_embedding", {
      vector: args.embedding,
      limit,
      filter: (q) => q.eq("courseId", args.courseId),
    });

    const chunksWithDocs: (ChunkWithScore | null)[] = await Promise.all(
      results.map(async (result) => {
        const chunk: Doc<"chunks"> | null = await ctx.runQuery(
          internal.chunks.getById,
          { id: result._id }
        );
        // Pending chunks are staged replacements mid-swap — never serve them.
        if (!chunk || chunk.pending) return null;

        const doc: Doc<"documents"> | null = await ctx.runQuery(
          internal.documents.getInternal,
          { id: chunk.documentId }
        );

        return {
          ...chunk,
          _score: result._score,
          documentTitle: doc?.title ?? "Unknown Document",
        };
      })
    );

    return chunksWithDocs.filter(
      (c): c is ChunkWithScore => c !== null
    );
  },
});

export interface TestSearchResult {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  score: number;
  chunkIndex: number;
  contextSummary?: string;
  content: string;
}

export interface TestSearchResponse {
  results: TestSearchResult[];
  latencyMs: number;
  embeddingDimensions: number;
  threshold: number;
  limit: number;
}

export const testSearch = action({
  args: {
    query: v.string(),
    courseId: v.id("courses"),
    limit: v.optional(v.number()),
    similarityThreshold: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<TestSearchResponse> => {
    await requireAdminAction(ctx);

    const limit = args.limit ?? RAG_CONFIG.retrievalLimit;
    const threshold = args.similarityThreshold ?? 0; // default: show everything

    const start = Date.now();

    // Embed the query directly via OpenRouter (mirror lib/rag flow).
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY is not configured");
    }

    const embedRes = await fetch("https://openrouter.ai/api/v1/embeddings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODELS.embedding,
        input:
          "Instruct: Given a student question about a university course, retrieve relevant passages\nQuery: " +
          args.query,
        dimensions: RAG_CONFIG.embeddingDimensions,
      }),
    });

    if (!embedRes.ok) {
      const errorText = await embedRes.text();
      throw new Error(
        `Embedding API error (${embedRes.status}): ${errorText}`
      );
    }

    const embedJson = await embedRes.json();
    const embedding: number[] = embedJson.data[0].embedding;

    const vectorResults = await ctx.vectorSearch("chunks", "by_embedding", {
      vector: embedding,
      limit,
      filter: (q) => q.eq("courseId", args.courseId),
    });

    const enriched: TestSearchResult[] = [];
    for (const result of vectorResults) {
      if (result._score < threshold) continue;
      const chunk: Doc<"chunks"> | null = await ctx.runQuery(
        internal.chunks.getById,
        { id: result._id }
      );
      if (!chunk || chunk.pending) continue;

      const doc: Doc<"documents"> | null = await ctx.runQuery(
        internal.documents.getInternal,
        { id: chunk.documentId }
      );

      enriched.push({
        chunkId: chunk._id,
        documentId: chunk.documentId,
        documentTitle: doc?.title ?? "Unknown Document",
        score: result._score,
        chunkIndex: chunk.metadata.chunkIndex,
        contextSummary: chunk.contextSummary,
        content: chunk.content,
      });
    }

    return {
      results: enriched,
      latencyMs: Date.now() - start,
      embeddingDimensions: embedding.length,
      threshold,
      limit,
    };
  },
});
