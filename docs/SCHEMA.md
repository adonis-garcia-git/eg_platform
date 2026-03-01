# Database Schema — Convex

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
      maxQueriesPerDay: v.number(),       // Rate limit per anonymous session
      systemPrompt: v.string(),           // Customizable per course
      topK: v.number(),                   // Vector search top-K (default: 8)
      similarityThreshold: v.number(),    // Min cosine similarity (default: 0.7)
      embeddingModel: v.string(),         // "qwen3-embedding-8b"
      embeddingDimensions: v.number(),    // 1536
    }),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_code", ["code"])
    .index("by_active", ["isActive"]),

  // ── Documents ────────────────────────────────────────────
  documents: defineTable({
    courseId: v.id("courses"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),       // "pdf", "docx", "txt", "pptx"
    storageId: v.id("_storage"),
    status: v.union(
      v.literal("uploading"),
      v.literal("processing"),
      v.literal("ready"),
      v.literal("error")
    ),
    chunkCount: v.number(),
    version: v.number(),        // Increment on re-upload
    category: v.optional(v.string()), // "syllabus", "lab", "homework", "policy"
    errorMessage: v.optional(v.string()),
    uploadedBy: v.string(),     // Clerk userId
    uploadedAt: v.number(),
    updatedAt: v.number(),
  }).index("by_course", ["courseId"])
    .index("by_course_status", ["courseId", "status"])
    .index("by_course_category", ["courseId", "category"]),

  // ── Chunks (with vector embeddings) ──────────────────────
  chunks: defineTable({
    documentId: v.id("documents"),
    courseId: v.id("courses"),   // Denormalized for filtered vector search
    content: v.string(),
    contextSummary: v.optional(v.string()), // Contextual RAG: 1-2 sentence context
    metadata: v.object({
      pageNumber: v.optional(v.number()),
      sectionHeading: v.optional(v.string()),
      chunkIndex: v.number(),   // Position within document
    }),
    embedding: v.array(v.float64()),
    embeddingModel: v.string(), // Track for migration
  }).index("by_document", ["documentId"])
    .index("by_course", ["courseId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 1536,
      filterFields: ["courseId"],
    }),

  // ── Conversations ────────────────────────────────────────
  conversations: defineTable({
    courseId: v.id("courses"),
    sessionId: v.string(),      // Anonymous browser session ID
    userId: v.optional(v.string()), // Clerk userId (optional, students may be anonymous)
    title: v.optional(v.string()),  // Auto-generated from first message
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_session", ["sessionId"])
    .index("by_course", ["courseId"])
    .index("by_course_updated", ["courseId", "updatedAt"]),

  // ── Messages ─────────────────────────────────────────────
  messages: defineTable({
    conversationId: v.id("conversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
    sources: v.optional(v.array(v.object({
      chunkId: v.id("chunks"),
      documentId: v.id("documents"),
      documentTitle: v.string(),
      snippet: v.string(),      // The actual chunk text used
      pageNumber: v.optional(v.number()),
      score: v.number(),        // Cosine similarity score
    }))),
    metadata: v.optional(v.object({
      model: v.string(),
      promptVersion: v.string(),
      inputTokens: v.number(),
      outputTokens: v.number(),
      latencyMs: v.number(),
      wasAnswered: v.boolean(),       // Did the LLM use the fallback?
      confidenceScore: v.number(),    // Avg cosine similarity of top chunks
      cachedResponse: v.optional(v.boolean()),
    })),
    createdAt: v.number(),
  }).index("by_conversation", ["conversationId"])
    .index("by_conversation_created", ["conversationId", "createdAt"]),

  // ── Feedback ─────────────────────────────────────────────
  feedback: defineTable({
    messageId: v.id("messages"),
    conversationId: v.id("conversations"),
    courseId: v.id("courses"),   // Denormalized for analytics
    vote: v.union(v.literal("up"), v.literal("down")),
    comment: v.optional(v.string()),
    sessionId: v.string(),
    createdAt: v.number(),
  }).index("by_message", ["messageId"])
    .index("by_course", ["courseId"])
    .index("by_course_vote", ["courseId", "vote"]),

  // ── Query Clusters (for analytics) ───────────────────────
  queryClusters: defineTable({
    courseId: v.id("courses"),
    label: v.string(),          // LLM-generated label: "Lab Report Format"
    canonicalQuestion: v.string(), // Most representative question
    count: v.number(),          // Total queries in cluster
    answeredCount: v.number(),
    unansweredCount: v.number(),
    avgConfidence: v.number(),
    centroidEmbedding: v.array(v.float64()),
    lastUpdated: v.number(),
  }).index("by_course", ["courseId"])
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
    sources: v.array(v.object({
      documentTitle: v.string(),
      snippet: v.string(),
    })),
    hitCount: v.number(),
    createdAt: v.number(),
    expiresAt: v.number(),      // TTL: invalidate when docs updated
  }).index("by_course", ["courseId"])
    .index("by_expires", ["expiresAt"])
    .vectorIndex("by_query", {
      vectorField: "queryEmbedding",
      dimensions: 1536,
      filterFields: ["courseId"],
    }),

  // ── Users (synced from Clerk) ────────────────────────────
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.union(v.literal("student"), v.literal("admin"), v.literal("superadmin")),
    courseIds: v.array(v.id("courses")), // Courses they have access to
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_clerk_id", ["clerkId"])
    .index("by_role", ["role"]),
});
```

## Key Design Decisions

1. **courseId on every table**: Enables multi-course support without schema migration
2. **Separate chunks table**: Avoids loading large embedding arrays when reading documents
3. **sessionId for anonymous tracking**: Students don't need accounts; browser fingerprint tracks sessions
4. **Denormalized courseId on chunks/feedback**: Required for Convex filtered vector search and efficient analytics queries
5. **embeddingModel on chunks**: Enables safe model migration (re-embed, switch, delete old)
6. **semanticCache with TTL**: Auto-invalidate when documents change; reduces API costs 20-30%
7. **queryClusters with centroidEmbedding**: Vector search assigns new queries to existing clusters in real-time

## Vector Index Constraints (Convex Limits)

- Dimensions: 2–4,096 (we use 1536)
- Max 4 vector indexes per table
- Max 256 results per vector search
- Vector search only in actions, returns only `{_id, _score}`
- Max 16 filter fields per vector index
- Cosine similarity only (no dot product or euclidean)
