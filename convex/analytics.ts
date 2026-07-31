import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireAdmin } from "./authHelpers";

// ── Helper: collect assistant messages for a course in a time range ───

async function getAssistantMessagesInRange(
  ctx: { db: any },
  courseId: any,
  from: number,
  to: number
) {
  const conversations = await ctx.db
    .query("conversations")
    .withIndex("by_course", (q: any) => q.eq("courseId", courseId))
    .collect();

  const assistantMessages = [];
  for (const convo of conversations) {
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_conversation", (q: any) =>
        q.eq("conversationId", convo._id)
      )
      .collect();
    for (const msg of messages) {
      if (msg.role === "assistant" && msg.createdAt >= from && msg.createdAt <= to) {
        assistantMessages.push({ ...msg, sessionId: convo.sessionId });
      }
    }
  }
  return assistantMessages;
}

// ── 1. getOverviewStats ──────────────────────────────────────────────

export const getOverviewStats = query({
  args: {
    courseId: v.id("courses"),
    from: v.number(),
    to: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { courseId, from, to } = args;

    const messages = await getAssistantMessagesInRange(ctx, courseId, from, to);

    const totalQueries = messages.length;

    const uniqueSessions = new Set(messages.map((m) => m.sessionId)).size;

    const answeredCount = messages.filter(
      (m) => m.metadata?.wasAnswered === true
    ).length;
    const answerRate =
      totalQueries > 0 ? Math.round((answeredCount / totalQueries) * 100) : 0;

    const confidenceScores = messages
      .map((m) => m.metadata?.confidenceScore)
      .filter((s): s is number => s !== undefined && s !== null);
    const avgConfidence =
      confidenceScores.length > 0
        ? Math.round(
            (confidenceScores.reduce((a, b) => a + b, 0) /
              confidenceScores.length) *
              100
          ) / 100
        : 0;

    // Prior period for comparison
    const periodLength = to - from;
    const priorFrom = from - periodLength;
    const priorTo = from;
    const priorMessages = await getAssistantMessagesInRange(
      ctx,
      courseId,
      priorFrom,
      priorTo
    );
    const priorTotal = priorMessages.length;
    const queryChange =
      priorTotal > 0
        ? Math.round(((totalQueries - priorTotal) / priorTotal) * 100)
        : 0;

    const latencies = messages
      .map((m) => m.metadata?.latencyMs)
      .filter((l): l is number => typeof l === "number" && l > 0);
    const avgResponseMs =
      latencies.length > 0
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : 0;

    // Citation-verification health (admin-only; the student-facing banner was
    // removed). Rate is over answers that ran verification (have the metadata
    // field); unverifiedCount is answers with at least one unsupported
    // citation — the actionable number.
    const verifiable = messages.filter(
      (m) => m.metadata?.citationVerified !== undefined
    );
    const verifiedCount = verifiable.filter(
      (m) => m.metadata?.citationVerified === true
    ).length;
    const unverifiedCount = verifiable.length - verifiedCount;
    const citationVerifiedRate =
      verifiable.length > 0
        ? Math.round((verifiedCount / verifiable.length) * 100)
        : null;

    return {
      totalQueries,
      uniqueSessions,
      answerRate,
      avgConfidence,
      queryChange,
      avgResponseMs,
      citationVerifiedRate,
      unverifiedCount,
      verifiableCount: verifiable.length,
    };
  },
});

// ── 1c. getMonthlySpend ──────────────────────────────────────────────

export const getMonthlySpend = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const now = Date.now();
    const monthStart = new Date(now);
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const fromMs = monthStart.getTime();

    const messages = await getAssistantMessagesInRange(
      ctx,
      args.courseId,
      fromMs,
      now
    );

    let usd = 0;
    for (const m of messages) {
      const md = m.metadata;
      if (!md) continue;
      const tier = md.model.toLowerCase().includes("haiku")
        ? { inputPerMTok: 1, outputPerMTok: 5 }
        : { inputPerMTok: 3, outputPerMTok: 15 };
      usd +=
        (md.inputTokens * tier.inputPerMTok +
          md.outputTokens * tier.outputPerMTok) /
        1_000_000;
    }

    return { usd, messageCount: messages.length };
  },
});

