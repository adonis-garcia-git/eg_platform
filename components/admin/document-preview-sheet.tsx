"use client";

import type { Doc } from "@/convex/_generated/dataModel";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface DocumentPreviewSheetProps {
  document: Doc<"documents"> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DocumentPreviewSheet({
  document,
  open,
  onOpenChange,
}: DocumentPreviewSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{document?.title ?? "Document preview"}</SheetTitle>
          <SheetDescription>
            First 2,000 characters of the extracted text. Use this to confirm
            the file was parsed correctly before relying on it for retrieval.
          </SheetDescription>
        </SheetHeader>

        {document ? (
          <div className="px-4 pb-6 space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium capitalize">{document.status}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Chunks</dt>
                <dd className="font-medium">{document.chunkCount}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Extracted chars</dt>
                <dd className="font-medium">
                  {document.extractedCharCount?.toLocaleString() ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">File type</dt>
                <dd className="font-medium">{document.fileType}</dd>
              </div>
            </dl>

            {document.errorMessage ? (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200">
                <p className="font-medium">Last error</p>
                <p className="mt-1">{document.errorMessage}</p>
              </div>
            ) : null}

            {document.extractedTextPreview ? (
              <pre className="bg-muted rounded-md p-3 text-xs whitespace-pre-wrap break-words max-h-[60vh] overflow-y-auto">
                {document.extractedTextPreview}
              </pre>
            ) : (
              <p className="text-muted-foreground text-sm italic">
                No extracted text yet — processing may not have reached the
                extraction step. Try Retry processing.
              </p>
            )}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
