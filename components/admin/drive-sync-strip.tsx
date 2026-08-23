"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { formatDistanceToNow } from "date-fns";
import {
  AlertTriangle,
  ExternalLink,
  FolderSync,
  RefreshCw,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Accepts a bare folder ID or a pasted Drive folder URL. */
function parseFolderId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/folders\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : trimmed;
}

function errText(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    // Convex wraps thrown messages; keep the human part.
    const m = err.message.match(/Error: (.+?)(?: at | \[)/);
    return m ? m[1] : err.message;
  }
  return fallback;
}

export function DriveSyncStrip({ courseId }: { courseId: Id<"courses"> }) {
  const state = useQuery(api.driveSyncState.getForCourse, { courseId });
  const configure = useMutation(api.driveSyncState.configure);
  const syncNow = useMutation(api.driveSyncState.syncNow);
  const confirmRemovals = useMutation(api.driveSyncState.confirmPendingRemovals);
  const dismissRemovals = useMutation(api.driveSyncState.dismissPendingRemovals);

  const [configOpen, setConfigOpen] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const [enabledDraft, setEnabledDraft] = useState(true);
  const [saving, setSaving] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [resolving, setResolving] = useState(false);

  if (state === undefined) return null;

  function openConfig() {
    setFolderDraft(state?.folderId ?? "");
    setEnabledDraft(state ? state.enabled : true);
    setConfigOpen(true);
  }

  async function saveConfig() {
    setSaving(true);
    try {
      await configure({
        courseId,
        folderId: parseFolderId(folderDraft),
        enabled: enabledDraft,
      });
      toast.success(
        enabledDraft ? "Drive sync configured" : "Drive sync disabled"
      );
      setConfigOpen(false);
    } catch (err) {
      toast.error(errText(err, "Failed to save Drive sync settings"));
    } finally {
      setSaving(false);
    }
  }

  async function requestSync() {
    setRequesting(true);
    try {
      await syncNow({ courseId });
      toast.success("Sync started");
    } catch (err) {
      toast.error(errText(err, "Failed to start sync"));
    } finally {
      setRequesting(false);
    }
  }

  async function resolvePaused(action: "confirm" | "dismiss") {
    setResolving(true);
    try {
      if (action === "confirm") {
        const res = await confirmRemovals({ courseId });
        toast.success(
          `Removing ${res.removed} document${res.removed === 1 ? "" : "s"} — sync resumed`
        );
      } else {
        const res = await dismissRemovals({ courseId });
        toast.success(
          `Kept ${res.detached} document${res.detached === 1 ? "" : "s"} (now manual) — sync resumed`
        );
      }
    } catch (err) {
      toast.error(errText(err, "Failed to resolve"));
    } finally {
      setResolving(false);
    }
  }

  const paused = state?.status === "paused_for_review";
  const running = state?.status === "running";
  const pendingRemovals = state?.pendingRemovals ?? [];
  const stats = state?.lastStats;
  const statParts: string[] = [];
  if (stats) {
    if (stats.added) statParts.push(`${stats.added} added`);
    if (stats.updated) statParts.push(`${stats.updated} updated`);
    if (stats.renamed) statParts.push(`${stats.renamed} renamed`);
    if (stats.removed) statParts.push(`${stats.removed} removed`);
  }

  return (
    <div className="flex flex-col gap-[18px]">
      {paused && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3.5 sm:px-5"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              size={18}
              className="mt-0.5 shrink-0 text-destructive"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-foreground">
                Drive sync paused: large deletion detected — review and confirm
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                The last sync would remove {pendingRemovals.length} document
                {pendingRemovals.length === 1 ? "" : "s"} — more than 40% of
                this course&apos;s library. Nothing has been deleted. Additions
                and edits still applied.
              </p>
              {pendingRemovals.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-[13px] text-foreground">
                  {pendingRemovals.slice(0, 5).map((r) => (
                    <li key={r.documentId} className="truncate">
                      • {r.title}
                    </li>
                  ))}
                  {pendingRemovals.length > 5 && (
                    <li className="text-muted-foreground">
                      …and {pendingRemovals.length - 5} more
                    </li>
                  )}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => resolvePaused("confirm")}
                  disabled={resolving}
                  className="rounded-lg bg-destructive px-3.5 py-2 text-[13px] font-semibold text-destructive-foreground disabled:opacity-60"
                >
                  Confirm removals
                </button>
                <button
                  onClick={() => resolvePaused("dismiss")}
                  disabled={resolving}
                  className="rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-foreground disabled:opacity-60"
                >
                  Keep documents
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg",
              state?.enabled
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
            )}
          >
            <FolderSync size={16} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                Drive sync
              </span>
              {!state && (
                <span className="text-[13px] text-muted-foreground">
                  not connected
                </span>
              )}
              {state && !state.enabled && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  Off
                </span>
              )}
              {running && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                  <RefreshCw size={10} className="animate-spin" aria-hidden />
                  Syncing
                </span>
              )}
              {paused && (
                <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">
                  Paused for review
                </span>
              )}
              {state?.enabled && !running && !paused && state.lastResult && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    state.lastResult === "success"
                      ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400"
                      : "bg-destructive/10 text-destructive"
                  )}
                >
                  {state.lastResult === "success" ? "Synced" : "Sync error"}
                </span>
              )}
              {state?.folderId && (
                <a
                  href={`https://drive.google.com/drive/folders/${state.folderId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] text-primary hover:underline"
                >
                  Open folder <ExternalLink size={11} aria-hidden />
                </a>
              )}
            </div>
            <div className="mt-0.5 truncate text-[12px] text-muted-foreground">
              {!state
                ? "Connect a Drive folder to keep the knowledge base in step with your course documents."
                : state.lastError
                  ? state.lastError
                  : state.lastSyncAt
                    ? `Checked ${formatDistanceToNow(state.lastSyncAt, { addSuffix: true })}${
                        statParts.length > 0
                          ? ` · ${statParts.join(", ")}`
                          : " · no changes"
                      }`
                    : state.enabled
                      ? "Waiting for the first sync — every 15 minutes, or run one now."
                      : "Sync is turned off — documents stay as they are."}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {state?.enabled && (
            <button
              onClick={requestSync}
              disabled={requesting || running || paused}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-foreground transition-colors hover:border-primary/40 disabled:opacity-50"
            >
              <RefreshCw
                size={14}
                className={running ? "animate-spin" : undefined}
                aria-hidden
              />
              Sync now
            </button>
          )}
          {state ? (
            <button
              onClick={openConfig}
              aria-label="Drive sync settings"
              className="rounded-lg border border-border bg-card p-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <Settings2 size={15} aria-hidden />
            </button>
          ) : (
            <button
              onClick={openConfig}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-[13px] font-semibold text-primary-foreground"
            >
              <FolderSync size={14} aria-hidden /> Connect folder
            </button>
          )}
        </div>
      </div>

      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Drive sync settings</DialogTitle>
            <DialogDescription>
              Documents in the linked folder are synced automatically every 15
              minutes — additions, edits, renames, and removals all flow into
              the knowledge base.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-1">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="drive-folder">Drive folder ID or URL</Label>
              <Input
                id="drive-folder"
                value={folderDraft}
                onChange={(e) => setFolderDraft(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/…"
              />
              <p className="text-[12px] text-muted-foreground">
                Share the folder with the sync service account (Viewer) so it
                can read the files.
              </p>
            </div>
            <label className="flex items-center gap-2.5 text-sm text-foreground">
              <input
                type="checkbox"
                checked={enabledDraft}
                onChange={(e) => setEnabledDraft(e.target.checked)}
                className="h-[15px] w-[15px] cursor-pointer"
                style={{ accentColor: "var(--primary)" }}
              />
              Enable continuous sync
            </label>
          </div>
          <DialogFooter>
            <button
              onClick={() => setConfigOpen(false)}
              className="rounded-lg border border-border bg-card px-4 py-2 text-[13px] font-semibold text-foreground"
            >
              Cancel
            </button>
            <button
              onClick={saveConfig}
              disabled={saving || (enabledDraft && !folderDraft.trim())}
              className="rounded-lg bg-primary px-4 py-2 text-[13px] font-semibold text-primary-foreground disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
