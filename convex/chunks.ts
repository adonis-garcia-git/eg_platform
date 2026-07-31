import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";

// ── Internal Mutations ────────────────────────────────────────

export const storeChunks = internalMutation({
  args: {
    chunks: v.array(
      v.object({
        documentId: v.id("documents"),
        courseId: v.id("courses"),
        content: v.string(),
        contextSummary: v.optional(v.string()),
        metadata: v.object({
          pageNumber: v.optional(v.number()),
          sectionHeading: v.optional(v.string()),
          chunkIndex: v.number(),
          mediaType: v.optional(
            v.union(
              v.literal("text"),
              v.literal("diagram"),
              v.literal("image")
            )
          ),
          imageStorageId: v.optional(v.id("_storage")),
        }),
        embedding: v.array(v.float64()),
        embeddingModel: v.string(),
        // Staged (not yet active) chunks for the Drive-sync atomic swap.
        pending: v.optional(v.boolean()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const ids = [];
    for (const chunk of args.chunks) {
      const id = await ctx.db.insert("chunks", chunk);
      ids.push(id);
    }
    return ids;
  },
});

export const deleteByDocument = internalMutation({
  args: {
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    const chunks = await ctx.db
      .query("chunks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const chunk of chunks) {
      await ctx.db.delete(chunk._id);
    }
    return chunks.length;
  },
});

// ── Internal Queries ──────────────────────────────────────────

export const getById = internalQuery({
  args: { id: v.id("chunks") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const listByDocument = internalQuery({
  args: {
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chunks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
  },
});
