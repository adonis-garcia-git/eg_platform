import { mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const checkAndIncrement = mutation({
  args: {
    sessionId: v.string(),
    maxPerDay: v.number(),
  },
  handler: async (ctx, args) => {
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    const existing = await ctx.db
      .query("queryLimits")
      .withIndex("by_session_date", (q) =>
        q.eq("sessionId", args.sessionId).eq("date", today)
      )
      .unique();

    if (existing) {
      if (existing.count >= args.maxPerDay) {
        return { allowed: false, remaining: 0 };
      }
      await ctx.db.patch(existing._id, { count: existing.count + 1 });
      return {
        allowed: true,
        remaining: args.maxPerDay - existing.count - 1,
      };
    }

    await ctx.db.insert("queryLimits", {
      sessionId: args.sessionId,
      date: today,
      count: 1,
    });
    return { allowed: true, remaining: args.maxPerDay - 1 };
  },
});

export const cleanOldEntries = internalMutation({
  args: {},
  handler: async (ctx) => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    // Collect all entries and filter by date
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
