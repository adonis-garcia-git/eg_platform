import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: {
    conversationId: v.id("conversations"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_conversation_created", (q) =>
        q.eq("conversationId", args.conversationId)
      )
      .collect();
  },
});

export const send = mutation({
  args: {
    conversationId: v.id("conversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    sources: v.optional(
      v.array(
        v.object({
          chunkId: v.optional(v.id("chunks")),
          documentId: v.optional(v.id("documents")),
          documentTitle: v.string(),
          snippet: v.string(),
          pageNumber: v.optional(v.number()),
          score: v.optional(v.number()),
        })
      )
    ),
    metadata: v.optional(
      v.object({
        model: v.string(),
        promptVersion: v.string(),
        inputTokens: v.number(),
        outputTokens: v.number(),
        latencyMs: v.number(),
        wasAnswered: v.boolean(),
        confidenceScore: v.number(),
        cachedResponse: v.optional(v.boolean()),
      })
    ),
    flagged: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const messageId = await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      role: args.role,
      content: args.content,
      sources: args.sources,
      metadata: args.metadata,
      flagged: args.flagged,
      createdAt: now,
    });

    await ctx.db.patch(args.conversationId, { updatedAt: now });

    return messageId;
  },
});
