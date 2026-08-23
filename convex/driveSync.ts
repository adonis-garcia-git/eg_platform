"use node";

/**
 * Continuous Google Drive sync — the action side. A cron (crons.ts) and the
 * admin "Sync now" button both land in runCourseSync, which:
 *
 *   1. takes the per-course run lock (driveSyncState.beginRun),
 *   2. collects a plan via the shared engine (lib/drive-sync): a Changes API
 *      delta against the stored page token, or a full folder listing when
 *      seeding / when the delta touches folders / on the 24h reconcile,
 *   3. applies the mass-deletion safety rail,
 *   4. applies the plan through the existing ingest pipeline — adds go
 *      through processDocument, modifications re-ingest with an atomic
 *      chunk swap (staged pending chunks + driveSyncDocs.activateSwap),
 *      renames patch the title, removals delete doc + chunks + blob,
 *   5. invalidates the course's semantic cache (which schedules the
 *      prewarm refresh) when anything changed,
 *   6. records the outcome on driveSyncState for the admin status strip.
 *
 * The page token only advances after a cycle records its outcome, so a
 * crashed run replays its delta; every apply step is idempotent.
 */

import { internalAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  applySafetyRail,
  collectPlan,
  deriveTitleAndFileName,
  planIsEmpty,
  ZIP_MIME_TYPES,
  type DbDocMeta,
  type SyncPlan,
} from "../lib/drive-sync/engine";
import type { DriveClient, DriveFileMeta } from "../lib/drive-sync/types";
import {
  GoogleDriveClient,
  parseServiceAccountJson,
} from "../lib/drive-sync/google-client";
import { zipToManifest } from "../lib/zip-to-manifest";
import {
  extractText,
  splitText,
  getEmbeddings,
  generateContextSummaries,
} from "./ingest";
import { MODELS } from "../lib/constants";

const FULL_RECONCILE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const CHUNK_STORE_BATCH_SIZE = 50;
const MAX_RECORDED_ERRORS = 10;

type SyncStats = {
  added: number;
  updated: number;
  removed: number;
  renamed: number;
  errors: string[];
};

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function recordError(stats: SyncStats, context: string, err: unknown) {
  console.error(`[drive-sync] ${context}:`, err);
  if (stats.errors.length < MAX_RECORDED_ERRORS) {
    stats.errors.push(`${context}: ${errMsg(err).slice(0, 200)}`);
  }
}

/** Cron entry point: sync every enabled course. */
export const runAll = internalAction({
  args: {},
  handler: async (ctx) => {
    const states = await ctx.runQuery(internal.driveSyncState.listEnabled, {});
    for (const state of states) {
      // Fan out so one course's failure can't block the others.
      await ctx.scheduler.runAfter(0, internal.driveSync.runCourseSync, {
        courseId: state.courseId,
      });
    }
  },
});

