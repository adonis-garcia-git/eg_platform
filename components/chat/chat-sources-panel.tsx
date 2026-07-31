"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ChevronRight, ExternalLink, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/lib/use-is-mobile";
import { cleanDocumentTitle, cleanSnippet } from "@/lib/display-hygiene";
import type { SourceBadgeData } from "@/components/ui/source-badge";
import { useResizablePanel, ResizeHandle } from "@/components/ui/resizable-panel";

const PdfThumbnail = dynamic(() => import("./pdf-thumbnail"), {
  ssr: false,
  loading: () => <div className="skeleton-shimmer h-full w-full" />,
});

interface ChatSourcesPanelProps {
  sources: SourceBadgeData[];
  open: boolean;
  onClose: () => void;
  /**
   * While the answer is still generating/verifying the panel holds the
   * retrieved (provisional) set. `settling` true means those sources are not
   * final yet — the header stays neutral ("Reading sources…") and no count is
   * shown, so the number never ticks down. When it flips false the list
   * crossfades to the final cited set and the header shows that stable count.
   */
  settling?: boolean;
}

/** Header text + the sources list, shared between the sheet and side panel. */
function SourcesHeaderText({
  count,
  settling,
}: {
  count: number;
  settling: boolean;
}) {
  if (settling) {
    return <p className="text-[11px] text-muted-foreground">Reading sources…</p>;
  }
  const label =
    count === 0
      ? "No sources cited"
      : `${count} document${count === 1 ? "" : "s"} cited in latest answer`;
  return <p className="text-[11px] text-muted-foreground">{label}</p>;
}

function SourcesList({
  sources,
  settling,
}: {
  sources: SourceBadgeData[];
  settling: boolean;
}) {
  return (
    <div
      // Two phases only: while provisional the retrieved set is shown quietly
      // (dimmed); on settle the container remounts so the final cited set
      // fades in as one calm crossfade — never a per-card "vanish".
      key={settling ? "provisional" : "final"}
      className={cn(
        "flex-1 space-y-4 overflow-y-auto px-4 py-4",
        settling ? "opacity-60" : "animate-fade-in"
      )}
    >
      {sources.map((source, idx) => (
        <SourceCard key={`${source.documentId}-${idx}`} source={source} />
      ))}
    </div>
  );
}

export function ChatSourcesPanel({
  sources,
  open,
  onClose,
  settling = false,
}: ChatSourcesPanelProps) {
  const isMobile = useIsMobile();
  const { width, dragging, onHandlePointerDown } = useResizablePanel({
    storageKey: "eg:sources-panel-width",
    defaultWidth: 380,
    minWidth: 300,
    maxWidth: 560,
    side: "left",
  });

  return (
    <>
      {/* Below md: bottom sheet — the side panel would swallow the viewport. */}
      <Sheet
        open={open && isMobile}
        onOpenChange={(v) => {
          if (!v) onClose();
        }}
      >
        <SheetContent
          side="bottom"
          className="max-h-[75vh] gap-0 rounded-t-2xl p-0"
        >
          <SheetHeader className="border-b border-border px-5 py-4">
            <SheetTitle className="text-sm font-semibold text-foreground">
              Sources
            </SheetTitle>
            <SourcesHeaderText count={sources.length} settling={settling} />
          </SheetHeader>
          <SourcesList sources={sources} settling={settling} />
        </SheetContent>
      </Sheet>

      {/* md and up: in-flow side panel. Width snaps (single reflow); the
          slide is transform-based so open/close never re-wraps the prose
          mid-animation. Drag the left edge to resize (persisted, lg only). */}
      <aside
        className={cn(
          "relative hidden h-full shrink-0 overflow-hidden border-border bg-muted md:block",
          open ? "border-l" : ""
        )}
        style={{ width: open ? width : 0 }}
        aria-hidden={!open}
      >
        <div
          className={cn(
            "flex h-full flex-col transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none",
            open ? "translate-x-0 opacity-100" : "translate-x-full opacity-0"
          )}
          style={{ width }}
        >
          <header className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Sources</h3>
              <SourcesHeaderText count={sources.length} settling={settling} />
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="Close sources panel"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </header>

          <SourcesList sources={sources} settling={settling} />
        </div>

        {open && (
          <ResizeHandle
            side="left"
            dragging={dragging}
            onPointerDown={onHandlePointerDown}
            ariaLabel="Resize sources panel"
            className="left-0"
          />
        )}
      </aside>
    </>
  );
}

function SourceCard({ source }: { source: SourceBadgeData }) {
  const [thumbLoaded, setThumbLoaded] = useState(false);
  const driveThumbnailUrl = source.driveFileId
    ? `https://drive.google.com/thumbnail?id=${source.driveFileId}&sz=w800`
    : null;
  const isPdf =
    source.mimeType === "application/pdf" || source.mimeType === undefined;
  const openLink = source.driveWebViewLink ?? source.storageUrl ?? null;

  const handleOpen = () => {
    if (!openLink) return;
    window.open(openLink, "_blank", "noopener,noreferrer");
  };

  return (
    <button
      type="button"
      onClick={handleOpen}
      disabled={!openLink}
      className={cn(
        "group flex w-full flex-col overflow-hidden rounded-xl border border-border bg-card text-left shadow-sm",
        openLink ? "elev-raise cursor-pointer" : "cursor-default"
      )}
    >
      {/* Fixed 16:9 crop that always spans the card's full width. Every
          preview branch is absolutely positioned so a tall PDF page or
          portrait slide can never stretch the card — the box height is the
          aspect ratio, and the image fills it (cropping from the top, the
          meaningful part of a page/slide) with no letterboxing or dead space. */}
      <div className="relative aspect-video w-full overflow-hidden border-b border-border bg-muted/30">
        {driveThumbnailUrl ? (
          <>
            {!thumbLoaded && (
              <div className="skeleton-shimmer absolute inset-0" />
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={driveThumbnailUrl}
              alt={source.documentTitle}
              referrerPolicy="no-referrer"
              onLoad={() => setThumbLoaded(true)}
              className={cn(
                "absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300 motion-reduce:transition-none",
                thumbLoaded ? "opacity-100" : "opacity-0"
              )}
            />
          </>
        ) : isPdf && source.storageUrl ? (
          // The rendered page canvas is forced to the container's full width
          // (any panel width) and its overflow is clipped, so a portrait page
          // fills the crop from the top instead of ballooning the card.
          <div className="absolute inset-0 overflow-hidden [&_.react-pdf__Page]:!w-full [&_canvas]:!h-auto [&_canvas]:!w-full">
            <PdfThumbnail url={source.storageUrl} pageNumber={1} width={600} />
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-4 text-muted-foreground">
            <FileText size={24} aria-hidden />
            <p className="text-[11px]">No preview</p>
          </div>
        )}
        {source.page !== undefined && (
          <span className="absolute bottom-2 right-2 rounded-md bg-foreground/75 px-1.5 py-0.5 text-[10px] font-semibold text-background">
            p. {source.page}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 px-3.5 py-3">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
            {cleanDocumentTitle(source.documentTitle)}
          </p>
          {openLink && (
            <ExternalLink
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
              aria-hidden
            />
          )}
        </div>
        {source.page !== undefined && (
          <p className="text-[11px] text-muted-foreground">
            Cited on page {source.page}
          </p>
        )}
        {source.snippet && (
          <p className="mt-1 line-clamp-2 text-[11px] italic leading-snug text-muted-foreground">
            “{cleanSnippet(source.snippet)}”
          </p>
        )}
      </div>
    </button>
  );
}
