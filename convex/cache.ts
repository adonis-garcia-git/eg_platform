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
import { normalizeQuery } from "../lib/rag/normalize";

// Long TTL is safe because document changes already invalidate the whole
// course cache (invalidateByCourse below), and the pre-warm cron refreshes
// common questions well before expiry. 48h was short enough that a
// low-traffic course was effectively always cold.
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
// 0.92 (was 0.95) catches close paraphrases; queries are normalized before
// embedding and the search stays course-scoped, so this remains conservative.
const CACHE_SIMILARITY_THRESHOLD = 0.92;

export const checkCache = action({
  args: {
    queryEmbedding: v.array(v.float64()),
    courseId: v.id("courses"),
    // When set, an entry only counts as a hit if it stays valid for at least
    // this long. The pre-warm uses the refresh window here so entries are
    // re-generated before they expire rather than after.
    minRemainingTtlMs: v.optional(v.number()),
    // When set, an entry only hits if it was generated under this prompt
    // version — entries from older prompts (or with no version stamp) read
    // as misses and get regenerated/replaced, never served.
    promptVersion: v.optional(v.string()),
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

    if (!entry || entry.expiresAt < Date.now() + (args.minRemainingTtlMs ?? 0)) {
      return null;
    }

    if (
      args.promptVersion !== undefined &&
      entry.promptVersion !== args.promptVersion
    ) {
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
    promptVersion: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Never store an empty answer — replaying it would render a blank
    // bubble for every similar question until the entry expires.
    if (!args.responseText.trim()) return;

    // Refresh-on-expiry: a re-generated answer for the same (normalized)
    // question replaces the old entry instead of accumulating duplicates.
    const normalized = normalizeQuery(args.queryText);
    const existing = await ctx.db
      .query("semanticCache")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    for (const entry of existing) {
      if (normalizeQuery(entry.queryText) === normalized) {
        await ctx.db.delete(entry._id);
      }
    }

    await ctx.db.insert("semanticCache", {
      courseId: args.courseId,
      queryEmbedding: args.queryEmbedding,
      queryText: args.queryText,
      responseText: args.responseText,
      sources: args.sources,
      hitCount: 0,
      createdAt: Date.now(),
      expiresAt: Date.now() + CACHE_TTL_MS,
      promptVersion: args.promptVersion,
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
    // Document changes empty the cache; re-warm the common questions shortly
    // after so suggestion-card clicks don't fall back to the 8-30s cold path
    // until the next cron tick. Small delay lets a batch of document edits
    // settle into a single refresh.
    await ctx.scheduler.runAfter(
      2 * 60 * 1000,
      internal.prewarm.refreshCourse,
      { courseId: args.courseId }
    );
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
