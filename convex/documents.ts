import {
  query,
  mutation,
  internalQuery,
  internalMutation,
  action,
} from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { requireAdmin } from "./authHelpers";
import { cleanDocumentTitle } from "../lib/display-hygiene";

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

// ── Drive-managed guard ───────────────────────────────────────

/**
 * A document is Drive-managed (read-only in admin surfaces) when it is
 * linked to a Drive file and continuous sync is enabled for its course.
 * Legacy one-shot ingests count too; disabling sync releases them.
 */
async function assertNotDriveManaged(
  ctx: { db: MutationCtx["db"] },
  doc: Doc<"documents">,
  operation: string
) {
  if (!doc.driveFileId) return;
  const syncState = await ctx.db
    .query("driveSyncState")
    .withIndex("by_course", (q) => q.eq("courseId", doc.courseId))
    .unique();
  if (syncState?.enabled) {
    throw new Error(
      `"${doc.title}" is managed by Drive sync — ${operation} it in the Drive folder instead`
    );
  }
}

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
    fileSizeBytes: v.optional(v.number()),
    uploadedBy: v.string(),
    driveFileId: v.optional(v.string()),
    driveWebViewLink: v.optional(v.string()),
    driveModifiedTime: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    pageCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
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
      category: args.category,
      fileSizeBytes: args.fileSizeBytes,
      driveFileId: args.driveFileId,
      driveWebViewLink: args.driveWebViewLink,
      driveModifiedTime: args.driveModifiedTime,
      mimeType: args.mimeType,
      pageCount: args.pageCount,
      source: "manual",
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

export const getStorageUrl = query({
  args: { documentId: v.id("documents") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const doc = await ctx.db.get(args.documentId);
    if (!doc) return null;
    return await ctx.storage.getUrl(doc.storageId);
  },
});

// Phase 5: list ready documents in a category (e.g. "Rubrics") for the
// student work-review rubric picker. Returns only id + title (no content).
export const listByCategoryPublic = query({
  args: { courseId: v.id("courses"), category: v.string() },
  handler: async (ctx, args) => {
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_course_category", (q) =>
        q.eq("courseId", args.courseId).eq("category", args.category)
      )
      .collect();
    return docs
      .filter((d) => d.status === "ready")
      .map((d) => ({ _id: d._id, title: d.title }));
  },
});

