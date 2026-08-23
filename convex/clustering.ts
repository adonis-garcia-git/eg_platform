"use node";

import { action, internalAction } from "./_generated/server";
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
    // Phase 4: present only when per-student tracking is enabled for the
    // course. Used to attribute this exchange's topic to the student.
    conversationId: v.optional(v.id("conversations")),
    assistantMessageId: v.optional(v.id("messages")),
  },
  handler: async (ctx, args) => {
    const results = await ctx.vectorSearch("queryClusters", "by_centroid", {
      vector: args.queryEmbedding,
      limit: 1,
      filter: (q) => q.eq("courseId", args.courseId),
    });

    if (results.length > 0 && results[0]._score >= 0.85) {
      await ctx.runMutation(internal.clusteringHelpers.incrementCluster, {
        clusterId: results[0]._id,
        queryEmbedding: args.queryEmbedding,
        wasAnswered: args.wasAnswered,
        confidenceScore: args.confidenceScore,
        conversationId: args.conversationId,
        assistantMessageId: args.assistantMessageId,
      });
    } else {
      await ctx.runMutation(internal.clusteringHelpers.createCluster, {
        courseId: args.courseId,
        queryText: args.queryText,
        queryEmbedding: args.queryEmbedding,
        wasAnswered: args.wasAnswered,
        confidenceScore: args.confidenceScore,
        conversationId: args.conversationId,
        assistantMessageId: args.assistantMessageId,
      });
    }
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
      const clusters = await ctx.runQuery(
        internal.clusteringHelpers.getClustersForCourse,
        { courseId: course._id }
      );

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
            const [larger, smaller] =
              clusters[i].count >= clusters[j].count
                ? [clusters[i], clusters[j]]
                : [clusters[j], clusters[i]];

            const totalCount = larger.count + smaller.count;
            const mergedCentroid = larger.centroidEmbedding.map(
              (val, idx) =>
                (val * larger.count +
                  smaller.centroidEmbedding[idx] * smaller.count) /
                totalCount
            );

            await ctx.runMutation(internal.clusteringHelpers.mergeClusters, {
              keepId: larger._id,
              deleteId: smaller._id,
              newCount: totalCount,
              newAnsweredCount: larger.answeredCount + smaller.answeredCount,
              newUnansweredCount:
                larger.unansweredCount + smaller.unansweredCount,
              newAvgConfidence:
                (larger.avgConfidence * larger.count +
                  smaller.avgConfidence * smaller.count) /
                totalCount,
              newCentroid: mergedCentroid,
              newLast24hCount:
                (larger.last24hCount ?? 0) + (smaller.last24hCount ?? 0),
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
          await ctx.runMutation(internal.clusteringHelpers.deleteCluster, {
            clusterId: cluster._id,
          });
        }
      }

      // Reset last24hCount on all remaining clusters
      const remaining = await ctx.runQuery(
        internal.clusteringHelpers.getClustersForCourse,
        { courseId: course._id }
      );
      for (const cluster of remaining) {
        await ctx.runMutation(internal.clusteringHelpers.resetDailyCount, {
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
      internal.clusteringHelpers.getUnlabeledClusters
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

            await ctx.runMutation(internal.clusteringHelpers.setLabel, {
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