export const runCourseSync = internalAction({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    const state = await ctx.runQuery(internal.driveSyncState.getInternal, {
      courseId: args.courseId,
    });
    if (!state || !state.enabled) return;

    const began = await ctx.runMutation(internal.driveSyncState.beginRun, {
      courseId: args.courseId,
    });
    if (!began) return;

    const stats: SyncStats = {
      added: 0,
      updated: 0,
      removed: 0,
      renamed: 0,
      errors: [],
    };
    let newPageToken: string | undefined;
    let usedFullReconcile = false;
    let paused = false;
    let heldRemovals: DbDocMeta[] = [];

    try {
      const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
      if (!raw) {
        throw new Error(
          "GOOGLE_SERVICE_ACCOUNT_JSON is not configured on the Convex deployment"
        );
      }
      const client: DriveClient = new GoogleDriveClient(
        parseServiceAccountJson(raw)
      );

      const dbDocs = await ctx.runQuery(internal.driveSyncDocs.listDriveDocs, {
        courseId: args.courseId,
      });
      const totalDocs = await ctx.runQuery(
        internal.driveSyncDocs.countCourseDocs,
        { courseId: args.courseId }
      );

      // Periodic full reconcile: guards against any delta the incremental
      // path misses. Forced by dropping the stored token for this cycle.
      const reconcileDue =
        state.lastFullReconcileAt === undefined ||
        Date.now() - state.lastFullReconcileAt > FULL_RECONCILE_INTERVAL_MS;

      const collected = await collectPlan(
        client,
        state.folderId,
        reconcileDue ? undefined : state.pageToken,
        dbDocs,
        {
          // dbDocs rows come from listDriveDocs and carry provenance fields
          // beyond the DbDocMeta shape the planner needs.
          needsAdoption: (doc) => {
            const full = doc as (typeof dbDocs)[number];
            return full.source !== "drive" || full.lastSyncedAt === undefined;
          },
        }
      );
      newPageToken = collected.newPageToken;
      usedFullReconcile = collected.usedFullReconcile;

      const rail = applySafetyRail(collected.plan, totalDocs);
      paused = rail.paused;
      heldRemovals = rail.heldRemovals;

      await applyPlan(ctx, client, args.courseId, rail.plan, stats);

      const anythingApplied =
        stats.added + stats.updated + stats.removed + stats.renamed > 0;
      if (anythingApplied) {
        // Trust chain: applied changes empty the semantic cache; the
        // invalidation mutation schedules the prewarm re-run itself.
        await ctx.scheduler.runAfter(0, internal.cache.invalidateByCourse, {
          courseId: args.courseId,
        });
      }
    } catch (err) {
      recordError(stats, "sync cycle", err);
    }

    await ctx.runMutation(internal.driveSyncState.finishRun, {
      courseId: args.courseId,
      pageToken: newPageToken,
      fullReconcile: usedFullReconcile,
      result: stats.errors.length > 0 ? "error" : "success",
      error: stats.errors.length > 0 ? stats.errors.join(" | ") : undefined,
      stats,
      paused,
      pendingRemovals: paused
        ? heldRemovals.map((doc) => ({
            documentId: doc.documentId as Id<"documents">,
            title: doc.title,
            driveFileId: doc.driveFileId,
          }))
        : undefined,
    });
  },
});

async function applyPlan(
  ctx: ActionCtx,
  client: DriveClient,
  courseId: Id<"courses">,
  plan: SyncPlan,
  stats: SyncStats
): Promise<void> {
  if (planIsEmpty(plan)) return;

  for (const file of plan.adds) {
    try {
      await addFile(ctx, client, courseId, file);
      stats.added++;
    } catch (err) {
      recordError(stats, `add "${file.name}"`, err);
    }
  }

  for (const { doc, file } of plan.updates) {
    try {
      await reingestWithSwap(ctx, client, courseId, doc, file);
      stats.updated++;
    } catch (err) {
      recordError(stats, `update "${file.name}"`, err);
    }
  }

  for (const { doc, file } of plan.renames) {
    try {
      const { title } = deriveTitleAndFileName(file);
      await ctx.runMutation(internal.driveSyncDocs.applyRename, {
        documentId: doc.documentId as Id<"documents">,
        title,
        driveWebViewLink: file.webViewLink,
        driveModifiedTime: file.modifiedTime,
        driveVersion: file.version,
      });
      stats.renamed++;
    } catch (err) {
      recordError(stats, `rename "${file.name}"`, err);
    }
  }

  for (const { doc, file } of plan.adoptions) {
    try {
      await ctx.runMutation(internal.driveSyncDocs.adopt, {
        documentId: doc.documentId as Id<"documents">,
        driveWebViewLink: file.webViewLink,
        driveModifiedTime: file.modifiedTime,
        driveChecksum: file.md5Checksum,
        driveVersion: file.version,
      });
    } catch (err) {
      recordError(stats, `adopt "${file.name}"`, err);
    }
  }

  for (const doc of plan.removals) {
    try {
      await ctx.runMutation(internal.driveSyncDocs.removeSyncedDoc, {
        documentId: doc.documentId as Id<"documents">,
      });
      stats.removed++;
    } catch (err) {
      recordError(stats, `remove "${doc.title}"`, err);
    }
  }
}

type PreparedUpload = {
  data: Uint8Array;
  mimeType: string;
  ext: string;
  title: string;
  fileName: string;
};

/** Download + normalize a Drive file the same way the one-shot script does
 * (Google Docs → PDF, zips → markdown manifest). */
async function prepareUpload(
  client: DriveClient,
  file: DriveFileMeta
): Promise<PreparedUpload> {
  const download = await client.downloadFile(file);
  const { title, fileName } = deriveTitleAndFileName(file);

  if (ZIP_MIME_TYPES.has(file.mimeType)) {
    const { markdown } = zipToManifest(Buffer.from(download.data), file.name);
    return {
      data: new TextEncoder().encode(markdown),
      mimeType: "text/markdown",
      ext: "md",
      title,
      fileName,
    };
  }

  return {
    data: download.data,
    mimeType: download.mimeType,
    ext: download.ext,
    title,
    fileName,
  };
}

