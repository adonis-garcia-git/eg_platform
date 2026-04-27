import {
  query,
  mutation,
  internalQuery,
  internalMutation,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { requireAdmin } from "./authHelpers";

// ── Public Queries ────────────────────────────────────────────

export const list = query({
  args: {
    courseId: v.id("courses"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("documents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

export const get = query({
  args: {
    id: v.id("documents"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const listByStatus = query({
  args: {
    courseId: v.id("courses"),
    status: v.union(
      v.literal("uploading"),
      v.literal("processing"),
      v.literal("ready"),
      v.literal("error")
    ),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("documents")
      .withIndex("by_course_status", (q) =>
        q.eq("courseId", args.courseId).eq("status", args.status)
      )
      .collect();
  },
});

// ── Public Mutations ──────────────────────────────────────────

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    courseId: v.id("courses"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    category: v.optional(v.string()),
    uploadedBy: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const now = Date.now();
    const documentId = await ctx.db.insert("documents", {
      courseId: args.courseId,
      title: args.title,
      fileName: args.fileName,
      fileType: args.fileType,
      storageId: args.storageId,
      status: "uploading",
      chunkCount: 0,
      version: 1,
      category: args.category,
      uploadedBy: args.uploadedBy,
      uploadedAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
      documentId,
    });

    return documentId;
  },
});

export const remove = mutation({
  args: {
    documentId: v.id("documents"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const doc = await ctx.db.get(args.documentId);
    if (!doc) {
      throw new Error("Document not found");
    }

    // Delete all chunks for this document
    const chunks = await ctx.db
      .query("chunks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const chunk of chunks) {
      await ctx.db.delete(chunk._id);
    }

    // Delete the stored file
    await ctx.storage.delete(doc.storageId);

    // Delete the document record
    await ctx.db.delete(args.documentId);

    // Invalidate semantic cache for this course
    await ctx.scheduler.runAfter(
      0,
      internal.cache.invalidateByCourse,
      { courseId: doc.courseId }
    );
  },
});

export const retryProcessing = mutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const doc = await ctx.db.get(args.documentId);
    if (!doc) throw new Error("Document not found");

    // Wipe any partial chunks from a previous failed run
    const existing = await ctx.db
      .query("chunks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const chunk of existing) {
      await ctx.db.delete(chunk._id);
    }

    await ctx.db.patch(args.documentId, {
      status: "processing",
      chunkCount: 0,
      errorMessage: undefined,
      updatedAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
      documentId: args.documentId,
    });
  },
});

// ── Internal Queries (for use by actions) ─────────────────────

export const getInternal = internalQuery({
  args: {
    id: v.id("documents"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const listReady = internalQuery({
  args: {},
  handler: async (ctx) => {
    // Collect all documents and filter for "ready" status
    const allDocs = await ctx.db.query("documents").collect();
    return allDocs.filter((doc) => doc.status === "ready");
  },
});

export const listReadyByCourse = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("documents")
      .withIndex("by_course_status", (q) =>
        q.eq("courseId", args.courseId).eq("status", "ready")
      )
      .collect();
  },
});

export const listByCourse = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("documents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

// ── Internal Mutations (for use by actions) ───────────────────

export const setExtractionPreview = internalMutation({
  args: {
    id: v.id("documents"),
    preview: v.string(),
    charCount: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      extractedTextPreview: args.preview,
      extractedCharCount: args.charCount,
      updatedAt: Date.now(),
    });
  },
});

export const updateStatus = internalMutation({
  args: {
    id: v.id("documents"),
    status: v.union(
      v.literal("uploading"),
      v.literal("processing"),
      v.literal("ready"),
      v.literal("error")
    ),
    chunkCount: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = {
      status: args.status,
      updatedAt: Date.now(),
    };
    if (args.chunkCount !== undefined) {
      updates.chunkCount = args.chunkCount;
    }
    if (args.errorMessage !== undefined) {
      updates.errorMessage = args.errorMessage;
    }
    await ctx.db.patch(args.id, updates);
  },
});
