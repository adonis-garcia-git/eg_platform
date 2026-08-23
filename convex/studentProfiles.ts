import { query } from "./_generated/server";
import { v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { getCurrentClerkId, requireAdmin } from "./authHelpers";

// ── Weakness scoring ──────────────────────────────────────────────
// A higher score means a topic the student struggles with more. Unanswered
// questions and downvotes weigh most; low average confidence adds a nudge;
// raw frequency is a mild tie-breaker.
function weaknessScore(w: {
  count: number;
  unansweredCount: number;
  negativeFeedbackCount: number;
  avgConfidence: number;
}): number {
  return (
    w.unansweredCount * 3 +
    w.negativeFeedbackCount * 2 +
    (1 - w.avgConfidence) * 2 +
    w.count * 0.25
  );
}

// ── Recorder (called from the clustering path) ────────────────────
// Plain helper operating on ctx.db so it can be invoked from the (non-"use
// node") clusteringHelpers mutations. Upserts the caller's studentProfile and
// the matching weak-spot entry. No-ops when the conversation has no userId
// (legacy/anonymous conversations created before Phase 4).
export async function recordTopicEncounter(
  ctx: MutationCtx,
  args: {
    conversationId: Id<"conversations">;
    clusterId: Id<"queryClusters">;
    courseId: Id<"courses">;
    topicLabel: string;
    wasAnswered: boolean;
    confidenceScore: number;
  }
): Promise<void> {
  const conversation = await ctx.db.get(args.conversationId);
  const clerkId = conversation?.userId;
  if (!clerkId) return;

  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
    .unique();

  const now = Date.now();
  const profile = await ctx.db
    .query("studentProfiles")
    .withIndex("by_course_clerk", (q) =>
      q.eq("courseId", args.courseId).eq("clerkId", clerkId)
    )
    .unique();

  if (!profile) {
    await ctx.db.insert("studentProfiles", {
      courseId: args.courseId,
      clerkId,
      email: user?.email,
      name: user?.name,
      weakSpots: [
        {
          clusterId: args.clusterId,
          topicLabel: args.topicLabel,
          count: 1,
          unansweredCount: args.wasAnswered ? 0 : 1,
          negativeFeedbackCount: 0,
          avgConfidence: args.confidenceScore,
          lastSeenAt: now,
        },
      ],
      messageCount: 1,
      avgConfidence: args.confidenceScore,
      upvotes: 0,
      downvotes: 0,
      updatedAt: now,
    });
    return;
  }

  const weakSpots = [...profile.weakSpots];
  const idx = weakSpots.findIndex((w) => w.clusterId === args.clusterId);
  if (idx >= 0) {
    const w = weakSpots[idx];
    const newCount = w.count + 1;
    weakSpots[idx] = {
      ...w,
      // Refresh the label opportunistically (new clusters start unlabeled).
      topicLabel: args.topicLabel || w.topicLabel,
      count: newCount,
      unansweredCount: w.unansweredCount + (args.wasAnswered ? 0 : 1),
      avgConfidence:
        (w.avgConfidence * w.count + args.confidenceScore) / newCount,
      lastSeenAt: now,
    };
  } else {
    weakSpots.push({
      clusterId: args.clusterId,
      topicLabel: args.topicLabel,
      count: 1,
      unansweredCount: args.wasAnswered ? 0 : 1,
      negativeFeedbackCount: 0,
      avgConfidence: args.confidenceScore,
      lastSeenAt: now,
    });
  }

  const newMessageCount = profile.messageCount + 1;
  await ctx.db.patch(profile._id, {
    weakSpots,
    messageCount: newMessageCount,
    avgConfidence:
      (profile.avgConfidence * profile.messageCount + args.confidenceScore) /
      newMessageCount,
    // Keep denormalized identity fresh if it was missing before.
    email: profile.email ?? user?.email,
    name: profile.name ?? user?.name,
    updatedAt: now,
  });
}

// ── Feedback attribution (called from feedback.submit) ────────────
// Records a vote on the student's profile. On a downvote, increments the
// matching weak-spot's negativeFeedbackCount when the topic cluster is known.
export async function recordFeedbackVote(
  ctx: MutationCtx,
  args: {
    clerkId: string;
    courseId: Id<"courses">;
    vote: "up" | "down";
    clusterId?: Id<"queryClusters">;
  }
): Promise<void> {
  const profile = await ctx.db
    .query("studentProfiles")
    .withIndex("by_course_clerk", (q) =>
      q.eq("courseId", args.courseId).eq("clerkId", args.clerkId)
    )
    .unique();
  if (!profile) return;

  const now = Date.now();
  const patch: Record<string, unknown> = { updatedAt: now };

  if (args.vote === "up") {
    patch.upvotes = profile.upvotes + 1;
  } else {
    patch.downvotes = profile.downvotes + 1;
    if (args.clusterId) {
      const weakSpots = [...profile.weakSpots];
      const idx = weakSpots.findIndex((w) => w.clusterId === args.clusterId);
      if (idx >= 0) {
        weakSpots[idx] = {
          ...weakSpots[idx],
          negativeFeedbackCount: weakSpots[idx].negativeFeedbackCount + 1,
        };
        patch.weakSpots = weakSpots;
      }
    }
  }

  await ctx.db.patch(profile._id, patch);
}

// ── Student-facing query (strictly self-scoped) ──────────────────
// Returns ONLY the calling student's own profile. Never accepts a clerkId
// argument, so one student can never read another's data.
export const getMyProfile = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    const clerkId = await getCurrentClerkId(ctx);
    const profile = await ctx.db
      .query("studentProfiles")
      .withIndex("by_course_clerk", (q) =>
        q.eq("courseId", args.courseId).eq("clerkId", clerkId)
      )
      .unique();

    if (!profile) {
      return { hasData: false as const };
    }

    const ranked = [...profile.weakSpots]
      .sort((a, b) => weaknessScore(b) - weaknessScore(a))
      .slice(0, 8)
      .map((w) => ({
        topicLabel: w.topicLabel,
        count: w.count,
        unansweredCount: w.unansweredCount,
        negativeFeedbackCount: w.negativeFeedbackCount,
        avgConfidence: w.avgConfidence,
        lastSeenAt: w.lastSeenAt,
      }));

    return {
      hasData: true as const,
      messageCount: profile.messageCount,
      avgConfidence: profile.avgConfidence,
      upvotes: profile.upvotes,
      downvotes: profile.downvotes,
      updatedAt: profile.updatedAt,
      weakSpots: ranked,
    };
  },
});