async function storeBlob(
  ctx: ActionCtx,
  prepared: PreparedUpload
): Promise<Id<"_storage">> {
  const buffer = prepared.data.buffer.slice(
    prepared.data.byteOffset,
    prepared.data.byteOffset + prepared.data.byteLength
  ) as ArrayBuffer;
  return await ctx.storage.store(
    new Blob([buffer], { type: prepared.mimeType })
  );
}

async function addFile(
  ctx: ActionCtx,
  client: DriveClient,
  courseId: Id<"courses">,
  file: DriveFileMeta
): Promise<void> {
  const prepared = await prepareUpload(client, file);
  const storageId = await storeBlob(ctx, prepared);
  await ctx.runMutation(internal.driveSyncDocs.insertSynced, {
    courseId,
    title: prepared.title,
    fileName: prepared.fileName,
    fileType: prepared.ext,
    storageId,
    fileSizeBytes: prepared.data.byteLength,
    mimeType: prepared.mimeType,
    driveFileId: file.id,
    driveWebViewLink: file.webViewLink,
    driveModifiedTime: file.modifiedTime,
    driveChecksum: file.md5Checksum,
    driveVersion: file.version,
  });
}

/**
 * Modification path: extract → chunk → embed the new content into staged
 * (pending) chunks, then activate them in the same transaction that retires
 * the old ones. Retrieval never sees a half-indexed document; on any
 * failure the staged rows are dropped and the live document is untouched.
 */
async function reingestWithSwap(
  ctx: ActionCtx,
  client: DriveClient,
  courseId: Id<"courses">,
  doc: DbDocMeta,
  file: DriveFileMeta
): Promise<void> {
  const documentId = doc.documentId as Id<"documents">;
  const prepared = await prepareUpload(client, file);
  const storageId = await storeBlob(ctx, prepared);

  try {
    const buffer = prepared.data.buffer.slice(
      prepared.data.byteOffset,
      prepared.data.byteOffset + prepared.data.byteLength
    ) as ArrayBuffer;
    const text = await extractText(buffer, prepared.ext);
    if (!text.trim()) {
      throw new Error("No text content could be extracted from the file");
    }

    const chunkTexts = await splitText(text);
    if (chunkTexts.length === 0) {
      throw new Error("Text splitting produced no chunks");
    }

    const fullDoc = (await ctx.runQuery(internal.documents.getInternal, {
      id: documentId,
    })) as Doc<"documents"> | null;
    const category = fullDoc?.category ?? "General";

    const contextSummaries = await generateContextSummaries(
      chunkTexts,
      prepared.title,
      category
    );
    const textsForEmbedding = chunkTexts.map((t, i) =>
      contextSummaries[i] ? `Context: ${contextSummaries[i]}\n\n${t}` : t
    );
    const embeddings = await getEmbeddings(textsForEmbedding);

    for (let i = 0; i < chunkTexts.length; i += CHUNK_STORE_BATCH_SIZE) {
      const batch = chunkTexts
        .slice(i, i + CHUNK_STORE_BATCH_SIZE)
        .map((content, batchIdx) => ({
          documentId,
          courseId,
          content,
          contextSummary: contextSummaries[i + batchIdx],
          metadata: {
            chunkIndex: i + batchIdx,
            mediaType: "text" as const,
          },
          embedding: embeddings[i + batchIdx],
          embeddingModel: MODELS.embedding,
          pending: true,
        }));
      await ctx.runMutation(internal.chunks.storeChunks, { chunks: batch });
    }

    await ctx.runMutation(internal.driveSyncDocs.activateSwap, {
      documentId,
      title: prepared.title,
      fileName: prepared.fileName,
      fileType: prepared.ext,
      newStorageId: storageId,
      fileSizeBytes: prepared.data.byteLength,
      mimeType: prepared.mimeType,
      driveWebViewLink: file.webViewLink,
      driveModifiedTime: file.modifiedTime,
      driveChecksum: file.md5Checksum,
      driveVersion: file.version,
      chunkCount: chunkTexts.length,
      extractedTextPreview: text.slice(0, 2000),
      extractedCharCount: text.length,
    });
  } catch (err) {
    await ctx.runMutation(internal.driveSyncDocs.abortSwap, {
      documentId,
      newStorageId: storageId,
    });
    throw err;
  }
}
