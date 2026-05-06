import { mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";

const MINUTE_MS = 60 * 1000;

export const checkAndIncrement = mutation({
  args: {
    sessionId: v.string(),
    maxPerDay: v.number(),
    maxPerMinute: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10); // YYYY-MM-DD

    const existing = await ctx.db
      .query("queryLimits")
      .withIndex("by_session_date", (q) =>
        q.eq("sessionId", args.sessionId).eq("date", today)
      )
      .unique();

    // Daily cap
    if (existing && existing.count >= args.maxPerDay) {
      return {
        allowed: false,
        remaining: 0,
        reason: "daily" as const,
      };
    }

    // Burst cap (sliding 60s window)
    if (args.maxPerMinute !== undefined && args.maxPerMinute > 0) {
      const recent = (existing?.recentTimestamps ?? []).filter(
        (t) => now - t < MINUTE_MS
      );
      if (recent.length >= args.maxPerMinute) {
        return {
          allowed: false,
          remaining: existing
            ? Math.max(0, args.maxPerDay - existing.count)
            : args.maxPerDay,
          reason: "burst" as const,
        };
      }
    }

    if (existing) {
      const recent = (existing.recentTimestamps ?? [])
        .filter((t) => now - t < MINUTE_MS)
        .concat(now)
        .slice(-20); // cap stored history to bound row size
      await ctx.db.patch(existing._id, {
        count: existing.count + 1,
        recentTimestamps: recent,
      });
      return {
        allowed: true,
        remaining: args.maxPerDay - existing.count - 1,
        reason: "ok" as const,
      };
    }

    await ctx.db.insert("queryLimits", {
      sessionId: args.sessionId,
      date: today,
      count: 1,
      recentTimestamps: [now],
    });
    return {
      allowed: true,
      remaining: args.maxPerDay - 1,
      reason: "ok" as const,
    };
  },
});

export const cleanOldEntries = internalMutation({
  args: {},
  handler: async (ctx) => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const allEntries = await ctx.db.query("queryLimits").collect();
    let deleted = 0;
    for (const entry of allEntries) {
      if (entry.date < sevenDaysAgo) {
        await ctx.db.delete(entry._id);
        deleted++;
      }
    }
    return deleted;
  },
});
