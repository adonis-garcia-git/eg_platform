import { internalQuery } from "./_generated/server";
import { v } from "convex/values";

export const getAdminUsers = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", "admin"))
      .collect();
  },
});

export const getFeedbackForCourse = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    const positives = await ctx.db
      .query("feedback")
      .withIndex("by_course_vote", (q) =>
        q.eq("courseId", args.courseId).eq("vote", "up")
      )
      .collect();
    const negatives = await ctx.db
      .query("feedback")
      .withIndex("by_course_vote", (q) =>
        q.eq("courseId", args.courseId).eq("vote", "down")
      )
      .collect();
    const total = positives.length + negatives.length;
    return {
      positive: positives.length,
      negative: negatives.length,
      total,
      satisfactionPercent:
        total > 0 ? Math.round((positives.length / total) * 100) : 0,
    };
  },
});