// ── 1b. getHourlyActivity ────────────────────────────────────────────

export const getHourlyActivity = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const from = now - sevenDaysMs;

    const messages = await getAssistantMessagesInRange(
      ctx,
      args.courseId,
      from,
      now
    );

    const totals = new Array(24).fill(0);
    for (const m of messages) {
      const hour = new Date(m.createdAt).getHours();
      totals[hour] += 1;
    }

    // Integer count of queries in each hour-of-day bucket over the last 7
    // days. (Previously divided by 7 for a per-day average, which surfaced
    // nonsensical fractions like "0.3 queries" under a count axis.)
    return totals.map((count, hour) => ({ hour, count }));
  },
});

// ── 2. getQueryVolume ────────────────────────────────────────────────

export const getQueryVolume = query({
  args: {
    courseId: v.id("courses"),
    from: v.number(),
    to: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { courseId, from, to } = args;

    const messages = await getAssistantMessagesInRange(ctx, courseId, from, to);

    // Group by day
    const dayMap = new Map<string, { answered: number; unanswered: number }>();
    for (const msg of messages) {
      const date = new Date(msg.createdAt).toISOString().slice(0, 10);
      const entry = dayMap.get(date) ?? { answered: 0, unanswered: 0 };
      if (msg.metadata?.wasAnswered === true) {
        entry.answered++;
      } else {
        entry.unanswered++;
      }
      dayMap.set(date, entry);
    }

    // Zero-fill all days in range
    const result: { date: string; answered: number; unanswered: number }[] = [];
    const cursor = new Date(from);
    const end = new Date(to);
    while (cursor <= end) {
      const dateStr = cursor.toISOString().slice(0, 10);
      const entry = dayMap.get(dateStr) ?? { answered: 0, unanswered: 0 };
      result.push({ date: dateStr, ...entry });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    return result;
  },
});

// ── 3. getTrendingClusters ───────────────────────────────────────────

export const getTrendingClusters = query({
  args: {
    courseId: v.id("courses"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = args.limit ?? 10;

    const clusters = await ctx.db
      .query("queryClusters")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();

    clusters.sort((a, b) => b.count - a.count);
    const top = clusters.slice(0, limit);

    const maxCount = top.length > 0 ? top[0].count : 1;

    return top.map((c) => {
      const last24h = c.last24hCount ?? 0;
      const isTrending =
        last24h >= 3 && last24h > 2 * (c.count / 7);
      return {
        _id: c._id,
        label: c.label,
        count: c.count,
        last24hCount: last24h,
        isTrending,
        barPercent: Math.round((c.count / maxCount) * 100),
      };
    });
  },
});

// ── 4. getTopicDistribution ──────────────────────────────────────────

export const getTopicDistribution = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const clusters = await ctx.db
      .query("queryClusters")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();

    clusters.sort((a, b) => b.count - a.count);

    const top8 = clusters.slice(0, 8);
    const rest = clusters.slice(8);

    const result: { name: string; value: number }[] = top8.map((c) => ({
      name: c.label,
      value: c.count,
    }));

    if (rest.length > 0) {
      const otherTotal = rest.reduce((sum, c) => sum + c.count, 0);
      result.push({ name: "Other", value: otherTotal });
    }

    return result;
  },
});

// ── 5. getUnansweredQueue ────────────────────────────────────────────

export const getUnansweredQueue = query({
  args: {
    courseId: v.id("courses"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = args.limit ?? 10;

    const clusters = await ctx.db
      .query("queryClusters")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();

    const unanswered = clusters
      .filter((c) => c.unansweredCount > 0)
      .sort((a, b) => b.unansweredCount - a.unansweredCount)
      .slice(0, limit);

    return unanswered.map((c) => ({
      _id: c._id,
      question: c.canonicalQuestion,
      timesAsked: c.count,
      avgConfidence: c.avgConfidence,
      lastAsked: c.lastUpdated,
    }));
  },
});

// ── 6. getClusterList ────────────────────────────────────────────────

export const getClusterList = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const clusters = await ctx.db
      .query("queryClusters")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();

    clusters.sort((a, b) => b.count - a.count);

    return clusters.map((c) => ({
      ...c,
      answeredPercent:
        c.count > 0 ? Math.round((c.answeredCount / c.count) * 100) : 0,
    }));
  },
});

