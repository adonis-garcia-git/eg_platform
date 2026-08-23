"use client";

import { useEffect, useRef, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import {
  Eye,
  ExternalLink,
  FileText,
  FolderSync,
  Pencil,
  Trash2,
} from "lucide-react";
import type { Doc } from "@/convex/_generated/dataModel";
import { Skeleton } from "@/components/ui/skeleton";
import { DocTypeIcon } from "@/components/admin/doc-type-icon";
import { colorsForType, type TypeColor } from "@/lib/doc-type-colors";
import { cn } from "@/lib/utils";

const STATUS_COLORS: Record<string, { className: string; label: string }> =
  {
    ready: {
      className:
        "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400",
      label: "Indexed",
    },
    processing: {
      className:
        "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
      label: "Processing",
    },
    uploading: {
      className:
        "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
      label: "Uploading",
    },
    error: {
      className:
        "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400",
      label: "Error",
    },
  };

interface DocumentTableProps {
  documents: Doc<"documents">[] | undefined;
  selected: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleAll: () => void;
  customColors?: Record<string, TypeColor>;
  onPreviewRequest: (doc: Doc<"documents">) => void;
  onDeleteRequest: (doc: Doc<"documents">) => void;
  onRename: (doc: Doc<"documents">, title: string) => Promise<void>;
  /** When continuous Drive sync is on, drive-linked docs become read-only. */
  driveSyncEnabled?: boolean;
}

export function isDriveManaged(
  doc: Doc<"documents">,
  driveSyncEnabled: boolean | undefined
): boolean {
  return !!driveSyncEnabled && !!doc.driveFileId;
}

/** Small provenance chip; title carries the last-synced time. */
function DriveBadge({ doc }: { doc: Doc<"documents"> }) {
  const syncedNote = doc.lastSyncedAt
    ? `Managed by Drive · synced ${formatDistanceToNow(doc.lastSyncedAt, { addSuffix: true })}`
    : "Managed by Drive";
  return (
    <span
      title={syncedNote}
      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary"
    >
      <FolderSync size={10} aria-hidden />
      Drive
    </span>
  );
}

/** Document title with a hover pencil that switches to inline editing. */
function TitleCell({
  doc,
  onPreview,
  onRename,
  driveManaged,
}: {
  doc: Doc<"documents">;
  onPreview: () => void;
  onRename: (title: string) => Promise<void>;
  driveManaged: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(doc.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  async function commit() {
    setEditing(false);
    const next = draft.trim();
    if (!next || next === doc.title) {
      setDraft(doc.title);
      return;
    }
    try {
      await onRename(next);
    } catch {
      setDraft(doc.title);
    }
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setDraft(doc.title);
            setEditing(false);
          }
        }}
        maxLength={160}
        className="w-full rounded-md border border-primary/25 bg-card px-2 py-1 text-[13px] font-medium text-foreground outline-none focus-visible:border-primary"
      />
    );
  }

  return (
    <div className="group/title flex min-w-0 items-center gap-1.5">
      <button
        onClick={onPreview}
        className="truncate text-left text-[13px] font-medium text-foreground hover:text-primary"
      >
        {doc.title}
      </button>
      {driveManaged ? (
        <DriveBadge doc={doc} />
      ) : (
        <button
          onClick={() => {
            setDraft(doc.title);
            setEditing(true);
          }}
          aria-label={`Rename ${doc.title}`}
          className="shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-primary group-hover/title:opacity-100 focus-visible:opacity-100"
        >
          <Pencil size={13} />
        </button>
      )}
    </div>
  );
}

