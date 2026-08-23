import { mutation, query, internalMutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { getCurrentClerkId } from "./authHelpers";

// Server-to-Convex reads/writes from the Next review route use the shared
// INGEST_SECRET (the route's Convex client is unauthenticated). Mirrors the
// pattern in convex/documents.ts.
function assertIngestSecret(secret: string) {
  const expected = process.env.INGEST_SECRET;
  if (!expected) {
    throw new Error("INGEST_SECRET is not configured on the Convex deployment");
  }
  if (secret !== expected) {
    throw new Error("Invalid ingestSecret");
  }
}

// ── Upload + create (student-callable) ────────────────────────────

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    // Any signed-in student may upload their own work (not admin-gated).
    await getCurrentClerkId(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    courseId: v.id("courses"),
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
  },
  handler: async (ctx, args) => {
    const clerkId = await getCurrentClerkId(ctx);
    const now = Date.now();
    const workId = await ctx.db.insert("studentWork", {
      courseId: args.courseId,
      clerkId,
      conversationId: args.conversationId,
      workType: args.workType,
      storageId: args.storageId,
      fileName: args.fileName,
      fileType: args.fileType,
      rubricDocumentId: args.rubricDocumentId,
      status: "parsing",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.ingest.parseStudentWork, {
      workId,
    });

    return workId;
  },
});

// ── Student-facing status (strictly self-scoped) ─────────────────

export const get = query({
  args: { workId: v.id("studentWork") },
  handler: async (ctx, args) => {
    const clerkId = await getCurrentClerkId(ctx);
    const work = await ctx.db.get(args.workId);
    if (!work || work.clerkId !== clerkId) return null;
    return {
      _id: work._id,
      status: work.status,
      fileName: work.fileName,
      workType: work.workType,
      errorMessage: work.errorMessage,
      reviewMessageId: work.reviewMessageId,
    };
  },
});

// ── Secret-guarded reads/writes for the Next review route ────────

export const getForReview = query({
  args: { workId: v.id("studentWork"), secret: v.string() },
  handler: async (ctx, args) => {
    assertIngestSecret(args.secret);
    const work = await ctx.db.get(args.workId);
    if (!work) return null;
    return {
      _id: work._id,
      courseId: work.courseId,
      conversationId: work.conversationId,
      clerkId: work.clerkId,
      workType: work.workType,
      rubricDocumentId: work.rubricDocumentId,
      status: work.status,
      fileName: work.fileName,
      extractedText: work.extractedText ?? "",
    };
  },
});

export const getRubricChunks = query({
  args: { rubricDocumentId: v.id("documents"), secret: v.string() },
  handler: async (ctx, args) => {
    assertIngestSecret(args.secret);
    const doc = await ctx.db.get(args.rubricDocumentId);
    const documentTitle = doc?.title ?? "Rubric";
    const chunks = await ctx.db
      .query("chunks")
      .withIndex("by_document", (q) =>
        q.eq("documentId", args.rubricDocumentId)
      )
      .collect();
    // Stable order by chunk index so criteria read top-to-bottom.
    chunks.sort((a, b) => a.metadata.chunkIndex - b.metadata.chunkIndex);
    return chunks.map((c) => ({
      _id: c._id,
      documentId: c.documentId,
      documentTitle,
      content: c.content,
      metadata: c.metadata,
    }));
  },
});

// ── Internal helpers for the parse action (convex/ingest.ts) ─────

export const getInternal = internalQuery({
  args: { workId: v.id("studentWork") },
  handler: async (ctx, args) => await ctx.db.get(args.workId),
});

export const setParsed = internalMutation({
  args: {
    workId: v.id("studentWork"),
    extractedText: v.string(),
    extractedCharCount: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.workId, {
      extractedText: args.extractedText,
      extractedCharCount: args.extractedCharCount,
      status: "ready",
      updatedAt: Date.now(),
    });
  },
});

export const setParseError = internalMutation({
  args: { workId: v.id("studentWork"), errorMessage: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.workId, {
      status: "error",
      errorMessage: args.errorMessage,
      updatedAt: Date.now(),
    });
  },
});

export const setReviewStatus = mutation({
  args: {
    workId: v.id("studentWork"),
    secret: v.string(),
    status: v.union(
      v.literal("reviewing"),
      v.literal("reviewed"),
      v.literal("error")
    ),
    reviewMessageId: v.optional(v.id("messages")),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    assertIngestSecret(args.secret);
    await ctx.db.patch(args.workId, {
      status: args.status,
      ...(args.reviewMessageId
        ? { reviewMessageId: args.reviewMessageId }
        : {}),
      ...(args.errorMessage ? { errorMessage: args.errorMessage } : {}),
      updatedAt: Date.now(),
    });
  },
});
