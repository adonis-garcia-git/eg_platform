import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // ── Courses ──────────────────────────────────────────────
  courses: defineTable({
    name: v.string(),
    code: v.string(),
    semester: v.string(),
    isActive: v.boolean(),
    settings: v.object({
      maxQueriesPerDay: v.number(),
      systemPrompt: v.string(),
      topK: v.number(),
      similarityThreshold: v.number(),
      embeddingModel: v.string(),
      embeddingDimensions: v.number(),
      answerModel: v.optional(v.string()),
      utilityModel: v.optional(v.string()),
      // Extended settings (Settings page §4–§6)
      mqExpansions: v.optional(v.number()),
      llmRerank: v.optional(v.boolean()),
      semanticCache: v.optional(v.boolean()),
      // Citation verifier (Phase 2): default-on unless explicitly false.
      verifyCitations: v.optional(v.boolean()),
      // Multimodal ingestion (Phase 3): vision model for image-to-text.
      visionModel: v.optional(v.string()),
      // Per-student weak-spot tracking (Phase 4): default-on unless false.
      trackStudentProfiles: v.optional(v.boolean()),
      temperature: v.optional(v.number()),
      maxOutputTokens: v.optional(v.number()),
      streaming: v.optional(v.boolean()),
      perStudentPerMinute: v.optional(v.number()),
      profanityFilter: v.optional(v.boolean()),
      hardCourseCap: v.optional(v.boolean()),
      fallbackBehavior: v.optional(
        v.union(
          v.literal("eggbert"),
          v.literal("strict"),
          v.literal("general")
        )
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
      v.union(
        v.literal("idle"),
        v.literal("running"),
        v.literal("complete"),
        v.literal("error")
      )
    ),
    reembedProgress: v.optional(v.number()),
  })
    .index("by_code", ["code"])
    .index("by_active", ["isActive"]),

  // ── Documents ────────────────────────────────────────────
  documents: defineTable({
    courseId: v.id("courses"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    status: v.union(
      v.literal("uploading"),
      v.literal("processing"),
      v.literal("ready"),
      v.literal("error")
    ),
    chunkCount: v.number(),
    version: v.number(),
    category: v.optional(v.string()),
    errorMessage: v.optional(v.string()),
    extractedTextPreview: v.optional(v.string()),
    extractedCharCount: v.optional(v.number()),
    fileSizeBytes: v.optional(v.number()),
    driveFileId: v.optional(v.string()),
    driveWebViewLink: v.optional(v.string()),
    driveModifiedTime: v.optional(v.string()),
    // Content fingerprint from Drive (md5Checksum for binary files; Google
    // Docs have none, so modifiedTime/version is the fallback signal).
    driveChecksum: v.optional(v.string()),
    driveVersion: v.optional(v.string()),
    // Provenance: "drive" rows are owned by continuous Drive sync and are
    // read-only in the admin UI. Absent on legacy rows — treat driveFileId
    // presence (with sync enabled) as drive-managed.
    source: v.optional(v.union(v.literal("manual"), v.literal("drive"))),
    lastSyncedAt: v.optional(v.number()),
    mimeType: v.optional(v.string()),
    pageCount: v.optional(v.number()),
    localFileHash: v.optional(v.string()),
    originalFileName: v.optional(v.string()),
    originalMimeType: v.optional(v.string()),
    uploadedBy: v.string(),
    uploadedAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_course", ["courseId"])
    .index("by_course_status", ["courseId", "status"])
    .index("by_course_category", ["courseId", "category"])
    .index("by_drive_file", ["driveFileId"])
    .index("by_local_hash", ["localFileHash"]),

  // ── Corrections (admin-authored answer overrides) ────────
  corrections: defineTable({
    courseId: v.id("courses"),
    queryClusterId: v.id("queryClusters"),
    correctedAnswer: v.string(),
    sources: v.array(v.string()),
    status: v.union(v.literal("saved"), v.literal("dismissed")),
    createdAt: v.number(),
    updatedAt: v.number(),
    updatedBy: v.string(),
  })
    .index("by_cluster", ["queryClusterId"])
    .index("by_course_status", ["courseId", "status"]),

  // ── Document Categories (custom types) ───────────────────
  documentCategories: defineTable({
    courseId: v.id("courses"),
    name: v.string(),
    accent: v.string(),
    createdAt: v.number(),
  })
    .index("by_course", ["courseId"])
    .index("by_course_name", ["courseId", "name"]),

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
      // Multimodal ingestion (Phase 3). Absent on existing text chunks.
      mediaType: v.optional(
        v.union(v.literal("text"), v.literal("diagram"), v.literal("image"))
      ),
      imageStorageId: v.optional(v.id("_storage")),
    }),
    embedding: v.array(v.float64()),
    embeddingModel: v.string(),
    // Staged replacement chunks during a Drive re-ingest. Retrieval filters
    // these out post-search; the atomic swap mutation clears the flag in the
    // same transaction that deletes the old chunks, so a half-indexed doc is
    // never visible.
    pending: v.optional(v.boolean()),
  })
    .index("by_document", ["documentId"])
    .index("by_course", ["courseId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 1536,
      filterFields: ["courseId"],
    }),

  // ── Conversations ────────────────────────────────────────
  conversations: defineTable({
    courseId: v.id("courses"),
    sessionId: v.string(),
    userId: v.optional(v.string()),
    title: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_course", ["courseId"])
    .index("by_course_updated", ["courseId", "updatedAt"])
    .index("by_user", ["userId"]),

  // ── Messages ─────────────────────────────────────────────
  messages: defineTable({
    conversationId: v.id("conversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    sources: v.optional(
      v.array(
        v.object({
          // chunkId/documentId/score are optional — cached responses persist
          // sources from the semantic cache, which only stores documentTitle
          // and snippet. Live retrieval still populates all fields.
          chunkId: v.optional(v.id("chunks")),
          documentId: v.optional(v.id("documents")),
          documentTitle: v.string(),
          snippet: v.string(),
          pageNumber: v.optional(v.number()),
          score: v.optional(v.number()),
          // Citation verifier (Phase 2). `index` is the 1-based chunk number
          // the model cites as [n]; `verified` reflects the faithfulness check.
          index: v.optional(v.number()),
          verified: v.optional(v.boolean()),
          verificationVerdict: v.optional(
            v.union(
              v.literal("supported"),
              v.literal("partial"),
              v.literal("unsupported")
            )
          ),
        })
      )
    ),
    metadata: v.optional(
      v.object({
        model: v.string(),
        promptVersion: v.string(),
        inputTokens: v.number(),
        outputTokens: v.number(),
        latencyMs: v.number(),
        // Streaming answers: ms from retrieval-clock start to the first
        // text token reaching the stream. latencyMs stays the total
        // (retrieval → generation → verification), equivalent to the
        // pre-streaming metric.
        ttftMs: v.optional(v.number()),
        wasAnswered: v.boolean(),
        confidenceScore: v.number(),
        cachedResponse: v.optional(v.boolean()),
        // Follow-up suggestions parsed from the answer, persisted so a
        // reload (or the post-stream rebuild) can still show the chips.
        followUps: v.optional(v.array(v.string())),
        // Citation verifier (Phase 2).
        citationVerified: v.optional(v.boolean()),
        unsupportedCitations: v.optional(v.number()),
        // Weak-spot tracking (Phase 4): the topic cluster this exchange was
        // assigned to, patched in after clustering resolves. Lets a downvote
        // attribute to the exact weak-spot topic.
        clusterId: v.optional(v.id("queryClusters")),
        // Work review (Phase 5): present when this assistant message is a
        // rubric-aligned critique of an uploaded submission.
        workReviewContext: v.optional(
          v.object({
            workId: v.id("studentWork"),
            workType: v.string(),
            rubricDocumentId: v.id("documents"),
          })
        ),
      })
    ),
    flagged: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_conversation", ["conversationId"])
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
  })
    .index("by_message", ["messageId"])
    .index("by_course", ["courseId"])
    .index("by_course_vote", ["courseId", "vote"]),

  // ── Student Profiles (Phase 4: per-student weak spots) ───
  // Sensitive (FERPA-adjacent). Each row is one student's own progress in
  // one course. A "weak spot" is a topic cluster the student hits repeatedly
  // with low answer-rate / low confidence / downvotes. Student-facing queries
  // are strictly self-scoped; staff see aggregate-only views (no names).
  studentProfiles: defineTable({
    courseId: v.id("courses"),
    clerkId: v.string(),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    weakSpots: v.array(
      v.object({
        clusterId: v.id("queryClusters"),
        topicLabel: v.string(),
        count: v.number(),
        unansweredCount: v.number(),
        negativeFeedbackCount: v.number(),
        avgConfidence: v.number(),
        lastSeenAt: v.number(),
      })
    ),
    messageCount: v.number(),
    avgConfidence: v.number(),
    upvotes: v.number(),
    downvotes: v.number(),
    updatedAt: v.number(),
  })
    .index("by_course_clerk", ["courseId", "clerkId"])
    .index("by_course", ["courseId"]),

  // ── Student Work (Phase 5: work review submissions) ──────
  // A file a student uploads for rubric-aligned critique. Self-scoped to the
  // uploading student (FERPA-adjacent). The file lives in Convex storage; the
  // parse action fills extractedText, then the review route grounds a critique.
  studentWork: defineTable({
    courseId: v.id("courses"),
    clerkId: v.string(),
    conversationId: v.id("conversations"),
    workType: v.union(
      v.literal("draft"),
      v.literal("lab_report"),
      v.literal("code")
    ),
    storageId: v.id("_storage"),
    fileName: v.string(),
    fileType: v.string(),
    rubricDocumentId: v.id("documents"),
    status: v.union(
      v.literal("parsing"),
      v.literal("ready"),
      v.literal("reviewing"),
      v.literal("reviewed"),
      v.literal("error")
    ),
    extractedText: v.optional(v.string()),
    extractedCharCount: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
    reviewMessageId: v.optional(v.id("messages")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_course_clerk", ["courseId", "clerkId"])
    .index("by_conversation", ["conversationId"]),

  // ── Query Clusters (for analytics) ───────────────────────
  queryClusters: defineTable({
    courseId: v.id("courses"),
    label: v.string(),
    canonicalQuestion: v.string(),
    count: v.number(),
    answeredCount: v.number(),
    unansweredCount: v.number(),
    avgConfidence: v.number(),
    centroidEmbedding: v.array(v.float64()),
    lastUpdated: v.number(),
    last24hCount: v.optional(v.number()),
    isLabeled: v.optional(v.boolean()),
  })
    .index("by_course", ["courseId"])
    .index("by_course_count", ["courseId", "count"])
    .index("by_course_unanswered", ["courseId", "unansweredCount"])
    .vectorIndex("by_centroid", {
      vectorField: "centroidEmbedding",
      dimensions: 1536,
      filterFields: ["courseId"],
    }),

  // ── Semantic Cache ───────────────────────────────────────
  semanticCache: defineTable({
    courseId: v.id("courses"),
    queryEmbedding: v.array(v.float64()),
    queryText: v.string(),
    responseText: v.string(),
    sources: v.array(
      v.object({
        documentTitle: v.string(),
        snippet: v.string(),
      })
    ),
    hitCount: v.number(),
    createdAt: v.number(),
    expiresAt: v.number(),
    // Prompt version the answer was generated under. checkCache treats a
    // mismatch as a miss, so a style/prompt bump retires stale entries
    // organically (regenerate + replace) instead of wiping the cache.
    // Optional because pre-bump entries lack it (they read as stale).
    promptVersion: v.optional(v.string()),
  })
    .index("by_course", ["courseId"])
    .index("by_expires", ["expiresAt"])
    .vectorIndex("by_query", {
      vectorField: "queryEmbedding",
      dimensions: 1536,
      filterFields: ["courseId"],
    }),

  // ── Drive Sync State (continuous folder sync, one row per course) ──
  driveSyncState: defineTable({
    courseId: v.id("courses"),
    folderId: v.string(),
    enabled: v.boolean(),
    // Drive Changes API delta token. Absent → next run does a full listing
    // of the folder and seeds the token.
    pageToken: v.optional(v.string()),
    status: v.union(
      v.literal("idle"),
      v.literal("running"),
      v.literal("paused_for_review")
    ),
    // Lock timestamp for the "running" status; a run older than the
    // staleness window is treated as crashed and can be taken over.
    runStartedAt: v.optional(v.number()),
    lastSyncAt: v.optional(v.number()),
    // Periodic full-listing reconcile (24h safety net against missed deltas).
    lastFullReconcileAt: v.optional(v.number()),
    lastResult: v.optional(
      v.union(v.literal("success"), v.literal("error"))
    ),
    lastError: v.optional(v.string()),
    lastStats: v.optional(
      v.object({
        added: v.number(),
        updated: v.number(),
        removed: v.number(),
        renamed: v.number(),
        errors: v.array(v.string()),
      })
    ),
    // Removals held back by the mass-deletion safety rail, awaiting admin
    // confirm/dismiss.
    pendingRemovals: v.optional(
      v.array(
        v.object({
          documentId: v.id("documents"),
          title: v.string(),
          driveFileId: v.string(),
        })
      )
    ),
    updatedAt: v.number(),
  }).index("by_course", ["courseId"]),

  // ── Query Rate Limits ──────────────────────────────────────
  queryLimits: defineTable({
    sessionId: v.string(),
    date: v.string(),
    count: v.number(),
    recentTimestamps: v.optional(v.array(v.number())),
  }).index("by_session_date", ["sessionId", "date"]),

  // ── Golden Questions (eval harness ground truth) ─────────
  goldenQuestions: defineTable({
    courseId: v.id("courses"),
    question: v.string(),
    // Expected retrieval targets. Titles are the primary signal (stable
    // across re-embeds); chunk ids are optional and more precise.
    expectedDocumentTitles: v.array(v.string()),
    expectedChunkIds: v.optional(v.array(v.id("chunks"))),
    // Expected answer behavior.
    shouldBeAnswered: v.boolean(),
    minConfidence: v.optional(v.number()),
    notes: v.optional(v.string()),
    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_course", ["courseId"]),

  // ── Eval Runs (one config snapshot per run) ──────────────
  evalRuns: defineTable({
    courseId: v.id("courses"),
    label: v.string(),
    // Config snapshot so two runs are comparable.
    promptVersion: v.string(),
    answerModel: v.string(),
    utilityModel: v.string(),
    topK: v.number(),
    similarityThreshold: v.number(),
    embeddingModel: v.string(),
    // Rolled-up results (filled in when the run completes).
    status: v.union(
      v.literal("running"),
      v.literal("complete"),
      v.literal("error")
    ),
    questionCount: v.number(),
    passCount: v.number(),
    avgRecall: v.optional(v.number()),
    avgMrr: v.optional(v.number()),
    avgFaithfulness: v.optional(v.number()),
    avgLatencyMs: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
    triggeredBy: v.string(),
    createdAt: v.number(),
  })
    .index("by_course", ["courseId"])
    .index("by_course_created", ["courseId", "createdAt"]),

  // ── Eval Results (per question per run) ──────────────────
  evalResults: defineTable({
    runId: v.id("evalRuns"),
    goldenQuestionId: v.id("goldenQuestions"),
    courseId: v.id("courses"),
    question: v.string(),
    // Actual retrieval.
    actualChunkIds: v.array(v.id("chunks")),
    actualDocumentTitles: v.array(v.string()),
    actualConfidence: v.number(),
    wasAnswered: v.boolean(),
    // Metrics.
    recallAtK: v.number(),
    mrr: v.number(),
    faithfulnessScore: v.number(),
    passed: v.boolean(),
    failReason: v.optional(v.string()),
    answerPreview: v.optional(v.string()),
    latencyMs: v.number(),
    createdAt: v.number(),
  })
    .index("by_run", ["runId"])
    .index("by_golden", ["goldenQuestionId"]),

  // ── Users (synced from Clerk) ────────────────────────────
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.union(
      v.literal("student"),
      v.literal("admin"),
      v.literal("superadmin")
    ),
    banned: v.optional(v.boolean()),
    courseIds: v.array(v.id("courses")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_role", ["role"]),
});
