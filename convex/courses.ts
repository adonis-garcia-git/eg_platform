import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin, requireSuperadmin } from "./authHelpers";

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

export const getInternal = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.courseId);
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
      mqExpansions: v.optional(v.number()),
      llmRerank: v.optional(v.boolean()),
      semanticCache: v.optional(v.boolean()),
      verifyCitations: v.optional(v.boolean()),
      visionModel: v.optional(v.string()),
      trackStudentProfiles: v.optional(v.boolean()),
      temperature: v.optional(v.number()),
      maxOutputTokens: v.optional(v.number()),
      streaming: v.optional(v.boolean()),
      perStudentPerMinute: v.optional(v.number()),
      profanityFilter: v.optional(v.boolean()),
      hardCourseCap: v.optional(v.boolean()),
      fallbackBehavior: v.optional(
        v.union(
          v.literal("eggbert"),
          v.literal("strict"),
          v.literal("general")
        )
      ),
      followUpEnabled: v.optional(v.boolean()),
      requireFeedback: v.optional(v.boolean()),
      lastSettingsEditAt: v.optional(v.number()),
      lastSettingsEditBy: v.optional(v.string()),
      monthlyBudgetUsd: v.optional(v.number()),
    }),
  },
  handler: async (ctx, args) => {
    const { clerkId } = await requireSuperadmin(ctx);
    await ctx.db.patch(args.courseId, {
      settings: {
        ...args.settings,
        lastSettingsEditAt: Date.now(),
        lastSettingsEditBy: clerkId,
      },
      updatedAt: Date.now(),
    });
  },
});

export const updateSemester = mutation({
  args: {
    courseId: v.id("courses"),
    semester: v.string(),
  },
  handler: async (ctx, args) => {
    await requireSuperadmin(ctx);
    const trimmed = args.semester.trim();
    if (!trimmed) throw new Error("Semester cannot be empty");
    await ctx.db.patch(args.courseId, {
      semester: trimmed,
      updatedAt: Date.now(),
    });
  },
});

export const getStats = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    await requireSuperadmin(ctx);

    const allUsers = await ctx.db.query("users").collect();
    const activeStudents = allUsers.filter(
      (u) => u.courseIds.includes(args.courseId) && u.role === "student" && !u.banned
    ).length;

    const docs = await ctx.db
      .query("documents")
      .withIndex("by_course_status", (q) =>
        q.eq("courseId", args.courseId).eq("status", "ready")
      )
      .collect();

    // Sum the per-document chunkCount instead of reading the chunks table.
    // Each chunk row carries a 1536-dim embedding (~12KB), so collecting
    // them all blows past Convex's 16MB-per-query read limit on a corpus
    // with a few hundred docs.
    const totalChunks = docs.reduce((sum, d) => sum + (d.chunkCount ?? 0), 0);

    return {
      activeStudents,
      docsIndexed: docs.length,
      chunks: totalChunks,
    };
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
