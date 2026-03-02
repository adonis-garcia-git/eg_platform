import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";

export const getActive = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("courses")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .first();
  },
});

export const getActiveCourses = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("courses")
      .withIndex("by_active", (q) => q.eq("isActive", true))
      .collect();
  },
});

export const updateSettings = mutation({
  args: {
    courseId: v.id("courses"),
    settings: v.object({
      maxQueriesPerDay: v.number(),
      systemPrompt: v.string(),
      topK: v.number(),
      similarityThreshold: v.number(),
      embeddingModel: v.string(),
      embeddingDimensions: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.courseId, {
      settings: args.settings,
      updatedAt: Date.now(),
    });
  },
});

export const setReembedStatus = internalMutation({
  args: {
    courseId: v.id("courses"),
    reembedStatus: v.union(
      v.literal("idle"),
      v.literal("running"),
      v.literal("complete"),
      v.literal("error")
    ),
    reembedProgress: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const patch: Record<string, unknown> = {
      reembedStatus: args.reembedStatus,
      updatedAt: Date.now(),
    };
    if (args.reembedProgress !== undefined) {
      patch.reembedProgress = args.reembedProgress;
    }
    await ctx.db.patch(args.courseId, patch);
  },
});
