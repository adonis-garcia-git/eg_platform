# Database Schema (Convex)

> Source of truth is `convex/schema.ts`. This file is a readable summary; when
> they disagree, the code wins. Last reconciled after Phase 5 (work review).

## Core Tables

```typescript
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // ── Courses ──────────────────────────────────────────────
  courses: defineTable({
    name: v.string(),          // "General Engineering"
    code: v.string(),          // "EG-UY 1003"
    semester: v.string(),      // "Spring 2026"
    isActive: v.boolean(),
    settings: v.object({
      // Core retrieval/answer config
      maxQueriesPerDay: v.number(),
      systemPrompt: v.string(),
      topK: v.number(),                   // default 8
      similarityThreshold: v.number(),    // default 0.4 (Qwen3 sims run low)
      embeddingModel: v.string(),         // "qwen/qwen3-embedding-8b"
      embeddingDimensions: v.number(),    // 1536
      answerModel: v.optional(v.string()),   // overrides MODELS.answer
      utilityModel: v.optional(v.string()),  // overrides MODELS.utility
      // Extended settings (Settings page)
      mqExpansions: v.optional(v.number()),
      llmRerank: v.optional(v.boolean()),
      semanticCache: v.optional(v.boolean()),
      verifyCitations: v.optional(v.boolean()),     // Phase 2, default-on
      visionModel: v.optional(v.string()),          // Phase 3, default MODELS.vision
      trackStudentProfiles: v.optional(v.boolean()),// Phase 4, default-on
      temperature: v.optional(v.number()),
      maxOutputTokens: v.optional(v.number()),
      streaming: v.optional(v.boolean()),
      perStudentPerMinute: v.optional(v.number()),
      profanityFilter: v.optional(v.boolean()),
      hardCourseCap: v.optional(v.boolean()),
      fallbackBehavior: v.optional(
        v.union(v.literal("eggbert"), v.literal("strict"), v.literal("general"))
      ),
      followUpEnabled: v.optional(v.boolean()),
      requireFeedback: v.optional(v.boolean()),
      lastSettingsEditAt: v.optional(v.number()),
      lastSettingsEditBy: v.optional(v.string()),
      monthlyBudgetUsd: v.optional(v.number()),
    }),
    createdAt: v.number(),
    updatedAt: v.number(),
    reembedStatus: v.optional(
      v.union(v.literal("idle"), v.literal("running"),
              v.literal("complete"), v.literal("error"))
    ),
    reembedProgress: v.optional(v.number()),
  }).index("by_code", ["code"])
    .index("by_active", ["isActive"]),

  // ── Documents ────────────────────────────────────────────
  documents: defineTable({
    courseId: v.id("courses"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),       // "pdf", "docx", "txt", "image/png", ...
    storageId: v.id("_storage"),
    status: v.union(
      v.literal("uploading"), v.literal("processing"),
      v.literal("ready"), v.literal("error")
    ),
    chunkCount: v.number(),
    version: v.number(),
    category: v.optional(v.string()),   // e.g. "Rubrics" (drives work review)
    errorMessage: v.optional(v.string()),
    extractedTextPreview: v.optional(v.string()),
    extractedCharCount: v.optional(v.number()),
    // Google Drive ingestion fields (driveFileId, driveWebViewLink, mimeType,
    // pageCount, etc.) also present (see schema.ts).
    uploadedBy: v.string(),
    uploadedAt: v.number(),
    updatedAt: v.number(),
  }).index("by_course", ["courseId"])
    .index("by_course_status", ["courseId", "status"])
    .index("by_course_category", ["courseId", "category"]),

  // ── Chunks (with vector embeddings) ──────────────────────
  chunks: defineTable({
    documentId: v.id("documents"),
    courseId: v.id("courses"),
    content: v.string(),
    contextSummary: v.optional(v.string()),
    metadata: v.object({
      pageNumber: v.optional(v.number()),
      sectionHeading: v.optional(v.string()),
      chunkIndex: v.number(),
      // Phase 3 (multimodal): image-derived chunks
      mediaType: v.optional(
        v.union(v.literal("text"), v.literal("diagram"), v.literal("image"))
      ),
      imageStorageId: v.optional(v.id("_storage")),
    }),
    embedding: v.array(v.float64()),
    embeddingModel: v.string(),
  }).index("by_document", ["documentId"])
    .index("by_course", ["courseId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 1536,
      filterFields: ["courseId"],   // NOTE: only courseId (no category/doc filter)
    }),

  // ── Conversations ────────────────────────────────────────
  conversations: defineTable({
    courseId: v.id("courses"),
    sessionId: v.string(),          // anonymous browser session
    userId: v.optional(v.string()), // Clerk subject; populated since Phase 4
    title: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_session", ["sessionId"])
    .index("by_course", ["courseId"])
    .index("by_course_updated", ["courseId", "updatedAt"])
    .index("by_user", ["userId"]),

  // ── Messages ─────────────────────────────────────────────
  messages: defineTable({
    conversationId: v.id("conversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    sources: v.optional(v.array(v.object({
      // chunkId/documentId/score optional: cached sources store only title+snippet
      chunkId: v.optional(v.id("chunks")),
      documentId: v.optional(v.id("documents")),
      documentTitle: v.string(),
      snippet: v.string(),
      pageNumber: v.optional(v.number()),
      score: v.optional(v.number()),
      // Phase 2 (citation verifier)
      index: v.optional(v.number()),        // 1-based, matches inline [n]
      verified: v.optional(v.boolean()),
      verificationVerdict: v.optional(
        v.union(v.literal("supported"), v.literal("partial"), v.literal("unsupported"))
      ),
    }))),
    metadata: v.optional(v.object({
      model: v.string(),
      promptVersion: v.string(),
      inputTokens: v.number(),
      outputTokens: v.number(),
      latencyMs: v.number(),
      wasAnswered: v.boolean(),
      confidenceScore: v.number(),
      cachedResponse: v.optional(v.boolean()),
      // Phase 2
      citationVerified: v.optional(v.boolean()),
      unsupportedCitations: v.optional(v.number()),
      // Phase 4: topic cluster (patched in after clustering; downvote attribution)
      clusterId: v.optional(v.id("queryClusters")),
      // Phase 5: present when this message is a work-review critique
      workReviewContext: v.optional(v.object({
        workId: v.id("studentWork"),
        workType: v.string(),
        rubricDocumentId: v.id("documents"),
      })),
    })),
    flagged: v.optional(v.boolean()),
    createdAt: v.number(),
  }).index("by_conversation", ["conversationId"])
    .index("by_conversation_created", ["conversationId", "createdAt"]),

  // ── Feedback ─────────────────────────────────────────────
  feedback: defineTable({
    messageId: v.id("messages"),
    conversationId: v.id("conversations"),
    courseId: v.id("courses"),
    vote: v.union(v.literal("up"), v.literal("down")),
    comment: v.optional(v.string()),
    sessionId: v.string(),
    createdAt: v.number(),
  }).index("by_message", ["messageId"])
    .index("by_course", ["courseId"])
    .index("by_course_vote", ["courseId", "vote"]),

  // ── Query Clusters (analytics) ───────────────────────────
  queryClusters: defineTable({
    courseId: v.id("courses"),
    label: v.string(),             // Haiku-generated topic label
    canonicalQuestion: v.string(),
    count: v.number(),
    answeredCount: v.number(),
    unansweredCount: v.number(),
    avgConfidence: v.number(),
    centroidEmbedding: v.array(v.float64()),
    lastUpdated: v.number(),
    last24hCount: v.optional(v.number()),
    isLabeled: v.optional(v.boolean()),
  }).index("by_course", ["courseId"])
    .index("by_course_count", ["courseId", "count"])
    .index("by_course_unanswered", ["courseId", "unansweredCount"])
    .vectorIndex("by_centroid", {
      vectorField: "centroidEmbedding", dimensions: 1536, filterFields: ["courseId"],
    }),

  // ── Semantic Cache ───────────────────────────────────────
  semanticCache: defineTable({
    courseId: v.id("courses"),
    queryEmbedding: v.array(v.float64()),
    queryText: v.string(),
    responseText: v.string(),
    sources: v.array(v.object({ documentTitle: v.string(), snippet: v.string() })),
    hitCount: v.number(),
    createdAt: v.number(),
    expiresAt: v.number(),
  }).index("by_course", ["courseId"])
    .index("by_expires", ["expiresAt"])
    .vectorIndex("by_query", {
      vectorField: "queryEmbedding", dimensions: 1536, filterFields: ["courseId"],
    }),

  // ── Users (synced from Clerk) ────────────────────────────
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.union(v.literal("student"), v.literal("admin"), v.literal("superadmin")),
    banned: v.optional(v.boolean()),
    courseIds: v.array(v.id("courses")),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_clerk_id", ["clerkId"])
    .index("by_role", ["role"]),

  // ════════════════════════════════════════════════════════
  // Phase 1: Evaluation harness
  // ════════════════════════════════════════════════════════
  goldenQuestions: defineTable({
    courseId: v.id("courses"),
    question: v.string(),
    expectedDocumentTitles: v.array(v.string()),
    expectedChunkIds: v.optional(v.array(v.id("chunks"))),
    shouldBeAnswered: v.boolean(),
    minConfidence: v.optional(v.number()),
    notes: v.optional(v.string()),
    createdBy: v.string(),
    // ...timestamps. Index by_course.
  }).index("by_course", ["courseId"]),

  evalRuns: defineTable({
    // Captured config snapshot so two runs are comparable:
    // courseId, label, promptVersion, answerModel, topK, similarityThreshold,
    // embeddingModel, createdAt, + aggregate pass-rate/metrics.
  }).index("by_course", ["courseId"]),

  evalResults: defineTable({
    // Per golden per run: runId, goldenId, actualChunkIds, actualConfidence,
    // wasAnswered, recallAtK, mrr, faithfulnessScore, passed, failReason.
  }).index("by_run", ["runId"]).index("by_golden", ["goldenId"]),

  // ════════════════════════════════════════════════════════
  // Phase 4: Per-student weak-spot tracking (FERPA-adjacent; self-scoped)
  // ════════════════════════════════════════════════════════
  studentProfiles: defineTable({
    courseId: v.id("courses"),
    clerkId: v.string(),
    email: v.optional(v.string()),   // denormalized from users
    name: v.optional(v.string()),
    weakSpots: v.array(v.object({
      clusterId: v.id("queryClusters"),
      topicLabel: v.string(),
      count: v.number(),
      unansweredCount: v.number(),
      negativeFeedbackCount: v.number(),
      avgConfidence: v.number(),
      lastSeenAt: v.number(),
    })),
    messageCount: v.number(),
    avgConfidence: v.number(),
    upvotes: v.number(),
    downvotes: v.number(),
    updatedAt: v.number(),
  }).index("by_course_clerk", ["courseId", "clerkId"])
    .index("by_course", ["courseId"]),

  // ════════════════════════════════════════════════════════
  // Phase 5: Student work review submissions (self-scoped)
  // ════════════════════════════════════════════════════════
  studentWork: defineTable({
    courseId: v.id("courses"),
    clerkId: v.string(),
    conversationId: v.id("conversations"),
    workType: v.union(v.literal("draft"), v.literal("lab_report"), v.literal("code")),
    storageId: v.id("_storage"),
    fileName: v.string(),
    fileType: v.string(),
    rubricDocumentId: v.id("documents"),    // a category:"Rubrics" document
    status: v.union(
      v.literal("parsing"), v.literal("ready"), v.literal("reviewing"),
      v.literal("reviewed"), v.literal("error")
    ),
    extractedText: v.optional(v.string()),
    extractedCharCount: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
    reviewMessageId: v.optional(v.id("messages")),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_course_clerk", ["courseId", "clerkId"])
    .index("by_conversation", ["conversationId"]),
});
```

