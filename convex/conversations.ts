import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireSuperadmin } from "./authHelpers";

export const create = mutation({
  args: {
    courseId: v.id("courses"),
    sessionId: v.string(),
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    // Capture the signed-in student's Clerk id (the React client is wrapped in
    // ConvexProviderWithClerk, so identity is present). Best-effort: store only
    // when available so nothing breaks if ever called unauthenticated. This
    // links the conversation to the student for Phase 4 weak-spot tracking.
    const userId = (await ctx.auth.getUserIdentity())?.subject;
    return await ctx.db.insert("conversations", {
      courseId: args.courseId,
      sessionId: args.sessionId,
      title: args.title,
      ...(userId ? { userId } : {}),
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const get = query({
  args: { id: v.id("conversations") },
  handler: async (ctx, args) => await ctx.db.get(args.id),
});

export const listBySession = query({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("conversations")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .order("desc")
      .collect();
  },
});

export const updateTitle = mutation({
  args: {
    id: v.id("conversations"),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      title: args.title,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Permanently deletes every conversation, message, and feedback row for a
 * course. Admin-gated, plus the caller must echo the course code in
 * `confirm` (e.g. "EG 1004") as a typed-confirmation safety rail.
 */
export const wipeForCourse = mutation({
  args: {
    courseId: v.id("courses"),
    confirm: v.string(),
  },
  handler: async (ctx, args) => {
    await requireSuperadmin(ctx);

    const course = await ctx.db.get(args.courseId);
    if (!course) throw new Error("Course not found");
    if (args.confirm !== course.code) {
      throw new Error(
        `Confirmation must equal course code "${course.code}"`
      );
    }

    const conversations = await ctx.db
      .query("conversations")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();

    let messagesDeleted = 0;
    let feedbackDeleted = 0;

    for (const conv of conversations) {
      const messages = await ctx.db
        .query("messages")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", conv._id)
        )
        .collect();
      for (const m of messages) {
        await ctx.db.delete(m._id);
        messagesDeleted++;
      }
      await ctx.db.delete(conv._id);
    }

    const feedbackRows = await ctx.db
      .query("feedback")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    for (const f of feedbackRows) {
      await ctx.db.delete(f._id);
      feedbackDeleted++;
    }

    return {
      conversationsDeleted: conversations.length,
      messagesDeleted,
      feedbackDeleted,
    };
  },
});
