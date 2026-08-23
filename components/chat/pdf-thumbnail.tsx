"use client";

import { useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { ImageOff, Loader2 } from "lucide-react";

// Worker is fetched from unpkg, matching the bundled pdfjs version.
if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
}

interface PdfThumbnailProps {
  url: string;
  pageNumber?: number;
  width?: number;
}

export default function PdfThumbnail({
  url,
  pageNumber = 1,
  width = 440,
}: PdfThumbnailProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
        <ImageOff size={32} aria-hidden />
        <p className="text-sm">Preview unavailable</p>
      </div>
    );
  }

  return (
    <Document
      file={url}
      onLoadError={() => setFailed(true)}
      loading={
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      }
      error={null}
    >
      <Page
        pageNumber={pageNumber}
        width={width}
        renderTextLayer={false}
        renderAnnotationLayer={false}
        onRenderError={() => setFailed(true)}
      />
    </Document>
  );
}
