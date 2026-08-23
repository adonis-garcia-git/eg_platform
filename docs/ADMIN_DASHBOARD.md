# Admin Dashboard Specification

## Analytics Data Flow

```
Student asks question → Message saved with metadata → Cron job clusters queries nightly
                                                    → Real-time Convex subscriptions update dashboard
```

## Query Clustering Pipeline

### Algorithm: Cosine Similarity Threshold Clustering
Simpler and more practical than HDBSCAN for this scale (~1,000-10,000 queries).

```typescript
// When a new query is saved:
async function assignToCluster(queryEmbedding: number[], courseId: Id<"courses">) {
  // 1. Search existing cluster centroids
  const matches = await ctx.vectorSearch("queryClusters", "by_centroid", {
    vector: queryEmbedding,
    limit: 1,
    filter: (q) => q.eq("courseId", courseId),
  });

  if (matches.length > 0 && matches[0]._score >= 0.85) {
    // 2a. Assign to existing cluster — update count
    await ctx.runMutation(internal.analytics.incrementCluster, {
      clusterId: matches[0]._id,
      wasAnswered,
      confidenceScore,
    });
  } else {
    // 2b. Create new cluster with this query as seed
    await ctx.runMutation(internal.analytics.createCluster, {
      courseId,
      canonicalQuestion: queryText,
      centroidEmbedding: queryEmbedding,
      wasAnswered,
      confidenceScore,
    });
  }
}
```

### Nightly Maintenance Cron
- Re-label clusters with LLM (batch: send top 5 questions per cluster)
- Merge clusters with cosine similarity > 0.92 between centroids
- Archive clusters with 0 new queries in 60+ days
- Recalculate centroid embeddings (average of all query embeddings in cluster)

## KPI Calculations

### Answer Rate
```
answeredCount / totalCount * 100
where wasAnswered = true in message metadata
```

### Trending Detection
```
If (last_24h_count > 2 * rolling_7day_avg) AND (last_24h_count >= 3):
  → Flag as trending
```

### Satisfaction Score
```
(positive_feedback / total_feedback) * 100
Only for messages that received feedback (many won't)
```

## Email Digest (via Convex Cron + Resend)

Recipients: users with `role: "admin"` only (`convex/emailHelpers.ts` queries the `by_role` index for `"admin"`; users with `role: "superadmin"` do NOT receive digests).

### Daily Digest (1:00 PM UTC)
- Subject: "[EG Platform] Daily Summary — {date}"
- Content:
  - Queries yesterday: X (↑/↓ Y% from prior day)
  - Unanswered: X new
  - Top 3 unanswered questions by frequency
  - Any trending topics flagged

### Weekly Digest (Monday 1:00 PM UTC)
- Subject: "[EG Platform] Weekly Report — Week of {date}"
- Content:
  - Total queries this week
  - Answer rate trend (compared to last week)
  - Top 10 most asked questions
  - Top 5 unanswered questions (with "times asked" count)
  - Document coverage gaps (clusters with low confidence + high volume)
  - Satisfaction trend chart (inline or as image)
  - Recommended actions (e.g., "Consider uploading materials about Lab 5 grading")

## Export Functionality

### CSV Export
Available on the Questions page. Exports:
- Cluster label, total count, answered %, avg confidence, representative question, date range

### Analytics API (future)
Expose read-only Convex queries for programmatic access to analytics data.
