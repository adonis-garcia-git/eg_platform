import { query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("documents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});
