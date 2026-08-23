/**
 * Pure planning logic for continuous Drive sync. Compares Drive state (a
 * full folder listing or a Changes API delta) against the documents already
 * in Convex and produces a SyncPlan of adds / updates / renames / removals,
 * with a mass-deletion safety rail on top.
 *
 * No I/O beyond the injected DriveClient membership check — fully covered by
 * colocated tests against MockDriveClient.
 */

import type { DriveChange, DriveClient, DriveFileMeta } from "./types";

export const FOLDER_MIME = "application/vnd.google-apps.folder";
export const GDOC_MIME = "application/vnd.google-apps.document";

// Mirrors scripts/ingest-drive.ts — the set the ingest pipeline can extract.
export const SUPPORTED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  GDOC_MIME,
  "application/zip",
  "application/x-zip-compressed",
]);

export const ZIP_MIME_TYPES = new Set([
  "application/zip",
  "application/x-zip-compressed",
]);

/** Fraction of the course's documents a single cycle may remove. */
export const REMOVAL_SAFETY_THRESHOLD = 0.4;

/** The slice of a Convex document row the planner needs. */
export type DbDocMeta = {
  documentId: string;
  driveFileId: string;
  title: string;
  fileName: string;
  driveModifiedTime?: string;
  driveChecksum?: string;
  driveVersion?: string;
};

export type SyncPlan = {
  /** Files in Drive with no matching document. */
  adds: DriveFileMeta[];
  /** Content changed — re-ingest with atomic chunk swap. */
  updates: { doc: DbDocMeta; file: DriveFileMeta }[];
  /** Only the name changed — patch the display title. */
  renames: { doc: DbDocMeta; file: DriveFileMeta }[];
  /** Documents whose Drive file is gone (deleted/trashed/moved out). */
  removals: DbDocMeta[];
  /** Matched docs missing sync provenance (adopted legacy ingests). */
  adoptions: { doc: DbDocMeta; file: DriveFileMeta }[];
};

export function emptyPlan(): SyncPlan {
  return { adds: [], updates: [], renames: [], removals: [], adoptions: [] };
}

export function planIsEmpty(plan: SyncPlan): boolean {
  return (
    plan.adds.length === 0 &&
    plan.updates.length === 0 &&
    plan.renames.length === 0 &&
    plan.removals.length === 0 &&
    plan.adoptions.length === 0
  );
}

/** Display title + stored file name for a Drive file (script parity). */
export function deriveTitleAndFileName(file: DriveFileMeta): {
  title: string;
  fileName: string;
} {
  if (file.mimeType === GDOC_MIME) {
    return { title: file.name, fileName: `${file.name}.pdf` };
  }
  if (ZIP_MIME_TYPES.has(file.mimeType)) {
    const title = file.name.replace(/\.zip$/i, "");
    return { title, fileName: file.name.replace(/\.zip$/i, ".md") };
  }
  const dot = file.name.lastIndexOf(".");
  const title = dot >= 0 ? file.name.slice(0, dot) : file.name;
  return { title, fileName: file.name };
}

/**
 * Did the file's content change relative to what we ingested?
 * md5Checksum is authoritative when both sides have one. Google-native
 * files have no checksum, so modifiedTime is the fallback — a rename-only
 * change on a Google Doc re-ingests (correct, slightly wasteful).
 */
export function contentChanged(doc: DbDocMeta, file: DriveFileMeta): boolean {
  if (doc.driveChecksum && file.md5Checksum) {
    return doc.driveChecksum !== file.md5Checksum;
  }
  if (doc.driveModifiedTime && file.modifiedTime) {
    return doc.driveModifiedTime !== file.modifiedTime;
  }
  // No comparable fingerprint on the doc (legacy row) — treat as changed
  // only if Drive reports a version we've never recorded differing.
  if (doc.driveVersion && file.version) {
    return doc.driveVersion !== file.version;
  }
  return false;
}

function classifyMatched(
  doc: DbDocMeta,
  file: DriveFileMeta,
  plan: SyncPlan,
  needsAdoption: (doc: DbDocMeta) => boolean
) {
  if (contentChanged(doc, file)) {
    plan.updates.push({ doc, file });
    return;
  }
  const { title } = deriveTitleAndFileName(file);
  if (title !== doc.title) {
    plan.renames.push({ doc, file });
    return;
  }
  if (needsAdoption(doc)) {
    plan.adoptions.push({ doc, file });
  }
}

/**
 * Full reconcile: diff a complete folder listing against the drive-managed
 * documents. Used to seed sync (no delta token yet) and as the fallback
 * whenever a delta contains folder-level changes (Drive does not emit
 * per-descendant changes when a folder is trashed or moved).
 */
