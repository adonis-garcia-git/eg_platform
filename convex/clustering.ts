"use node";

import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

// ── Public action: assign a query to the nearest cluster ──────────

export const assignToCluster = action({
  args: {
    queryEmbedding: v.array(v.float64()),
    queryText: v.string(),
    courseId: v.id("courses"),
    wasAnswered: v.boolean(),
    confidenceScore: v.number(),
  },
  handler: async (ctx, args) => {
    const results = await ctx.vectorSearch("queryClusters", "by_centroid", {
      vector: args.queryEmbedding,
      limit: 1,
      filter: (q) => q.eq("courseId", args.courseId),
    });

    if (results.length > 0 && results[0]._score >= 0.85) {
      await ctx.runMutation(internal.clustering.incrementCluster, {
        clusterId: results[0]._id,
        queryEmbedding: args.queryEmbedding,
        wasAnswered: args.wasAnswered,
        confidenceScore: args.confidenceScore,
      });
    } else {
      await ctx.runMutation(internal.clustering.createCluster, {
        courseId: args.courseId,
        queryText: args.queryText,
        queryEmbedding: args.queryEmbedding,
        wasAnswered: args.wasAnswered,
        confidenceScore: args.confidenceScore,
      });
    }
  },
});

// ── Internal mutation: increment existing cluster ─────────────────

export const incrementCluster = internalMutation({
  args: {
    clusterId: v.id("queryClusters"),
    queryEmbedding: v.array(v.float64()),
    wasAnswered: v.boolean(),
    confidenceScore: v.number(),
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
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("queryClusters", {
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
  },
});

// ── Nightly maintenance: merge similar clusters, archive stale ────

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export const runClustering = internalAction({
  args: {},
  handler: async (ctx) => {
    const courses = await ctx.runQuery(internal.courses.getActiveCourses);

    for (const course of courses) {
      const clusters = await ctx.runQuery(internal.clustering.getClustersForCourse, {
        courseId: course._id,
      });

      const now = Date.now();
      const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
      const merged = new Set<string>();

      // Merge: pairwise cosine similarity > 0.92
      for (let i = 0; i < clusters.length; i++) {
        if (merged.has(clusters[i]._id)) continue;
        for (let j = i + 1; j < clusters.length; j++) {
          if (merged.has(clusters[j]._id)) continue;
          const sim = cosineSimilarity(
            clusters[i].centroidEmbedding,
            clusters[j].centroidEmbedding
          );
          if (sim > 0.92) {
            // Merge smaller into larger
            const [larger, smaller] =
              clusters[i].count >= clusters[j].count
                ? [clusters[i], clusters[j]]
                : [clusters[j], clusters[i]];

            const totalCount = larger.count + smaller.count;
            const mergedCentroid = larger.centroidEmbedding.map(
              (val, idx) =>
                (val * larger.count + smaller.centroidEmbedding[idx] * smaller.count) /
                totalCount
            );

            await ctx.runMutation(internal.clustering.mergeClusters, {
              keepId: larger._id,
              deleteId: smaller._id,
              newCount: totalCount,
              newAnsweredCount: larger.answeredCount + smaller.answeredCount,
              newUnansweredCount: larger.unansweredCount + smaller.unansweredCount,
              newAvgConfidence:
                (larger.avgConfidence * larger.count +
                  smaller.avgConfidence * smaller.count) /
                totalCount,
              newCentroid: mergedCentroid,
              newLast24hCount: (larger.last24hCount ?? 0) + (smaller.last24hCount ?? 0),
            });
            merged.add(smaller._id);
          }
        }
      }

      // Archive: delete clusters with count === 0 or stale > 60 days
      for (const cluster of clusters) {
        if (merged.has(cluster._id)) continue;
        if (
          cluster.count === 0 ||
          now - cluster.lastUpdated > sixtyDaysMs
        ) {
          await ctx.runMutation(internal.clustering.deleteCluster, {
            clusterId: cluster._id,
          });
        }
      }

      // Reset last24hCount on all remaining clusters
      const remaining = await ctx.runQuery(internal.clustering.getClustersForCourse, {
        courseId: course._id,
      });
      for (const cluster of remaining) {
        await ctx.runMutation(internal.clustering.resetDailyCount, {
          clusterId: cluster._id,
        });
      }
    }
  },
});

// ── Label unlabeled clusters via Claude Haiku ─────────────────────

export const labelUnlabeledClusters = internalAction({
  args: {},
  handler: async (ctx) => {
    const unlabeled = await ctx.runQuery(
      internal.clustering.getUnlabeledClusters
    );

    const BATCH_SIZE = 10;
    for (let i = 0; i < unlabeled.length; i += BATCH_SIZE) {
      const batch = unlabeled.slice(i, i + BATCH_SIZE);

      await Promise.all(
        batch.map(async (cluster) => {
          try {
            const response = await fetch(
              "https://api.anthropic.com/v1/messages",
              {
                method: "POST",
                headers: {
                  "x-api-key": process.env.ANTHROPIC_API_KEY!,
                  "anthropic-version": "2023-06-01",
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: "claude-haiku-4-5-20251001",
                  max_tokens: 30,
                  temperature: 0,
                  messages: [
                    {
                      role: "user",
                      content: `Given this student question about a university course, provide a concise 3-6 word topic label: ${cluster.canonicalQuestion}`,
                    },
                  ],
                }),
              }
            );

            if (!response.ok) return;

            const data = await response.json();
            const label = data.content[0].text.trim();

            await ctx.runMutation(internal.clustering.setLabel, {
              clusterId: cluster._id,
              label,
            });
          } catch {
            // Skip failed labels, will retry next run
          }
        })
      );
    }
  },
});

// ── Internal helpers ──────────────────────────────────────────────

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

