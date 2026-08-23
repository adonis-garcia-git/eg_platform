import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin } from "./authHelpers";

export const list = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("corrections")
      .withIndex("by_course_status", (q) =>
        q.eq("courseId", args.courseId)
      )
      .collect();
  },
});

export const getByCluster = query({
  args: { queryClusterId: v.id("queryClusters") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db
      .query("corrections")
      .withIndex("by_cluster", (q) =>
        q.eq("queryClusterId", args.queryClusterId)
      )
      .unique();
  },
});

export const save = mutation({
  args: {
    courseId: v.id("courses"),
    queryClusterId: v.id("queryClusters"),
    correctedAnswer: v.string(),
    sources: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const { clerkId } = await requireAdmin(ctx);
    const trimmed = args.correctedAnswer.trim();
    if (!trimmed) throw new Error("Correction cannot be empty");

    const now = Date.now();
    const existing = await ctx.db
      .query("corrections")
      .withIndex("by_cluster", (q) =>
        q.eq("queryClusterId", args.queryClusterId)
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        correctedAnswer: trimmed,
        sources: args.sources,
        status: "saved",
        updatedAt: now,
        updatedBy: clerkId,
      });
      return existing._id;
    }

    return await ctx.db.insert("corrections", {
      courseId: args.courseId,
      queryClusterId: args.queryClusterId,
      correctedAnswer: trimmed,
      sources: args.sources,
      status: "saved",
      createdAt: now,
      updatedAt: now,
      updatedBy: clerkId,
    });
  },
});

export const dismiss = mutation({
  args: {
    courseId: v.id("courses"),
    queryClusterId: v.id("queryClusters"),
  },
  handler: async (ctx, args) => {
    const { clerkId } = await requireAdmin(ctx);
    const now = Date.now();
    const existing = await ctx.db
      .query("corrections")
      .withIndex("by_cluster", (q) =>
        q.eq("queryClusterId", args.queryClusterId)
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        status: "dismissed",
        updatedAt: now,
        updatedBy: clerkId,
      });
      return existing._id;
    }

    return await ctx.db.insert("corrections", {
      courseId: args.courseId,
      queryClusterId: args.queryClusterId,
      correctedAnswer: "",
      sources: [],
      status: "dismissed",
      createdAt: now,
      updatedAt: now,
      updatedBy: clerkId,
    });
  },
});
