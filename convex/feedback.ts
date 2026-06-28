import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { recordFeedbackVote } from "./studentProfiles";

export const submit = mutation({
  args: {
    messageId: v.id("messages"),
    conversationId: v.id("conversations"),
    courseId: v.id("courses"),
    vote: v.union(v.literal("up"), v.literal("down")),
    comment: v.optional(v.string()),
    sessionId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("feedback")
      .withIndex("by_message", (q) => q.eq("messageId", args.messageId))
      .first();

    // Phase 4: attribute the vote to the student's weak-spot profile. Only on
    // a new or changed vote (idempotent re-submits do nothing). A downvote
    // sharpens the exact topic when the message carries a clusterId, else it
    // updates profile-level counters only.
    const isNewOrChanged = !existing || existing.vote !== args.vote;
    if (isNewOrChanged) {
      const conversation = await ctx.db.get(args.conversationId);
      const clerkId = conversation?.userId;
      if (clerkId) {
        const message = await ctx.db.get(args.messageId);
        await recordFeedbackVote(ctx, {
          clerkId,
          courseId: args.courseId,
          vote: args.vote,
          clusterId: message?.metadata?.clusterId,
        });
      }
    }

    if (existing) {
      await ctx.db.patch(existing._id, {
        vote: args.vote,
        comment: args.comment,
      });
      return existing._id;
    }

    return await ctx.db.insert("feedback", {
      messageId: args.messageId,
      conversationId: args.conversationId,
      courseId: args.courseId,
      vote: args.vote,
      comment: args.comment,
      sessionId: args.sessionId,
      createdAt: Date.now(),
    });
  },
});

export const getByMessage = query({
  args: { messageId: v.id("messages") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("feedback")
      .withIndex("by_message", (q) => q.eq("messageId", args.messageId))
      .first();
  },
});

export const hasForMessage = query({
  args: { messageId: v.id("messages") },
  handler: async (ctx, args) => {
    const fb = await ctx.db
      .query("feedback")
      .withIndex("by_message", (q) => q.eq("messageId", args.messageId))
      .first();
    return fb !== null;
  },
});
