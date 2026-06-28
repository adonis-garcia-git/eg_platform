import { internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { recordTopicEncounter } from "./studentProfiles";

// Phase 4: link an answered exchange to its topic cluster, and record the
// student's weak-spot encounter. Both are best-effort and only run when the
// route passes a conversationId (i.e. tracking is enabled for the course).
async function attributeToStudent(
  ctx: MutationCtx,
  opts: {
    conversationId?: Id<"conversations">;
    assistantMessageId?: Id<"messages">;
    clusterId: Id<"queryClusters">;
    courseId: Id<"courses">;
    topicLabel: string;
    wasAnswered: boolean;
    confidenceScore: number;
  }
): Promise<void> {
  if (opts.assistantMessageId) {
    const msg = await ctx.db.get(opts.assistantMessageId);
    if (msg?.metadata) {
      await ctx.db.patch(opts.assistantMessageId, {
        metadata: { ...msg.metadata, clusterId: opts.clusterId },
      });
    }
  }
  if (opts.conversationId) {
    await recordTopicEncounter(ctx, {
      conversationId: opts.conversationId,
      clusterId: opts.clusterId,
      courseId: opts.courseId,
      topicLabel: opts.topicLabel,
      wasAnswered: opts.wasAnswered,
      confidenceScore: opts.confidenceScore,
    });
  }
}

// ── Internal mutation: increment existing cluster ─────────────────

export const incrementCluster = internalMutation({
  args: {
    clusterId: v.id("queryClusters"),
    queryEmbedding: v.array(v.float64()),
    wasAnswered: v.boolean(),
    confidenceScore: v.number(),
    conversationId: v.optional(v.id("conversations")),
    assistantMessageId: v.optional(v.id("messages")),
  },
  handler: async (ctx, args) => {
    const cluster = await ctx.db.get(args.clusterId);
    if (!cluster) return;

    const newCount = cluster.count + 1;
    const newLast24h = (cluster.last24hCount ?? 0) + 1;

    // Rolling average for confidence
    const newAvgConfidence =
      (cluster.avgConfidence * cluster.count + args.confidenceScore) / newCount;

    // Weighted incremental average for centroid embedding
    const newCentroid = cluster.centroidEmbedding.map(
      (val, i) =>
        (val * cluster.count + args.queryEmbedding[i]) / newCount
    );

    await ctx.db.patch(args.clusterId, {
      count: newCount,
      answeredCount: args.wasAnswered
        ? cluster.answeredCount + 1
        : cluster.answeredCount,
      unansweredCount: args.wasAnswered
        ? cluster.unansweredCount
        : cluster.unansweredCount + 1,
      last24hCount: newLast24h,
      avgConfidence: newAvgConfidence,
      centroidEmbedding: newCentroid,
      lastUpdated: Date.now(),
    });

    await attributeToStudent(ctx, {
      conversationId: args.conversationId,
      assistantMessageId: args.assistantMessageId,
      clusterId: args.clusterId,
      courseId: cluster.courseId,
      topicLabel: cluster.label || cluster.canonicalQuestion,
      wasAnswered: args.wasAnswered,
      confidenceScore: args.confidenceScore,
    });
  },
});

// ── Internal mutation: create a new cluster ───────────────────────

export const createCluster = internalMutation({
  args: {
    courseId: v.id("courses"),
    queryText: v.string(),
    queryEmbedding: v.array(v.float64()),
    wasAnswered: v.boolean(),
    confidenceScore: v.number(),
    conversationId: v.optional(v.id("conversations")),
    assistantMessageId: v.optional(v.id("messages")),
  },
  handler: async (ctx, args) => {
    const clusterId = await ctx.db.insert("queryClusters", {
      courseId: args.courseId,
      label: args.queryText,
      canonicalQuestion: args.queryText,
      count: 1,
      answeredCount: args.wasAnswered ? 1 : 0,
      unansweredCount: args.wasAnswered ? 0 : 1,
      avgConfidence: args.confidenceScore,
      centroidEmbedding: args.queryEmbedding,
      lastUpdated: Date.now(),
      last24hCount: 1,
      isLabeled: false,
    });

    await attributeToStudent(ctx, {
      conversationId: args.conversationId,
      assistantMessageId: args.assistantMessageId,
      clusterId,
      courseId: args.courseId,
      topicLabel: args.queryText,
      wasAnswered: args.wasAnswered,
      confidenceScore: args.confidenceScore,
    });
  },
});

// ── Queries ───────────────────────────────────────────────────────

export const getClustersForCourse = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("queryClusters")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

export const getUnlabeledClusters = internalQuery({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("queryClusters").collect();
    return all.filter((c) => c.isLabeled !== true);
  },
});

// ── Mutations used by nightly maintenance ─────────────────────────

export const setLabel = internalMutation({
  args: {
    clusterId: v.id("queryClusters"),
    label: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.clusterId, {
      label: args.label,
      isLabeled: true,
      lastUpdated: Date.now(),
    });
  },
});

export const mergeClusters = internalMutation({
  args: {
    keepId: v.id("queryClusters"),
    deleteId: v.id("queryClusters"),
    newCount: v.number(),
    newAnsweredCount: v.number(),
    newUnansweredCount: v.number(),
    newAvgConfidence: v.number(),
    newCentroid: v.array(v.float64()),
    newLast24hCount: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.keepId, {
      count: args.newCount,
      answeredCount: args.newAnsweredCount,
      unansweredCount: args.newUnansweredCount,
      avgConfidence: args.newAvgConfidence,
      centroidEmbedding: args.newCentroid,
      last24hCount: args.newLast24hCount,
      lastUpdated: Date.now(),
    });
    await ctx.db.delete(args.deleteId);
  },
});

export const deleteCluster = internalMutation({
  args: { clusterId: v.id("queryClusters") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.clusterId);
  },
});

export const resetDailyCount = internalMutation({
  args: { clusterId: v.id("queryClusters") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.clusterId, { last24hCount: 0 });
  },
});
