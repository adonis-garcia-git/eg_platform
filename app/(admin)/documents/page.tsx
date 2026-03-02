"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { Plus } from "lucide-react";
import type { Doc } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DocumentTable } from "@/components/admin/document-table";
import { DocumentUploadDialog } from "@/components/admin/document-upload-dialog";
import { DeleteDocumentDialog } from "@/components/admin/delete-document-dialog";

export default function DocumentsPage() {
  const course = useQuery(api.courses.getActive);
  const documents = useQuery(
    api.documents.list,
    course ? { courseId: course._id } : "skip"
  );

  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteDoc, setDeleteDoc] = useState<Doc<"documents"> | null>(null);

  // Loading state
  if (course === undefined) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-9 w-36" />
        </div>
        <DocumentTable documents={undefined} onDeleteRequest={() => {}} />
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
    </div>
  );
}
