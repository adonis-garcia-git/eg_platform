import {
  action,
  internalMutation,
  internalQuery,
  mutation,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { requireSuperadmin } from "./authHelpers";

const CACHE_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours
const CACHE_SIMILARITY_THRESHOLD = 0.95;

export const checkCache = action({
  args: {
    queryEmbedding: v.array(v.float64()),
    courseId: v.id("courses"),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    responseText: string;
    sources: { documentTitle: string; snippet: string }[];
  } | null> => {
    const results = await ctx.vectorSearch("semanticCache", "by_query", {
      vector: args.queryEmbedding,
      limit: 1,
      filter: (q) => q.eq("courseId", args.courseId),
    });

    if (results.length === 0 || results[0]._score < CACHE_SIMILARITY_THRESHOLD) {
      return null;
    }

    const entry: Doc<"semanticCache"> | null = await ctx.runQuery(
      internal.cache.getCacheEntry,
      { id: results[0]._id }
    );

    if (!entry || entry.expiresAt < Date.now()) {
      return null;
    }

    // Increment hit count (non-blocking)
    await ctx.runMutation(internal.cache.incrementHitCount, {
      id: results[0]._id,
    });

    return {
      responseText: entry.responseText,
      sources: entry.sources,
    };
  },
});

export const storeCache = mutation({
  args: {
    courseId: v.id("courses"),
    queryEmbedding: v.array(v.float64()),
    queryText: v.string(),
    responseText: v.string(),
    sources: v.array(
      v.object({
        documentTitle: v.string(),
        snippet: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("semanticCache", {
      courseId: args.courseId,
      queryEmbedding: args.queryEmbedding,
      queryText: args.queryText,
      responseText: args.responseText,
      sources: args.sources,
      hitCount: 0,
      createdAt: Date.now(),
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
  },
});

export const invalidateByCourse = internalMutation({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    const entries = await ctx.db
      .query("semanticCache")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    for (const entry of entries) {
      await ctx.db.delete(entry._id);
    }
    return entries.length;
  },
});

export const clearByCourse = mutation({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireSuperadmin(ctx);
    const entries = await ctx.db
      .query("semanticCache")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    for (const entry of entries) {
      await ctx.db.delete(entry._id);
    }
    return entries.length;
  },
});

export const cleanExpired = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("semanticCache")
      .withIndex("by_expires")
      .filter((q) => q.lt(q.field("expiresAt"), now))
      .collect();
    for (const entry of expired) {
      await ctx.db.delete(entry._id);
    }
    return expired.length;
  },
});

// ── Internal helpers ────────────────────────────────────────────

export const getCacheEntry = internalQuery({
  args: { id: v.id("semanticCache") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const incrementHitCount = internalMutation({
  args: { id: v.id("semanticCache") },
  handler: async (ctx, args) => {
    const entry = await ctx.db.get(args.id);
    if (entry) {
      await ctx.db.patch(args.id, { hitCount: entry.hitCount + 1 });
    }
  },
});