## Key Design Decisions

1. **courseId on every table**: multi-course support without schema migration.
2. **Separate chunks table**: avoids loading large embedding arrays with documents.
3. **sessionId for anonymous tracking** + **conversations.userId** (Clerk subject, populated since Phase 4) for per-student features.
4. **Denormalized courseId** on chunks/feedback/clusters for filtered vector search and analytics.
5. **embeddingModel on chunks**: safe model migration (re-embed, switch, delete old).
6. **semanticCache with TTL**: only grounded (citation-verified) answers are cached.
7. **queryClusters with centroidEmbedding**: real-time cluster assignment; also the topic key for per-student weak spots (Phase 4).
8. **One vector space (Phase 3)**: image documents are described by Claude vision and embedded into the same 1536-dim chunk space; the original image is the document's `storageId`.
9. **Self-scoped sensitive data (Phases 4-5)**: `studentProfiles` and `studentWork` are FERPA-adjacent; student queries filter to the caller's own `clerkId`, staff see aggregate-only views.
10. **Rubrics are just documents** (Phase 5): tagged `category:"Rubrics"`; work review reads the chosen rubric's chunks in full plus corpus retrieval.

## Vector Index Constraints (Convex Limits)

- Dimensions: 2–4,096 (we use 1536)
- Max 4 vector indexes per table; max 256 results per search
- Vector search only in actions, returns only `{_id, _score}`
- Filter fields: the `chunks` index filters by `courseId` ONLY. To scope retrieval
  to a category/document (e.g. rubric-only), retrieve then post-filter by a
  documentId set, or read the document's chunks directly via `by_document`.
- Cosine similarity only.