export function DocumentTable({
  documents,
  selected,
  onToggleSelect,
  onToggleAll,
  customColors,
  onPreviewRequest,
  onDeleteRequest,
  onRename,
  driveSyncEnabled,
}: DocumentTableProps) {
  if (documents === undefined) {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="space-y-2 p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-16 text-center">
        <FileText className="mb-4 size-12 text-muted-foreground" />
        <h3 className="text-lg font-bold">No documents yet</h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Upload course documents to enable AI-powered Q&amp;A.
        </p>
      </div>
    );
  }

  const selectable = documents.filter(
    (d) => !isDriveManaged(d, driveSyncEnabled)
  );
  const allSelected =
    selectable.length > 0 && selectable.every((d) => selected.has(d._id));

  return (
    <div className="scroll-shadow-x rounded-xl border border-border bg-card">
      <table className="w-full min-w-[720px] border-collapse">
        <thead>
          <tr className="bg-muted/60">
            <th className="w-10 border-b border-border py-2.5 pl-[18px] pr-3.5">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onToggleAll}
                className="h-[15px] w-[15px] cursor-pointer"
                style={{ accentColor: "var(--primary)" }}
              />
            </th>
            {["", "Document", "Type", "Chunks", "Uploaded", "Status", ""].map(
              (h, i) => (
                <th
                  key={i}
                  className="border-b border-border px-3.5 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground"
                >
                  {h}
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody>
          {documents.map((doc, i) => {
            const isSelected = selected.has(doc._id);
            const driveManaged = isDriveManaged(doc, driveSyncEnabled);
            const tc = colorsForType(doc.category, customColors);
            const sc =
              STATUS_COLORS[doc.status] ?? STATUS_COLORS.processing;
            return (
              <tr
                key={doc._id}
                className={cn(
                  "transition-colors",
                  i < documents.length - 1 && "border-b border-border/40",
                  isSelected ? "bg-accent" : "hover:bg-muted/50"
                )}
              >
                <td className="py-2.5 pl-[18px] pr-3.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    disabled={driveManaged}
                    onChange={() => onToggleSelect(doc._id)}
                    title={
                      driveManaged
                        ? "Managed by Drive — not editable here"
                        : undefined
                    }
                    className={cn(
                      "h-[15px] w-[15px]",
                      driveManaged
                        ? "cursor-not-allowed opacity-40"
                        : "cursor-pointer"
                    )}
                    style={{ accentColor: "var(--primary)" }}
                  />
                </td>
                <td className="w-12 px-3.5 py-2.5">
                  <DocTypeIcon
                    type={doc.category}
                    customColors={customColors}
                    onClick={() => onPreviewRequest(doc)}
                  />
                </td>
                <td className="max-w-[280px] px-3.5 py-2.5">
                  <TitleCell
                    doc={doc}
                    onPreview={() => onPreviewRequest(doc)}
                    onRename={(title) => onRename(doc, title)}
                    driveManaged={driveManaged}
                  />
                </td>
                <td className="px-3.5 py-2.5">
                  {doc.category ? (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{ background: tc.bg, color: tc.text }}
                    >
                      {doc.category}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-3.5 py-2.5 font-mono text-[13px] text-muted-foreground">
                  {doc.chunkCount > 0 ? doc.chunkCount : "—"}
                </td>
                <td
                  className="whitespace-nowrap px-3.5 py-2.5 text-[13px] text-muted-foreground"
                  title={format(doc.uploadedAt, "PPpp")}
                >
                  {formatDistanceToNow(doc.uploadedAt, { addSuffix: true })}
                </td>
                <td className="px-3.5 py-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      sc.className
                    )}
                  >
                    <span
                      className="h-[5px] w-[5px] rounded-full"
                      style={{ background: "currentColor" }}
                    />
                    {sc.label}
                  </span>
                </td>
                <td className="px-3.5 py-2.5">
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onPreviewRequest(doc)}
                      className="rounded-md border border-border bg-card px-2 py-1 text-muted-foreground hover:text-foreground"
                      aria-label="Preview"
                    >
                      <Eye size={14} />
                    </button>
                    {driveManaged ? (
                      <a
                        href={doc.driveWebViewLink ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Managed by Drive — edit or delete it in the Drive folder"
                        aria-label={`Open ${doc.title} in Google Drive`}
                        className={cn(
                          "rounded-md border border-border bg-card px-2 py-1 text-muted-foreground hover:text-primary",
                          !doc.driveWebViewLink &&
                            "pointer-events-none opacity-40"
                        )}
                      >
                        <ExternalLink size={14} />
                      </a>
                    ) : (
                      <button
                        onClick={() => onDeleteRequest(doc)}
                        className="rounded-md border border-border bg-card px-2 py-1 text-muted-foreground hover:text-red-600 dark:hover:text-red-400"
                        aria-label="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
