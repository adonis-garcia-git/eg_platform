"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { ExternalLink, FileText, ImageOff } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
  SheetClose,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { cleanDocumentTitle, cleanSnippet } from "@/lib/display-hygiene";
import type { SourceBadgeData } from "@/components/ui/source-badge";

const PdfThumbnail = dynamic(() => import("./pdf-thumbnail"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center py-16 text-muted-foreground">
      <span className="text-sm">Loading preview…</span>
    </div>
  ),
});

const SNIPPET_MAX = 280;

interface SourceDrawerProps {
  source: SourceBadgeData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SourceDrawer({ source, open, onOpenChange }: SourceDrawerProps) {
  const [imageFailed, setImageFailed] = useState(false);

  // Reset image error state when the source changes.
  useEffect(() => {
    setImageFailed(false);
  }, [source?.documentId, source?.driveFileId]);

  const driveFileId = source?.driveFileId;
  const driveThumbnailUrl = driveFileId
    ? `https://drive.google.com/thumbnail?id=${driveFileId}&sz=w1200`
    : null;
  const storageUrl = source?.storageUrl;
  const isImageStorage =
    !!storageUrl && (source?.mimeType?.startsWith("image/") ?? false);
  const isPdfStorage =
    !isImageStorage &&
    !!storageUrl &&
    (source?.mimeType === "application/pdf" ||
      source?.mimeType === undefined);
  const openLink = source?.driveWebViewLink ?? storageUrl ?? null;
  const snippet = source?.snippet
    ? cleanSnippet(source.snippet, SNIPPET_MAX)
    : null;
  const displayTitle = source
    ? cleanDocumentTitle(source.documentTitle)
    : undefined;

  const handleOpenDocument = () => {
    if (!openLink) return;
    window.open(openLink, "_blank", "noopener,noreferrer");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-[480px]"
      >
        <SheetHeader className="border-b border-border px-6 py-4">
          <SheetTitle
            className="line-clamp-2 text-base font-semibold text-foreground"
            title={displayTitle}
          >
            {displayTitle ?? "Source"}
          </SheetTitle>
          {source?.page !== undefined ? (
            <SheetDescription className="text-xs text-muted-foreground">
              Page {source.page}
            </SheetDescription>
          ) : (
            <SheetDescription className="sr-only">
              Source document preview
            </SheetDescription>
          )}
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Thumbnail */}
          <div
            className={cn(
              "relative flex w-full items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 shadow-sm",
              "focus-within:ring-2 focus-within:ring-primary"
            )}
            style={{ maxHeight: "60vh" }}
          >
            {driveThumbnailUrl && !imageFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={driveThumbnailUrl}
                alt={source?.documentTitle ?? "Source preview"}
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="max-h-[60vh] w-full object-contain"
              />
            ) : isImageStorage && storageUrl && !imageFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={storageUrl}
                alt={source?.documentTitle ?? "Source diagram"}
                onError={() => setImageFailed(true)}
                className="max-h-[60vh] w-full object-contain"
              />
            ) : isPdfStorage && storageUrl ? (
              <div className="max-h-[60vh] w-full overflow-hidden">
                <PdfThumbnail
                  url={storageUrl}
                  pageNumber={source?.page ?? 1}
                  width={440}
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
                {driveThumbnailUrl ? (
                  <ImageOff size={32} aria-hidden />
                ) : (
                  <FileText size={32} aria-hidden />
                )}
                <p className="text-sm">
                  {driveThumbnailUrl
                    ? "Preview unavailable"
                    : "No preview available — open the document to view"}
                </p>
              </div>
            )}
          </div>

          {/* Cited snippet */}
          {snippet && (
            <blockquote className="mt-5 line-clamp-2 rounded-lg bg-primary/5 px-4 py-3 text-sm italic text-muted-foreground">
              {snippet}
            </blockquote>
          )}
        </div>

        <SheetFooter className="flex-row gap-2 border-t border-border px-6 py-4 sm:justify-end">
          <SheetClose asChild>
            <Button type="button" variant="ghost" size="sm">
              Close
            </Button>
          </SheetClose>
          <Button
            type="button"
            size="sm"
            onClick={handleOpenDocument}
            disabled={!openLink}
            className="bg-primary text-white hover:bg-primary/90"
          >
            <ExternalLink className="mr-1.5 h-4 w-4" aria-hidden />
            Open document
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
