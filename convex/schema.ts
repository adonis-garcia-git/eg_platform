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
    }),
    embedding: v.array(v.float64()),
    embeddingModel: v.string(),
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
        wasAnswered: v.boolean(),
        confidenceScore: v.number(),
        cachedResponse: v.optional(v.boolean()),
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
  })
    .index("by_course", ["courseId"])
    .index("by_expires", ["expiresAt"])
    .vectorIndex("by_query", {
      vectorField: "queryEmbedding",
      dimensions: 1536,
      filterFields: ["courseId"],
    }),

  // ── Query Rate Limits ──────────────────────────────────────
  queryLimits: defineTable({
    sessionId: v.string(),
    date: v.string(),
    count: v.number(),
    recentTimestamps: v.optional(v.array(v.number())),
  }).index("by_session_date", ["sessionId", "date"]),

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