// ── Staff aggregate query (admin-only, no names) ─────────────────
// Aggregates weak spots across the cohort by topic. Emits NO student
// identifiers (clerkId / email / name), per decision #3.
export const getCohortWeakSpots = query({
  args: { courseId: v.id("courses"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = args.limit ?? 15;

    const profiles = await ctx.db
      .query("studentProfiles")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();

    type Agg = {
      topicLabel: string;
      students: number;
      totalCount: number;
      unansweredCount: number;
      negativeFeedbackCount: number;
      confidenceSum: number;
      confidenceN: number;
    };
    const byCluster = new Map<string, Agg>();

    for (const p of profiles) {
      for (const w of p.weakSpots) {
        const key = w.clusterId as string;
        const agg =
          byCluster.get(key) ??
          ({
            topicLabel: w.topicLabel,
            students: 0,
            totalCount: 0,
            unansweredCount: 0,
            negativeFeedbackCount: 0,
            confidenceSum: 0,
            confidenceN: 0,
          } satisfies Agg);
        agg.topicLabel = w.topicLabel || agg.topicLabel;
        agg.students += 1; // one row per profile = one distinct student
        agg.totalCount += w.count;
        agg.unansweredCount += w.unansweredCount;
        agg.negativeFeedbackCount += w.negativeFeedbackCount;
        agg.confidenceSum += w.avgConfidence * w.count;
        agg.confidenceN += w.count;
        byCluster.set(key, agg);
      }
    }

    const rows = [...byCluster.values()]
      .map((a) => ({
        topicLabel: a.topicLabel,
        students: a.students,
        totalCount: a.totalCount,
        unansweredCount: a.unansweredCount,
        negativeFeedbackCount: a.negativeFeedbackCount,
        avgConfidence: a.confidenceN > 0 ? a.confidenceSum / a.confidenceN : 0,
      }))
      .sort(
        (a, b) =>
          b.unansweredCount * 3 +
          b.negativeFeedbackCount * 2 +
          b.students -
          (a.unansweredCount * 3 + a.negativeFeedbackCount * 2 + a.students)
      )
      .slice(0, limit);

    return { totalStudents: profiles.length, topics: rows };
  },
});
