import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { cleanDocumentTitle } from "../lib/display-hygiene";

/**
 * Internal document operations for continuous Drive sync. All writes here
 * are driven by convex/driveSync.ts (the cron/"Sync now" action) or by the
 * paused-for-review confirm flow in driveSyncState.ts.
 */

// ── Queries ───────────────────────────────────────────────────

/** Drive-managed docs of a course, trimmed to what the planner needs. */
export const listDriveDocs = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    return docs
      .filter((d) => d.driveFileId !== undefined)
      .map((d) => ({
        documentId: d._id,
        driveFileId: d.driveFileId!,
        title: d.title,
        fileName: d.fileName,
        driveModifiedTime: d.driveModifiedTime,
        driveChecksum: d.driveChecksum,
        driveVersion: d.driveVersion,
        category: d.category,
        source: d.source,
        lastSyncedAt: d.lastSyncedAt,
      }));
  },
});

export const countCourseDocs = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    return docs.length;
  },
});

// ── Adds ──────────────────────────────────────────────────────

/**
 * Register a newly-synced Drive file and kick off the standard ingest
 * pipeline. If a document for this Drive file already exists (racing
 * cycles), the fresh blob is discarded and nothing changes — the next
 * cycle reconciles.
 */
export const insertSynced = internalMutation({
  args: {
    courseId: v.id("courses"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    fileSizeBytes: v.optional(v.number()),
    mimeType: v.string(),
    driveFileId: v.string(),
    driveWebViewLink: v.string(),
    driveModifiedTime: v.string(),
    driveChecksum: v.optional(v.string()),
    driveVersion: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("documents")
      .withIndex("by_drive_file", (q) => q.eq("driveFileId", args.driveFileId))
      .first();
    if (existing) {
      try {
        await ctx.storage.delete(args.storageId);
      } catch {
        // ignore
      }
      return { documentId: existing._id, skipped: true };
    }

    const now = Date.now();
    const documentId = await ctx.db.insert("documents", {
      courseId: args.courseId,
      title: cleanDocumentTitle(args.title),
      fileName: args.fileName,
      fileType: args.fileType,
      storageId: args.storageId,
      status: "uploading",
      chunkCount: 0,
      version: 1,
      fileSizeBytes: args.fileSizeBytes,
      mimeType: args.mimeType,
      driveFileId: args.driveFileId,
      driveWebViewLink: args.driveWebViewLink,
      driveModifiedTime: args.driveModifiedTime,
      driveChecksum: args.driveChecksum,
      driveVersion: args.driveVersion,
      source: "drive",
      lastSyncedAt: now,
      uploadedBy: "drive-sync",
      uploadedAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
      documentId,
    });
    return { documentId, skipped: false };
  },
});

// ── Updates (atomic chunk swap) ───────────────────────────────

/**
 * Atomically activate a re-ingested document: the staged (pending) chunks
 * go live and the old chunks retire in the same transaction, so retrieval
 * never sees a half-indexed document. Also swaps the storage blob and
 * refreshes the Drive fingerprint.
 */
export const activateSwap = internalMutation({
  args: {
    documentId: v.id("documents"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    newStorageId: v.id("_storage"),
    fileSizeBytes: v.optional(v.number()),
    mimeType: v.string(),
    driveWebViewLink: v.string(),
    driveModifiedTime: v.string(),
    driveChecksum: v.optional(v.string()),
    driveVersion: v.optional(v.string()),
    chunkCount: v.number(),
    extractedTextPreview: v.optional(v.string()),
    extractedCharCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.documentId);
    if (!doc) {
      throw new Error("Document disappeared during re-ingest");
    }

    const chunks = await ctx.db
      .query("chunks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const chunk of chunks) {
      if (chunk.pending) {
        await ctx.db.patch(chunk._id, { pending: undefined });
      } else {
        await ctx.db.delete(chunk._id);
      }
    }

    if (doc.storageId !== args.newStorageId) {
      try {
        await ctx.storage.delete(doc.storageId);
      } catch {
        // old blob may already be gone
      }
    }

    await ctx.db.patch(args.documentId, {
      title: cleanDocumentTitle(args.title),
      fileName: args.fileName,
      fileType: args.fileType,
      storageId: args.newStorageId,
      status: "ready",
      chunkCount: args.chunkCount,
      version: doc.version + 1,
      fileSizeBytes: args.fileSizeBytes,
      mimeType: args.mimeType,
      driveWebViewLink: args.driveWebViewLink,
      driveModifiedTime: args.driveModifiedTime,
      driveChecksum: args.driveChecksum,
      driveVersion: args.driveVersion,
      source: "drive",
      lastSyncedAt: Date.now(),
      errorMessage: undefined,
      extractedTextPreview: args.extractedTextPreview,
      extractedCharCount: args.extractedCharCount,
      updatedAt: Date.now(),
    });
  },
});

/** Roll back a failed re-ingest: drop staged chunks + the new blob. The
 * live document and its active chunks are untouched. */
export const abortSwap = internalMutation({
  args: {
    documentId: v.id("documents"),
    newStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const chunks = await ctx.db
      .query("chunks")
      .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
      .collect();
    for (const chunk of chunks) {
      if (chunk.pending) {
        await ctx.db.delete(chunk._id);
      }
    }
    if (args.newStorageId) {
      try {
        await ctx.storage.delete(args.newStorageId);
      } catch {
        // ignore
      }
    }
  },
});

// ── Renames & adoption ────────────────────────────────────────

export const applyRename = internalMutation({
  args: {
    documentId: v.id("documents"),
    title: v.string(),
    driveWebViewLink: v.string(),
    driveModifiedTime: v.string(),
    driveVersion: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const title = cleanDocumentTitle(args.title);
    if (!title) return;
    await ctx.db.patch(args.documentId, {
      title,
      driveWebViewLink: args.driveWebViewLink,
      driveModifiedTime: args.driveModifiedTime,
      driveVersion: args.driveVersion,
      source: "drive",
      lastSyncedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

/** Stamp sync provenance on a matched, unchanged doc (legacy one-shot
 * ingests lack source/fingerprint fields). */
export const adopt = internalMutation({
  args: {
    documentId: v.id("documents"),
    driveWebViewLink: v.string(),
    driveModifiedTime: v.string(),
    driveChecksum: v.optional(v.string()),
    driveVersion: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.documentId, {
      driveWebViewLink: args.driveWebViewLink,
      driveModifiedTime: args.driveModifiedTime,
      driveChecksum: args.driveChecksum,
      driveVersion: args.driveVersion,
      source: "drive",
      lastSyncedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

// ── Removals ──────────────────────────────────────────────────

/** Delete one synced document with its chunks and blob. Chunks are paged
 * (embedding rows are ~12KB each) but one document per transaction keeps
 * this well under Convex limits. */
export const removeSyncedDoc = internalMutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.documentId);
    if (!doc) return;
    for (;;) {
      const batch = await ctx.db
        .query("chunks")
        .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
        .take(100);
      if (batch.length === 0) break;
      for (const chunk of batch) {
        await ctx.db.delete(chunk._id);
      }
    }
    try {
      await ctx.storage.delete(doc.storageId);
    } catch {
      // blob may already be gone
    }
    await ctx.db.delete(args.documentId);
  },
});

/**
 * Apply admin-confirmed held removals a few documents at a time,
 * rescheduling until done, then invalidate the course's semantic cache
 * (which also schedules the prewarm refresh).
 */
export const applyHeldRemovals = internalMutation({
  args: {
    courseId: v.id("courses"),
    documentIds: v.array(v.id("documents")),
  },
  handler: async (ctx, args) => {
    const BATCH = 3;
    const batch = args.documentIds.slice(0, BATCH);
    const rest = args.documentIds.slice(BATCH);

    for (const documentId of batch) {
      const doc = await ctx.db.get(documentId);
      if (!doc) continue;
      const chunks = await ctx.db
        .query("chunks")
        .withIndex("by_document", (q) => q.eq("documentId", documentId))
        .collect();
      for (const chunk of chunks) {
        await ctx.db.delete(chunk._id);
      }
      try {
        await ctx.storage.delete(doc.storageId);
      } catch {
        // ignore
      }
      await ctx.db.delete(documentId);
    }

    if (rest.length > 0) {
      await ctx.scheduler.runAfter(0, internal.driveSyncDocs.applyHeldRemovals, {
        courseId: args.courseId,
        documentIds: rest,
      });
    } else {
      await ctx.scheduler.runAfter(0, internal.cache.invalidateByCourse, {
        courseId: args.courseId,
      });
    }
  },
});
