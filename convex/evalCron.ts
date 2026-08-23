import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";

/**
 * Nightly eval: trigger a suite run for every active course. The actual run is
 * orchestrated by the Next.js route handler (app/api/eval/run) so it reuses the
 * exact production retrieval path; this cron just kicks it off per course.
 *
 * Requires two Convex env vars:
 *   - APP_ORIGIN   the deployed app URL, e.g. https://eg.nyu.edu
 *   - EVAL_SECRET  shared secret matching the Next.js EVAL_SECRET
 */
export const runNightly = internalAction({
  args: {},
  handler: async (ctx) => {
    const appOrigin = process.env.APP_ORIGIN;
    const evalSecret = process.env.EVAL_SECRET;
    if (!appOrigin || !evalSecret) {
      console.warn(
        "[eval-cron] skipped: APP_ORIGIN or EVAL_SECRET not configured on Convex"
      );
      return;
    }

    const courses = await ctx.runQuery(
      internal.courses.getActiveCourses,
      {}
    );

    for (const course of courses) {
      try {
        const res = await fetch(`${appOrigin}/api/eval/run`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-eval-secret": evalSecret,
          },
          body: JSON.stringify({ courseId: course._id, label: "nightly" }),
        });
        if (!res.ok) {
          console.error(
            `[eval-cron] course ${course._id} failed: ${res.status} ${await res.text()}`
          );
        }
      } catch (err) {
        // One course failing should not block the others.
        console.error(`[eval-cron] course ${course._id} error:`, err);
      }
    }
  },
});
