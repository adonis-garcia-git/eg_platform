import { internalMutation } from "./_generated/server";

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
