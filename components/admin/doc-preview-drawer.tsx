"use client";

import { useQuery } from "convex/react";
import dynamic from "next/dynamic";
import { Download, FileText, RefreshCw, Trash2, X } from "lucide-react";
import { format } from "date-fns";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { colorsForType, type TypeColor } from "@/lib/doc-type-colors";

const PdfThumbnail = dynamic(
  () => import("@/components/chat/pdf-thumbnail"),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
        Loading preview…
      </div>
    ),
  }
);

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  ready: { bg: "#F0FDF4", text: "#15803D" },
  processing: { bg: "#FFFBEB", text: "#B45309" },
  uploading: { bg: "#FFFBEB", text: "#B45309" },
  error: { bg: "#FFF1F2", text: "#BE123C" },
};

function formatBytes(n: number | undefined): string {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function FullDocPreview({
  doc,
  storageUrl,
}: {
  doc: Doc<"documents">;
  storageUrl: string | null | undefined;
}) {
  const isPdf =
    doc.mimeType === "application/pdf" || doc.fileType === "pdf";
  const showPdf = !!storageUrl && isPdf;

  return (
    <div className="flex justify-center">
      <div className="w-[300px] overflow-hidden rounded-[10px] border border-border bg-white shadow-[0_4px_20px_rgba(0,0,0,0.1)]">
        <div className="flex min-h-[200px] items-center justify-center bg-gray-50">
          {showPdf ? (
            <PdfThumbnail url={storageUrl!} pageNumber={1} width={300} />
          ) : (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-muted-foreground">
              <FileText size={28} aria-hidden />
              <p className="text-xs">
                {storageUrl
                  ? "No preview for this format — download to view."
                  : "Preview unavailable."}
              </p>
            </div>
          )}
        </div>
        <div className="flex justify-between border-t border-gray-100 bg-gray-50 px-2.5 py-1">
          <span className="truncate font-mono text-[9px] text-gray-400">
            {doc.fileName}
          </span>
          <span className="ml-2 shrink-0 font-mono text-[9px] text-gray-400">
            p.1 · {formatBytes(doc.fileSizeBytes)}
          </span>
        </div>
      </div>
    </div>
  );
}

interface DocPreviewDrawerProps {
  document: Doc<"documents"> | null;
  customColors?: Record<string, TypeColor>;
  onClose: () => void;
  onReindex: (doc: Doc<"documents">) => void;
  onDelete: (doc: Doc<"documents">) => void;
  sampleChunk?: string;
}

export function DocPreviewDrawer({
  document,
  customColors,
  onClose,
  onReindex,
  onDelete,
  sampleChunk,
}: DocPreviewDrawerProps) {
  const downloadUrl = useQuery(
    api.documents.getStorageUrl,
    document ? { documentId: document._id } : "skip"
  );

  if (!document) return null;

  const color = colorsForType(document.category, customColors);
  const tagColor = color;
  const statusColor =
    STATUS_COLORS[document.status] ?? STATUS_COLORS.processing;

  const metadataItems: Array<{ label: string; value: string; mono?: boolean }> =
    [
      {
        label: "File Size",
        value: formatBytes(document.fileSizeBytes),
        mono: true,
      },
      {
        label: "Uploaded",
        value: format(document.uploadedAt, "MMM d, yyyy"),
      },
      {
        label: "Chunks Indexed",
        value: document.chunkCount > 0 ? `${document.chunkCount} chunks` : "—",
        mono: true,
      },
      {
        label: "Format",
        value: document.fileType.toUpperCase(),
      },
    ];

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div className="flex-1 bg-black/30" />
      <div
        className="animate-slide-in-right flex w-[460px] flex-col overflow-hidden border-l border-border bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-border px-5 py-[18px]">
          <div className="min-w-0 flex-1">
            <div className="mb-2 text-[15px] font-bold leading-[1.4] text-foreground">
              {document.title}
            </div>
            <div className="flex flex-wrap gap-2">
              {document.category && (
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{ background: tagColor.bg, color: tagColor.text }}
                >
                  {document.category}
                </span>
              )}
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ background: statusColor.bg, color: statusColor.text }}
              >
                <span
                  className="h-[5px] w-[5px] rounded-full"
                  style={{ background: "currentColor" }}
                />
                {document.status.charAt(0).toUpperCase() +
                  document.status.slice(1)}
              </span>
              <span className="py-0.5 text-[11px] text-muted-foreground">
                v{document.version}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 p-1 text-muted-foreground"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-[22px] overflow-y-auto p-6">
          <FullDocPreview doc={document} storageUrl={downloadUrl} />

          <div className="grid grid-cols-2 gap-2.5">
            {metadataItems.map(({ label, value, mono }) => (
              <div
                key={label}
                className="rounded-lg border border-border bg-[#F9F7FC] px-3.5 py-2.5"
              >
                <div className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.05em] text-muted-foreground">
                  {label}
                </div>
                <div
                  className={`text-sm font-semibold text-foreground ${mono ? "font-mono" : ""}`}
                >
                  {value}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-[10px] border border-border bg-[#F9F7FC] px-4 py-3.5">
            <div className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Sample Indexed Chunk
            </div>
            <div
              className="rounded-lg px-3.5 py-2.5 text-[13px] leading-[1.65] text-foreground"
              style={{
                background: color.light,
                borderLeft: `3px solid ${color.accent}`,
              }}
            >
              {sampleChunk ??
                document.extractedTextPreview ??
                "No preview available — upload a document with extracted text to see a sample chunk here."}
            </div>
          </div>
        </div>

        <div className="flex gap-2 border-t border-border px-5 py-3.5">
          <button
            onClick={() => onReindex(document)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2.5 text-[13px] font-semibold text-white"
          >
            <RefreshCw size={14} /> Re-index
          </button>
          <a
            href={downloadUrl ?? undefined}
            download={document.fileName}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!downloadUrl}
            className={`flex items-center gap-1.5 rounded-lg border border-border bg-white px-4 py-2.5 text-[13px] text-foreground ${
              downloadUrl ? "" : "pointer-events-none opacity-50"
            }`}
          >
            <Download size={14} /> Download
          </a>
          <button
            onClick={() => onDelete(document)}
            className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-600"
            aria-label="Delete"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