export function computeFullDiffPlan(
  dbDocs: DbDocMeta[],
  driveFiles: DriveFileMeta[],
  opts: { needsAdoption?: (doc: DbDocMeta) => boolean } = {}
): SyncPlan {
  const needsAdoption = opts.needsAdoption ?? (() => false);
  const plan = emptyPlan();
  const byDriveId = new Map(dbDocs.map((d) => [d.driveFileId, d]));
  const seen = new Set<string>();

  for (const file of driveFiles) {
    if (file.trashed) continue;
    if (file.mimeType === FOLDER_MIME) continue;
    if (!SUPPORTED_MIME_TYPES.has(file.mimeType)) continue;
    seen.add(file.id);
    const doc = byDriveId.get(file.id);
    if (!doc) {
      plan.adds.push(file);
    } else {
      classifyMatched(doc, file, plan, needsAdoption);
    }
  }

  for (const doc of dbDocs) {
    if (!seen.has(doc.driveFileId)) {
      plan.removals.push(doc);
    }
  }

  return plan;
}

/** True when a delta cannot be applied incrementally and the caller must
 * fall back to a full listing: any folder-level change (trash/move/create
 * of a folder) can affect descendants that get no change entries of their
 * own. */
export function deltaNeedsFullReconcile(changes: DriveChange[]): boolean {
  return changes.some((c) => c.file?.mimeType === FOLDER_MIME);
}

/**
 * Incremental plan from a Changes API delta. `isInScope` resolves whether a
 * live file sits inside the configured folder subtree (parent-chain walk via
 * the client). Later changes for the same fileId win.
 */
export async function computeChangesPlan(
  dbDocs: DbDocMeta[],
  changes: DriveChange[],
  isInScope: (file: DriveFileMeta) => Promise<boolean>,
  opts: { needsAdoption?: (doc: DbDocMeta) => boolean } = {}
): Promise<SyncPlan> {
  const needsAdoption = opts.needsAdoption ?? (() => false);
  const plan = emptyPlan();
  const byDriveId = new Map(dbDocs.map((d) => [d.driveFileId, d]));

  // Deduplicate: keep only the latest change per file.
  const latest = new Map<string, DriveChange>();
  for (const change of changes) {
    latest.set(change.fileId, change);
  }

  for (const change of latest.values()) {
    const doc = byDriveId.get(change.fileId);
    const file = change.file;

    // Gone entirely (deleted / access revoked) or trashed.
    if (change.removed || !file || file.trashed) {
      if (doc) plan.removals.push(doc);
      continue;
    }

    if (file.mimeType === FOLDER_MIME) continue; // handled by full reconcile
    if (!SUPPORTED_MIME_TYPES.has(file.mimeType)) continue;

    const inScope = await isInScope(file);
    if (!inScope) {
      // Moved out of the synced folder — remove from the knowledge base.
      if (doc) plan.removals.push(doc);
      continue;
    }

    if (!doc) {
      plan.adds.push(file);
    } else {
      classifyMatched(doc, file, plan, needsAdoption);
    }
  }

  return plan;
}

export type CollectedPlan = {
  plan: SyncPlan;
  newPageToken: string;
  usedFullReconcile: boolean;
};

/**
 * One sync cycle's worth of planning against a live (or mock) client.
 * - No stored token → seed: capture a start token FIRST (so concurrent
 *   edits land in the next delta), then full-list and diff.
 * - Token present → incremental delta; falls back to a full listing when
 *   the delta touches folders (descendants get no change entries).
 */
export async function collectPlan(
  client: DriveClient,
  folderId: string,
  pageToken: string | undefined,
  dbDocs: DbDocMeta[],
  opts: { needsAdoption?: (doc: DbDocMeta) => boolean } = {}
): Promise<CollectedPlan> {
  if (!pageToken) {
    const newPageToken = await client.getStartPageToken();
    const files = await client.listFolderRecursive(folderId);
    return {
      plan: computeFullDiffPlan(dbDocs, files, opts),
      newPageToken,
      usedFullReconcile: true,
    };
  }

  const delta = await client.listChanges(pageToken);
  if (deltaNeedsFullReconcile(delta.changes)) {
    const files = await client.listFolderRecursive(folderId);
    return {
      plan: computeFullDiffPlan(dbDocs, files, opts),
      newPageToken: delta.newPageToken,
      usedFullReconcile: true,
    };
  }

  const plan = await computeChangesPlan(
    dbDocs,
    delta.changes,
    (file) => client.isDescendantOf(file, folderId),
    opts
  );
  return { plan, newPageToken: delta.newPageToken, usedFullReconcile: false };
}

export type SafetyRailResult = {
  /** The plan with removals stripped when the rail trips. */
  plan: SyncPlan;
  paused: boolean;
  /** Removals held back for admin review (empty unless paused). */
  heldRemovals: DbDocMeta[];
};

/**
 * Mass-deletion rail: if one cycle would remove more than
 * REMOVAL_SAFETY_THRESHOLD of the course's documents (manual ones
 * included in the denominator), hold the removals for admin review.
 * Adds/updates/renames still apply.
 */
export function applySafetyRail(
  plan: SyncPlan,
  totalCourseDocs: number,
  threshold: number = REMOVAL_SAFETY_THRESHOLD
): SafetyRailResult {
  if (
    plan.removals.length > 0 &&
    totalCourseDocs > 0 &&
    plan.removals.length / totalCourseDocs > threshold
  ) {
    return {
      plan: { ...plan, removals: [] },
      paused: true,
      heldRemovals: plan.removals,
    };
  }
  return { plan, paused: false, heldRemovals: [] };
}
