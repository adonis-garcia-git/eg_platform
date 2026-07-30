import { internalAction, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

/**
 * Semantic-cache pre-warm. The actual generation is orchestrated by the
 * Next.js route handler (app/api/prewarm) so it reuses the exact production
 * RAG path (lib/rag); these functions just kick it off per course — the same
 * APP_ORIGIN + EVAL_SECRET pattern as the nightly eval cron (evalCron.ts).
 */

async function callPrewarmRoute(courseId: string): Promise<void> {
  const appOrigin = process.env.APP_ORIGIN;
  const evalSecret = process.env.EVAL_SECRET;
  if (!appOrigin || !evalSecret) {
    console.warn(
      "[prewarm] skipped: APP_ORIGIN or EVAL_SECRET not configured on Convex"
    );
    return;
  }

  const res = await fetch(`${appOrigin}/api/prewarm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-eval-secret": evalSecret,
    },
    body: JSON.stringify({ courseId }),
  });
  if (!res.ok) {
    console.error(
      `[prewarm] course ${courseId} failed: ${res.status} ${await res.text()}`
    );
  }
}

/** Cron entry point: refresh every active course's common questions. */
export const runAll = internalAction({
  args: {},
  handler: async (ctx) => {
    const courses = await ctx.runQuery(internal.courses.getActiveCourses, {});
    for (const course of courses) {
      try {
        await callPrewarmRoute(course._id);
      } catch (err) {
        // One course failing should not block the others.
        console.error(`[prewarm] course ${course._id} error:`, err);
      }
    }
  },
});

/** Targeted refresh, scheduled after a course's cache is invalidated. */
export const refreshCourse = internalAction({
  args: { courseId: v.id("courses") },
  handler: async (_ctx, args) => {
    await callPrewarmRoute(args.courseId);
  },
});

/**
 * Top cluster canonical questions for a course — the organically most-asked
 * questions, pre-warmed alongside the static suggestion cards. Guarded by
 * the shared eval secret because the caller is the headless prewarm route.
 */
export const topClusterQuestions = query({
  args: {
    evalSecret: v.string(),
    courseId: v.id("courses"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const expected = process.env.EVAL_SECRET;
    if (!expected) {
      throw new Error("EVAL_SECRET is not configured on the Convex deployment");
    }
    if (args.evalSecret !== expected) {
      throw new Error("Invalid evalSecret");
    }

    const clusters = await ctx.db
      .query("queryClusters")
      .withIndex("by_course_count", (q) => q.eq("courseId", args.courseId))
      .order("desc")
      .take(args.limit ?? 6);

    return clusters
      .map((c) => c.canonicalQuestion?.trim())
      .filter((q): q is string => !!q);
  },
});
