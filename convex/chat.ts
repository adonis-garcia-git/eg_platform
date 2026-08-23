import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { applyRateLimit } from "./rateLimits";
import {
  DEFAULT_MAX_QUERIES_PER_DAY,
  DEFAULT_MAX_QUERIES_PER_MINUTE,
} from "../lib/constants";

/**
 * Single pre-flight round trip for /api/chat: course settings read,
 * rate-limit check + increment, and user-message persist in one mutation.
 * Replaces three sequential Convex calls (courses.getById →
 * rateLimits.checkAndIncrement → messages.send) that each cost a full RTT
 * on the critical path of every chat request.
 *
 * `profane` is computed route-side (lib/profanity is the matcher); it only
 * flags the stored message when the course's profanity filter is on. When
 * the rate limit rejects, the user message is NOT persisted — same ordering
 * as the sequential calls it replaces.
 */
export const prepare = mutation({
  args: {
    conversationId: v.id("conversations"),
    courseId: v.id("courses"),
    sessionId: v.string(),
    content: v.string(),
    profane: v.boolean(),
  },
  handler: async (ctx, args) => {
    const course = await ctx.db.get(args.courseId);
    const settings = course?.settings ?? null;

    const maxPerDay = settings?.maxQueriesPerDay ?? DEFAULT_MAX_QUERIES_PER_DAY;
    const maxPerMinute =
      settings?.perStudentPerMinute ?? DEFAULT_MAX_QUERIES_PER_MINUTE;

    const rateLimit = await applyRateLimit(ctx, {
      sessionId: args.sessionId,
      maxPerDay,
      maxPerMinute,
    });

    if (!rateLimit.allowed) {
      return {
        allowed: false as const,
        reason: rateLimit.reason,
        maxPerDay,
        maxPerMinute,
        settings,
      };
    }

    const flagged = (settings?.profanityFilter ?? true) && args.profane;
    const now = Date.now();
    await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      role: "user",
      content: args.content,
      flagged: flagged ? true : undefined,
      createdAt: now,
    });
    await ctx.db.patch(args.conversationId, { updatedAt: now });

    return {
      allowed: true as const,
      reason: "ok" as const,
      maxPerDay,
      maxPerMinute,
      settings,
    };
  },
});
