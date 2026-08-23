import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin } from "./authHelpers";

export const list = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("documentCategories")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

export const add = mutation({
  args: {
    courseId: v.id("courses"),
    name: v.string(),
    accent: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const trimmed = args.name.trim();
    if (!trimmed) throw new Error("Category name is required");

    const existing = await ctx.db
      .query("documentCategories")
      .withIndex("by_course_name", (q) =>
        q.eq("courseId", args.courseId).eq("name", trimmed)
      )
      .unique();
    if (existing) {
      throw new Error(`Category "${trimmed}" already exists`);
    }

    return await ctx.db.insert("documentCategories", {
      courseId: args.courseId,
      name: trimmed,
      accent: args.accent,
      createdAt: Date.now(),
    });
  },
});

export const remove = mutation({
  args: { id: v.id("documentCategories") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.delete(args.id);
  },
});

export const removeByNamesBulk = mutation({
  args: {
    ingestSecret: v.string(),
    courseId: v.id("courses"),
    names: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const expected = process.env.INGEST_SECRET;
    if (!expected || args.ingestSecret !== expected) {
      throw new Error("Invalid ingestSecret");
    }
    let removed = 0;
    for (const rawName of args.names) {
      const name = rawName.trim();
      if (!name) continue;
      const existing = await ctx.db
        .query("documentCategories")
        .withIndex("by_course_name", (q) =>
          q.eq("courseId", args.courseId).eq("name", name)
        )
        .unique();
      if (existing) {
        await ctx.db.delete(existing._id);
        removed++;
      }
    }
    return { removed };
  },
});

export const seedBulk = mutation({
  args: {
    ingestSecret: v.string(),
    courseId: v.id("courses"),
    categories: v.array(
      v.object({ name: v.string(), accent: v.string() })
    ),
  },
  handler: async (ctx, args) => {
    const expected = process.env.INGEST_SECRET;
    if (!expected) {
      throw new Error(
        "INGEST_SECRET is not configured on the Convex deployment"
      );
    }
    if (args.ingestSecret !== expected) {
      throw new Error("Invalid ingestSecret");
    }

    const now = Date.now();
    let added = 0;
    let skipped = 0;
    for (const c of args.categories) {
      const trimmed = c.name.trim();
      if (!trimmed) continue;
      const existing = await ctx.db
        .query("documentCategories")
        .withIndex("by_course_name", (q) =>
          q.eq("courseId", args.courseId).eq("name", trimmed)
        )
        .unique();
      if (existing) {
        skipped++;
        continue;
      }
      await ctx.db.insert("documentCategories", {
        courseId: args.courseId,
        name: trimmed,
        accent: c.accent,
        createdAt: now,
      });
      added++;
    }
    return { added, skipped };
  },
});
