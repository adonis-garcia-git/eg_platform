import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";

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
        if (!chunk) return null;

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