// ── 7. getClusterDetail ──────────────────────────────────────────────

export const getClusterDetail = query({
  args: {
    clusterId: v.id("queryClusters"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.get(args.clusterId);
  },
});

// ── 8. getFeedbackStats ──────────────────────────────────────────────

export const getFeedbackStats = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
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

    const positive = positives.length;
    const negative = negatives.length;
    const total = positive + negative;
    const satisfactionPercent =
      total > 0 ? Math.round((positive / total) * 100) : 0;

    return { positive, negative, total, satisfactionPercent };
  },
});

// ── 9. getDocumentUsage ──────────────────────────────────────────────

export const getDocumentUsage = query({
  args: {
    courseId: v.id("courses"),
    from: v.number(),
    to: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const messages = await getAssistantMessagesInRange(
      ctx,
      args.courseId,
      args.from,
      args.to
    );

    const counts = new Map<string, { documentId: string; count: number }>();
    for (const msg of messages) {
      const sources = msg.sources as
        | Array<{ documentId?: string; documentTitle?: string }>
        | undefined;
      if (!sources) continue;
      const seenInThisMessage = new Set<string>();
      for (const src of sources) {
        // Cached-source rows can be persisted without a documentId; skip
        // those for usage analytics rather than crashing on db.get(undefined).
        if (!src.documentId) continue;
        if (seenInThisMessage.has(src.documentId)) continue;
        seenInThisMessage.add(src.documentId);
        const entry = counts.get(src.documentId) ?? {
          documentId: src.documentId,
          count: 0,
        };
        entry.count += 1;
        counts.set(src.documentId, entry);
      }
    }

    const entries = Array.from(counts.values()).sort(
      (a, b) => b.count - a.count
    );

    // Resolve titles + category
    const enriched = await Promise.all(
      entries.map(async (e) => {
        const doc = (await ctx.db.get(e.documentId as never)) as unknown as
          | { title?: string; category?: string }
          | null;
        return {
          documentId: e.documentId,
          title: doc?.title ?? "Unknown document",
          category: doc?.category,
          count: e.count,
        };
      })
    );

    return enriched;
  },
});

// ── 10. getRecentNegativeFeedback ────────────────────────────────────

export const getRecentNegativeFeedback = query({
  args: {
    courseId: v.id("courses"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const limit = args.limit ?? 10;
    const negatives = await ctx.db
      .query("feedback")
      .withIndex("by_course_vote", (q) =>
        q.eq("courseId", args.courseId).eq("vote", "down")
      )
      .collect();

    negatives.sort((a, b) => b.createdAt - a.createdAt);
    const recent = negatives.slice(0, limit);

    const enriched = await Promise.all(
      recent.map(async (fb) => {
        const message = await ctx.db.get(fb.messageId);
        const conv = await ctx.db.get(fb.conversationId);

        // Look up the user message that triggered this assistant response
        let questionText: string | undefined;
        if (conv) {
          const convMessages = await ctx.db
            .query("messages")
            .withIndex("by_conversation_created", (q) =>
              q.eq("conversationId", conv._id)
            )
            .collect();
          const idx = convMessages.findIndex((m) => m._id === fb.messageId);
          if (idx > 0) {
            for (let i = idx - 1; i >= 0; i--) {
              if (convMessages[i].role === "user") {
                questionText = convMessages[i].content;
                break;
              }
            }
          }
        }

        return {
          _id: fb._id,
          createdAt: fb.createdAt,
          comment: fb.comment,
          question: questionText,
          assistantSnippet: message?.content?.slice(0, 240),
        };
      })
    );

    return enriched;
  },
});
