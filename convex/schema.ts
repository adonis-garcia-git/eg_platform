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
    uploadedBy: v.string(),
    uploadedAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_course", ["courseId"])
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
    .index("by_course_updated", ["courseId", "updatedAt"]),

  // ── Messages ─────────────────────────────────────────────
  messages: defineTable({
    conversationId: v.id("conversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    sources: v.optional(
      v.array(
        v.object({
          chunkId: v.id("chunks"),
          documentId: v.id("documents"),
          documentTitle: v.string(),
          snippet: v.string(),
          pageNumber: v.optional(v.number()),
          score: v.number(),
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
    courseIds: v.array(v.id("courses")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_role", ["role"]),
});
