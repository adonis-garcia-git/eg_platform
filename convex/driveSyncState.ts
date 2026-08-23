import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { requireAdmin } from "./authHelpers";

/** A "running" lock older than this is treated as a crashed run. */
export const RUN_STALENESS_MS = 10 * 60 * 1000;

// ── Reads ─────────────────────────────────────────────────────

export const getForCourse = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();
  },
});

export const getInternal = internalQuery({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();
  },
});

export const listEnabled = internalQuery({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("driveSyncState").collect();
    return all.filter((s) => s.enabled);
  },
});

// ── Admin configuration ───────────────────────────────────────

export const configure = mutation({
  args: {
    courseId: v.id("courses"),
    folderId: v.string(),
    enabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const folderId = args.folderId.trim();
    if (args.enabled && !folderId) {
      throw new Error("A Drive folder ID is required to enable sync");
    }
    const now = Date.now();
    const existing = await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();

    if (!existing) {
      await ctx.db.insert("driveSyncState", {
        courseId: args.courseId,
        folderId,
        enabled: args.enabled,
        status: "idle",
        updatedAt: now,
      });
      return;
    }

    const folderChanged = existing.folderId !== folderId;
    await ctx.db.patch(existing._id, {
      folderId,
      enabled: args.enabled,
      // A different folder means the delta token (and any held removals)
      // refer to the old world — reset so the next run reseeds cleanly.
      ...(folderChanged
        ? {
            pageToken: undefined,
            pendingRemovals: undefined,
            status: "idle" as const,
            lastError: undefined,
          }
        : {}),
      updatedAt: now,
    });
  },
});

export const syncNow = mutation({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const state = await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();
    if (!state || !state.enabled) {
      throw new Error("Drive sync is not enabled for this course");
    }
    if (state.status === "paused_for_review") {
      throw new Error(
        "Sync is paused for review — confirm or dismiss the pending removals first"
      );
    }
    if (
      state.status === "running" &&
      state.runStartedAt !== undefined &&
      Date.now() - state.runStartedAt < RUN_STALENESS_MS
    ) {
      throw new Error("A sync is already running");
    }
    await ctx.scheduler.runAfter(0, internal.driveSync.runCourseSync, {
      courseId: args.courseId,
    });
  },
});

// ── Paused-for-review resolution ──────────────────────────────

/**
 * Admin confirmed the large deletion: apply the held removals (batched —
 * chunk rows carry embeddings, so deletion goes a few documents per
 * transaction) and resume syncing.
 */
export const confirmPendingRemovals = mutation({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const state = await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();
    if (!state || state.status !== "paused_for_review") {
      throw new Error("No pending removals to confirm");
    }
    const removals = state.pendingRemovals ?? [];
    await ctx.db.patch(state._id, {
      status: "idle",
      pendingRemovals: undefined,
      updatedAt: Date.now(),
    });
    if (removals.length > 0) {
      await ctx.scheduler.runAfter(0, internal.driveSyncDocs.applyHeldRemovals, {
        courseId: args.courseId,
        documentIds: removals.map((r) => r.documentId),
      });
    }
    return { removed: removals.length };
  },
});

/**
 * Admin dismissed the deletion: keep the documents. They detach from Drive
 * (source becomes "manual", drive linkage cleared) so they are editable
 * again and won't re-trigger the rail — the files no longer exist in the
 * folder, so leaving them drive-managed would strand them read-only.
 */
export const dismissPendingRemovals = mutation({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const state = await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();
    if (!state || state.status !== "paused_for_review") {
      throw new Error("No pending removals to dismiss");
    }
    const removals = state.pendingRemovals ?? [];
    const now = Date.now();
    for (const removal of removals) {
      const doc = await ctx.db.get(removal.documentId);
      if (!doc) continue;
      await ctx.db.patch(removal.documentId, {
        source: "manual",
        driveFileId: undefined,
        driveWebViewLink: undefined,
        driveModifiedTime: undefined,
        driveChecksum: undefined,
        driveVersion: undefined,
        updatedAt: now,
      });
    }
    await ctx.db.patch(state._id, {
      status: "idle",
      pendingRemovals: undefined,
      updatedAt: now,
    });
    return { detached: removals.length };
  },
});

// ── Run lifecycle (called by the sync action) ─────────────────

export const beginRun = internalMutation({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args): Promise<boolean> => {
    const state = await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();
    if (!state || !state.enabled) return false;
    if (state.status === "paused_for_review") return false;
    if (
      state.status === "running" &&
      state.runStartedAt !== undefined &&
      Date.now() - state.runStartedAt < RUN_STALENESS_MS
    ) {
      return false;
    }
    await ctx.db.patch(state._id, {
      status: "running",
      runStartedAt: Date.now(),
      updatedAt: Date.now(),
    });
    return true;
  },
});

export const finishRun = internalMutation({
  args: {
    courseId: v.id("courses"),
    pageToken: v.optional(v.string()),
    fullReconcile: v.boolean(),
    result: v.union(v.literal("success"), v.literal("error")),
    error: v.optional(v.string()),
    stats: v.object({
      added: v.number(),
      updated: v.number(),
      removed: v.number(),
      renamed: v.number(),
      errors: v.array(v.string()),
    }),
    paused: v.boolean(),
    pendingRemovals: v.optional(
      v.array(
        v.object({
          documentId: v.id("documents"),
          title: v.string(),
          driveFileId: v.string(),
        })
      )
    ),
  },
  handler: async (ctx, args) => {
    const state = await ctx.db
      .query("driveSyncState")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .unique();
    if (!state) return;
    const now = Date.now();
    await ctx.db.patch(state._id, {
      status: args.paused ? "paused_for_review" : "idle",
      runStartedAt: undefined,
      lastSyncAt: now,
      ...(args.pageToken !== undefined ? { pageToken: args.pageToken } : {}),
      ...(args.fullReconcile ? { lastFullReconcileAt: now } : {}),
      lastResult: args.result,
      lastError: args.error,
      lastStats: args.stats,
      ...(args.paused ? { pendingRemovals: args.pendingRemovals } : {}),
      updatedAt: now,
    });
  },
});
