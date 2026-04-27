import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin } from "./authHelpers";

export const getById = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.courseId);
  },
});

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
      answerModel: v.optional(v.string()),
      utilityModel: v.optional(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.patch(args.courseId, {
      settings: args.settings,
      updatedAt: Date.now(),
    });
  },
});

export const ensureDefaultCourse = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const existing = await ctx.db.query("courses").first();
    if (existing) {
      return { status: "skipped" as const, courseId: existing._id };
    }

    const now = Date.now();
    const courseId = await ctx.db.insert("courses", {
      name: "Introduction to Engineering & Design",
      code: "EG 1003",
      semester: "Spring 2026",
      isActive: true,
      settings: {
        maxQueriesPerDay: 50,
        systemPrompt: "",
        topK: 8,
        similarityThreshold: 0.4,
        embeddingModel: "qwen/qwen3-embedding-8b",
        embeddingDimensions: 1536,
      },
      createdAt: now,
      updatedAt: now,
    });

    return { status: "created" as const, courseId };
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
