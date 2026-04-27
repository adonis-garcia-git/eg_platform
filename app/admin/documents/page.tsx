"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { Doc } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DocumentTable } from "@/components/admin/document-table";
import { DocumentUploadDialog } from "@/components/admin/document-upload-dialog";
import { DeleteDocumentDialog } from "@/components/admin/delete-document-dialog";
import { DocumentPreviewSheet } from "@/components/admin/document-preview-sheet";

export default function DocumentsPage() {
  const course = useQuery(api.courses.getActive);
  const documents = useQuery(
    api.documents.list,
    course ? { courseId: course._id } : "skip"
  );
  const retryProcessing = useMutation(api.documents.retryProcessing);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteDoc, setDeleteDoc] = useState<Doc<"documents"> | null>(null);
  const [previewDoc, setPreviewDoc] = useState<Doc<"documents"> | null>(null);

  async function handleRetry(doc: Doc<"documents">) {
    try {
      await retryProcessing({ documentId: doc._id });
      toast.success(`Reprocessing "${doc.title}"`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to retry processing"
      );
    }
  }

  // Loading state
  if (course === undefined) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-9 w-36" />
        </div>
        <DocumentTable
          documents={undefined}
          onDeleteRequest={() => {}}
          onPreviewRequest={() => {}}
          onRetryRequest={() => {}}
        />
      </div>
    );
  }

  // No active course
  if (course === null) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="text-lg font-medium">No Active Course</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Create an active course in the Convex dashboard to start uploading
          documents.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Documents</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Manage course documents for AI-powered Q&A.
          </p>
        </div>
        <Button onClick={() => setUploadOpen(true)}>
          <Plus />
          Upload Document
        </Button>
      </div>

      <DocumentTable
        documents={documents}
        onDeleteRequest={(doc) => setDeleteDoc(doc)}
        onPreviewRequest={(doc) => setPreviewDoc(doc)}
        onRetryRequest={handleRetry}
      />

      <DocumentUploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        courseId={course._id}
      />

      <DeleteDocumentDialog
        document={deleteDoc}
        open={deleteDoc !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteDoc(null);
        }}
      />

      <DocumentPreviewSheet
        document={previewDoc}
        open={previewDoc !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null);
        }}
      />
    </div>
  );
}