export const removeMany = mutation({
  args: {
    documentIds: v.array(v.id("documents")),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const courseIds = new Set<string>();
    let removed = 0;

    for (const id of args.documentIds) {
      const doc = await ctx.db.get(id);
      if (!doc) continue;
      await assertNotDriveManaged(ctx, doc, "delete");

      const chunks = await ctx.db
        .query("chunks")
        .withIndex("by_document", (q) => q.eq("documentId", id))
        .collect();
      for (const chunk of chunks) {
        await ctx.db.delete(chunk._id);
      }

      await ctx.storage.delete(doc.storageId);
      await ctx.db.delete(id);
      courseIds.add(doc.courseId);
      removed++;
    }

    for (const courseId of courseIds) {
      await ctx.scheduler.runAfter(0, internal.cache.invalidateByCourse, {
        courseId: courseId as never,
      });
    }

    return { removed };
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
    await assertNotDriveManaged(ctx, doc, "delete");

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

export const setCategory = mutation({
  args: {
    documentId: v.id("documents"),
    category: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const doc = await ctx.db.get(args.documentId);
    if (!doc) throw new Error("Document not found");
    await ctx.db.patch(args.documentId, {
      category: args.category ?? undefined,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Edit a document's display title. Search joins titles from this table at
 * query time, so the rename propagates to future chat citations too.
 */
export const rename = mutation({
  args: {
    documentId: v.id("documents"),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const doc = await ctx.db.get(args.documentId);
    if (!doc) throw new Error("Document not found");
    await assertNotDriveManaged(ctx, doc, "rename");
    const title = cleanDocumentTitle(args.title);
    if (!title) throw new Error("Title cannot be empty");
    await ctx.db.patch(args.documentId, {
      title,
      updatedAt: Date.now(),
    });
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

// ── Drive Ingestion (gated by INGEST_SECRET shared secret) ────

function assertIngestSecret(secret: string) {
  const expected = process.env.INGEST_SECRET;
  if (!expected) {
    throw new Error("INGEST_SECRET is not configured on the Convex deployment");
  }
  if (secret !== expected) {
    throw new Error("Invalid ingestSecret");
  }
}

export const generateUploadUrlInternal = mutation({
  args: { ingestSecret: v.string() },
  handler: async (ctx, args) => {
    assertIngestSecret(args.ingestSecret);
    return await ctx.storage.generateUploadUrl();
  },
});

export const createFromDrive = mutation({
  args: {
    ingestSecret: v.string(),
    courseId: v.id("courses"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    category: v.optional(v.string()),
    fileSizeBytes: v.optional(v.number()),
    uploadedBy: v.string(),
    driveFileId: v.string(),
    driveWebViewLink: v.string(),
    driveModifiedTime: v.string(),
    mimeType: v.string(),
    pageCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertIngestSecret(args.ingestSecret);
    const now = Date.now();

    const existing = await ctx.db
      .query("documents")
      .withIndex("by_drive_file", (q) => q.eq("driveFileId", args.driveFileId))
      .first();

    if (existing) {
      // Same modifiedTime → skip
      if (existing.driveModifiedTime === args.driveModifiedTime) {
        // Discard the freshly uploaded storage blob to avoid orphaning it
        try {
          await ctx.storage.delete(args.storageId);
        } catch {
          // ignore
        }
        return {
          documentId: existing._id,
          skipped: true,
          replaced: false,
        };
      }

      // Modified → replace chunks + storage, re-ingest
      const oldChunks = await ctx.db
        .query("chunks")
        .withIndex("by_document", (q) => q.eq("documentId", existing._id))
        .collect();
      for (const chunk of oldChunks) {
        await ctx.db.delete(chunk._id);
      }

      try {
        await ctx.storage.delete(existing.storageId);
      } catch {
        // ignore — old blob may already be gone
      }

      await ctx.db.patch(existing._id, {
        title: cleanDocumentTitle(args.title),
        fileName: args.fileName,
        fileType: args.fileType,
        storageId: args.storageId,
        status: "uploading",
        chunkCount: 0,
        version: existing.version + 1,
        category: args.category ?? existing.category,
        fileSizeBytes: args.fileSizeBytes,
        driveFileId: args.driveFileId,
        driveWebViewLink: args.driveWebViewLink,
        driveModifiedTime: args.driveModifiedTime,
        mimeType: args.mimeType,
        pageCount: args.pageCount,
        source: "drive",
        errorMessage: undefined,
        updatedAt: now,
      });

      await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
        documentId: existing._id,
      });

      return {
        documentId: existing._id,
        skipped: false,
        replaced: true,
      };
    }

    // New document
    const documentId = await ctx.db.insert("documents", {
      courseId: args.courseId,
      title: cleanDocumentTitle(args.title),
      fileName: args.fileName,
      fileType: args.fileType,
      storageId: args.storageId,
      status: "uploading",
      chunkCount: 0,
      version: 1,
      category: args.category,
      fileSizeBytes: args.fileSizeBytes,
      driveFileId: args.driveFileId,
      driveWebViewLink: args.driveWebViewLink,
      driveModifiedTime: args.driveModifiedTime,
      mimeType: args.mimeType,
      pageCount: args.pageCount,
      source: "drive",
      uploadedBy: args.uploadedBy,
      uploadedAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
      documentId,
    });

    return {
      documentId,
      skipped: false,
      replaced: false,
    };
  },
});

export const createFromLocal = mutation({
  args: {
    ingestSecret: v.string(),
    courseId: v.id("courses"),
    title: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    category: v.optional(v.string()),
    fileSizeBytes: v.optional(v.number()),
    uploadedBy: v.string(),
    localFileHash: v.string(),
    mimeType: v.string(),
    originalFileName: v.optional(v.string()),
    originalMimeType: v.optional(v.string()),
    pageCount: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertIngestSecret(args.ingestSecret);
    const now = Date.now();

    const existing = await ctx.db
      .query("documents")
      .withIndex("by_local_hash", (q) =>
        q.eq("localFileHash", args.localFileHash)
      )
      .first();

    if (existing) {
      // Same hash → identical content, skip
      try {
        await ctx.storage.delete(args.storageId);
      } catch {
        // ignore
      }
      return {
        documentId: existing._id,
        skipped: true,
        replaced: false,
      };
    }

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
      fileSizeBytes: args.fileSizeBytes,
      mimeType: args.mimeType,
      pageCount: args.pageCount,
      localFileHash: args.localFileHash,
      originalFileName: args.originalFileName,
      originalMimeType: args.originalMimeType,
      source: "manual",
      uploadedBy: args.uploadedBy,
      uploadedAt: now,
      updatedAt: now,
    });

    await ctx.scheduler.runAfter(0, internal.ingest.processDocument, {
      documentId,
    });

    return {
      documentId,
      skipped: false,
      replaced: false,
    };
  },
});

// Removes a small batch of documents (with their chunks + storage blobs) at a
// time, then schedules itself to keep going. Bounded by Convex's per-mutation
// byte-read limit — chunk rows hold 1536-dim embeddings so we can only chew
// through a few documents per call. Run this until it returns done=true.
export const wipeBatchForCourse = mutation({
  args: {
    ingestSecret: v.string(),
    courseId: v.id("courses"),
    batchSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    assertIngestSecret(args.ingestSecret);
    const batchSize = args.batchSize ?? 3;

    const docs = await ctx.db
      .query("documents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .take(batchSize);

    if (docs.length === 0) {
      await ctx.scheduler.runAfter(0, internal.cache.invalidateByCourse, {
        courseId: args.courseId,
      });
      return { removed: 0, done: true };
    }

    let removed = 0;
    for (const doc of docs) {
      // Page through this doc's chunks too — a single huge document can have
      // hundreds of embedding-bearing chunks.
      while (true) {
        const chunkBatch = await ctx.db
          .query("chunks")
          .withIndex("by_document", (q) => q.eq("documentId", doc._id))
          .take(50);
        if (chunkBatch.length === 0) break;
        for (const chunk of chunkBatch) {
          await ctx.db.delete(chunk._id);
        }
      }
      try {
        await ctx.storage.delete(doc.storageId);
      } catch {
        // ignore — blob may already be gone
      }
      await ctx.db.delete(doc._id);
      removed++;
    }

    return { removed, done: false };
  },
});

export const setCategoriesBulk = mutation({
  args: {
    ingestSecret: v.string(),
    assignments: v.array(
      v.object({
        documentId: v.id("documents"),
        category: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    assertIngestSecret(args.ingestSecret);
    const now = Date.now();
    let updated = 0;
    for (const a of args.assignments) {
      const doc = await ctx.db.get(a.documentId);
      if (!doc) continue;
      await ctx.db.patch(a.documentId, {
        category: a.category,
        updatedAt: now,
      });
      updated++;
    }
    return { updated };
  },
});

// Haiku-based fallback classifier — for documents that didn't match any
// pattern rule. Pure HTTP (no @ai-sdk dep on the Convex side).
export const classifyUncategorized = action({
  args: {
    ingestSecret: v.string(),
    documents: v.array(
      v.object({
        documentId: v.id("documents"),
        title: v.string(),
        snippet: v.optional(v.string()),
      })
    ),
    categories: v.array(v.string()),
  },
  handler: async (ctx, args): Promise<Array<{ documentId: string; category: string | null }>> => {
    const expected = process.env.INGEST_SECRET;
    if (!expected || args.ingestSecret !== expected) {
      throw new Error("Invalid ingestSecret");
    }
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not set on the Convex deployment");
    }

    const BATCH_SIZE = 25;
    const out: Array<{ documentId: string; category: string | null }> = [];
    const validCategories = new Set(args.categories);

    for (let i = 0; i < args.documents.length; i += BATCH_SIZE) {
      const batch = args.documents.slice(i, i + BATCH_SIZE);
      const numbered = batch
        .map(
          (d, idx) =>
            `${idx + 1}. id=${d.documentId} | title=${d.title}${
              d.snippet ? ` | content="${d.snippet.slice(0, 400).replace(/\s+/g, " ")}"` : ""
            }`
        )
        .join("\n");

      const prompt = `You are categorizing course documents for an undergraduate engineering course (NYU Tandon EG 1004 Introduction to Engineering & Design).

Each document below must be assigned exactly one category from this list:
${args.categories.map((c) => `- ${c}`).join("\n")}

Return ONLY a JSON array of objects shaped {"id":"<id>","category":"<exact category name>"}. No prose, no code fences, no explanation. One entry per document.

Documents:
${numbered}`;

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5-20251001",
          max_tokens: 2000,
          temperature: 0,
          messages: [{ role: "user", content: prompt }],
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(
          `Anthropic API error (${res.status}): ${text.slice(0, 500)}`
        );
      }

      const json = (await res.json()) as {
        content: Array<{ type: string; text?: string }>;
      };
      const raw = json.content
        .filter((c) => c.type === "text")
        .map((c) => c.text ?? "")
        .join("");

      // Tolerate code fences if the model adds them anyway.
      const cleaned = raw
        .replace(/^```(?:json)?/im, "")
        .replace(/```\s*$/m, "")
        .trim();

      let parsed: Array<{ id: string; category: string }>;
      try {
        parsed = JSON.parse(cleaned);
      } catch {
        // Fail soft per batch
        for (const d of batch) {
          out.push({ documentId: d.documentId, category: null });
        }
        continue;
      }

      const byId = new Map(parsed.map((p) => [p.id, p.category]));
      for (const d of batch) {
        const cat = byId.get(d.documentId);
        out.push({
          documentId: d.documentId,
          category: cat && validCategories.has(cat) ? cat : null,
        });
      }
    }

    return out;
  },
});

// ── Source Link Lookups ───────────────────────────────────────

export const getDriveLinks = internalQuery({
  args: { documentIds: v.array(v.id("documents")) },
  handler: async (ctx, args) => {
    const out: Record<
      string,
      { driveWebViewLink?: string; driveFileId?: string; mimeType?: string }
    > = {};
    for (const id of args.documentIds) {
      const doc = await ctx.db.get(id);
      if (!doc) continue;
      out[id] = {
        driveWebViewLink: doc.driveWebViewLink,
        driveFileId: doc.driveFileId,
        mimeType: doc.mimeType,
      };
    }
    return out;
  },
});

export const getDriveLinksPublic = query({
  args: { documentIds: v.array(v.id("documents")) },
  handler: async (ctx, args) => {
    const out: Record<
      string,
      {
        driveWebViewLink?: string;
        driveFileId?: string;
        mimeType?: string;
        storageUrl?: string;
      }
    > = {};
    for (const id of args.documentIds) {
      const doc = await ctx.db.get(id);
      if (!doc) continue;
      const storageUrl = (await ctx.storage.getUrl(doc.storageId)) ?? undefined;
      out[id] = {
        driveWebViewLink: doc.driveWebViewLink,
        driveFileId: doc.driveFileId,
        mimeType: doc.mimeType,
        storageUrl,
      };
    }
    return out;
  },
});

export const getViewUrl = query({
  args: { documentId: v.id("documents") },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.documentId);
    if (!doc) return null;
    return await ctx.storage.getUrl(doc.storageId);
  },
});

// Look up documents by title within a course. Used to enrich cached sources
// (which only carry title + snippet) with storage URLs / drive metadata so
// the side panel can render previews. First match per title wins.
export const findByTitles = query({
  args: {
    courseId: v.id("courses"),
    titles: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.titles.length === 0) return {};
    const titleSet = new Set(args.titles);
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
    const out: Record<
      string,
      {
        documentId: string;
        storageUrl?: string;
        driveFileId?: string;
        driveWebViewLink?: string;
        mimeType?: string;
      }
    > = {};
    for (const doc of docs) {
      if (!titleSet.has(doc.title)) continue;
      if (out[doc.title]) continue; // first match wins
      const storageUrl =
        (await ctx.storage.getUrl(doc.storageId)) ?? undefined;
      out[doc.title] = {
        documentId: doc._id,
        storageUrl,
        driveFileId: doc.driveFileId,
        driveWebViewLink: doc.driveWebViewLink,
        mimeType: doc.mimeType,
      };
    }
    return out;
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
