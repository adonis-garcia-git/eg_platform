"use client";

import { AlertTriangle, Check, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { cleanDocumentTitle } from "@/lib/display-hygiene";

export interface SourceBadgeData {
  documentId: string;
  documentTitle: string;
  page?: number;
  snippet?: string;
  driveWebViewLink?: string;
  driveFileId?: string;
  mimeType?: string;
  storageUrl?: string;
  // Citation verifier (Phase 2): 1-based number matching the inline [n]
  // marker, and whether the citation's claim was supported by the source.
  index?: number;
  verified?: boolean;
  // Multimodal ingestion (Phase 3): "diagram" for image-derived chunks.
  mediaType?: string;
}

interface SourceBadgeProps extends SourceBadgeData {
  active?: boolean;
  onClick?: () => void;
  /** Number of citations of this document — renders a ×N badge when > 1. */
  count?: number;
}

export function SourceBadge({
  documentTitle,
  page,
  index,
  verified,
  active,
  onClick,
  count,
}: SourceBadgeProps) {
  const interactive = typeof onClick === "function";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!interactive}
      aria-disabled={!interactive}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold transition-all",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
        active
          ? "border-violet-500 bg-violet-100 text-violet-700"
          : "border-violet-200 bg-violet-50 text-violet-700",
        interactive
          ? "cursor-pointer hover:border-violet-400 hover:bg-violet-100"
          : "cursor-default"
      )}
    >
      {index !== undefined ? (
        <span className="font-semibold">[{index}]</span>
      ) : (
        <FileText size={11} />
      )}
      <span className="max-w-[200px] truncate">
        {cleanDocumentTitle(documentTitle)}
      </span>
      {count !== undefined && count > 1 && (
        <span className="rounded-full bg-violet-200/70 px-1 text-[10px] font-semibold">
          ×{count}
        </span>
      )}
      {page !== undefined && <span className="opacity-60">p.{page}</span>}
      {verified === true && (
        <Check size={11} className="text-emerald-600" aria-label="verified" />
      )}
      {verified === false && (
        <AlertTriangle
          size={11}
          className="text-amber-600"
          aria-label="unverified"
        />
      )}
    </button>
  );
}
