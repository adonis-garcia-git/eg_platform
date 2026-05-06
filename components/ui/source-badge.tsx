"use client";

import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SourceBadgeData {
  documentId: string;
  documentTitle: string;
  page?: number;
  snippet?: string;
  driveWebViewLink?: string;
  driveFileId?: string;
  mimeType?: string;
  storageUrl?: string;
}

interface SourceBadgeProps extends SourceBadgeData {
  active?: boolean;
  onClick?: () => void;
}

export function SourceBadge({
  documentTitle,
  page,
  active,
  onClick,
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
      <FileText size={11} />
      <span className="max-w-[200px] truncate">{documentTitle}</span>
      {page !== undefined && (
        <span className="opacity-60">p.{page}</span>
      )}
    </button>
  );
}
