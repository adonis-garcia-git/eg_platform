import { internalMutation } from "./_generated/server";
import { cleanDocumentTitle } from "../lib/display-hygiene";

const FOLLOW_UP_REGEX = /\nFOLLOW_UP_SUGGESTIONS:\s*(.+)$/;

/**
 * One-shot cleanup. Strips the `FOLLOW_UP_SUGGESTIONS:` line baked into
 * older assistant messages back when the chat route persisted full text
 * (the new pipeline saves cleaned text and emits follow-ups as a stream
 * data part instead). Safe to re-run; rows without the marker are
 * untouched.
 *
 * Internal mutation — only callable via CLI (`npx convex run`) or from
 * other Convex functions, never from the public client. Effective auth
 * gate is "you need Convex deploy access for this project".
 *
 * Run with:
 *   npx convex run migrations:stripFollowUpsFromHistory
 */
export const stripFollowUpsFromHistory = internalMutation({
  args: {},
  handler: async (ctx) => {

    const messages = await ctx.db.query("messages").collect();
    let scanned = 0;
    let cleaned = 0;

    for (const msg of messages) {
      scanned++;
      if (msg.role !== "assistant") continue;
      if (!FOLLOW_UP_REGEX.test(msg.content)) continue;

      const cleanedContent = msg.content
        .replace(FOLLOW_UP_REGEX, "")
        .trimEnd();
      if (cleanedContent === msg.content) continue;

      await ctx.db.patch(msg._id, { content: cleanedContent });
      cleaned++;
    }

    return { scanned, cleaned };
  },
});

/**
 * One-shot data fix: the course identity is EG 1004, but dev course rows
 * were seeded with an older code ("EG 1003"). Every student/admin surface
 * reads `course.code` from this row, so a stale value shows the wrong
 * number everywhere. This renames any course whose code isn't already
 * "EG 1004" to the canonical code. Idempotent — rows already correct are
 * left untouched.
 *
 * Run with:
 *   npx convex run migrations:fixCourseCode
 */
export const fixCourseCode = internalMutation({
  args: {},
  handler: async (ctx) => {
    const CANONICAL = "EG 1004";
    const courses = await ctx.db.query("courses").collect();
    let scanned = 0;
    let renamed = 0;
    const changes: Array<{ id: string; from: string }> = [];

    for (const course of courses) {
      scanned++;
      if (course.code === CANONICAL) continue;
      changes.push({ id: course._id, from: course.code });
      await ctx.db.patch(course._id, {
        code: CANONICAL,
        updatedAt: Date.now(),
      });
      renamed++;
    }

    return { scanned, renamed, changes };
  },
});

/**
 * One-shot data fix: dev course rows stored `settings.answerModel` as an
 * older model id ("claude-sonnet-4-6"). Because a stored answerModel
 * OVERRIDES the code default (`MODELS.answer` in lib/constants.ts, currently
 * "claude-sonnet-5"), both the Settings tab and live answer generation kept
 * using the stale model. This rewrites any course whose stored answerModel is
 * not already the canonical id to "claude-sonnet-5". Idempotent — courses
 * already on the canonical id, or with no stored override (undefined, so they
 * follow the code default), are left untouched.
 *
 * Keep CANONICAL in sync with MODELS.answer if the default model changes.
 *
 * Run with:
 *   npx convex run migrations:fixAnswerModel
 */
export const fixAnswerModel = internalMutation({
  args: {},
  handler: async (ctx) => {
    const CANONICAL = "claude-sonnet-5";
    const courses = await ctx.db.query("courses").collect();
    let scanned = 0;
    let updated = 0;
    const changes: Array<{ id: string; from: string }> = [];

    for (const course of courses) {
      scanned++;
      const current = course.settings?.answerModel;
      // No stored override → already follows the code default; leave it.
      if (current === undefined) continue;
      if (current === CANONICAL) continue;
      changes.push({ id: course._id, from: current });
      await ctx.db.patch(course._id, {
        settings: { ...course.settings, answerModel: CANONICAL },
        updatedAt: Date.now(),
      });
      updated++;
    }

    return { scanned, updated, changes };
  },
});

/**
 * One-shot cleanup for document titles that still wear their filenames
 * ("Safety Guidelines_", "Lecture 10_ …"). New uploads are cleaned on
 * ingest; this fixes rows written before that existed. Idempotent.
 *
 * Run with:
 *   npx convex run migrations:cleanDocumentTitles
 */
export const cleanDocumentTitles = internalMutation({
  args: {},
  handler: async (ctx) => {
    const documents = await ctx.db.query("documents").collect();
    let scanned = 0;
    let cleaned = 0;

    for (const doc of documents) {
      scanned++;
      const next = cleanDocumentTitle(doc.title);
      if (!next || next === doc.title) continue;
      await ctx.db.patch(doc._id, { title: next });
      cleaned++;
    }

    return { scanned, cleaned };
  },
});

/**
 * One-shot cleanup. Deletes semanticCache entries whose responseText is
 * empty. These were written before storeCache refused empty answers (an
 * adaptive-reasoning answer could consume the whole token budget and
 * produce no text, which was then cached as "verified"). Replaying such an
 * entry rendered a permanently blank answer bubble for every similar
 * question. Safe to re-run; non-empty entries are untouched.
 *
 * Run with:
 *   npx convex run migrations:dropEmptyCacheEntries
 */
export const dropEmptyCacheEntries = internalMutation({
  args: {},
  handler: async (ctx) => {
    const entries = await ctx.db.query("semanticCache").collect();
    let dropped = 0;
    for (const entry of entries) {
      if (!entry.responseText.trim()) {
        await ctx.db.delete(entry._id);
        dropped++;
      }
    }
    return { scanned: entries.length, dropped };
  },
});
