"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import type { Doc } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { AdminHeader } from "@/components/admin/admin-header";
import { BulkActionBar } from "@/components/admin/bulk-action-bar";
import { BulkDeleteDialog } from "@/components/admin/bulk-delete-dialog";
import { DocPreviewDrawer } from "@/components/admin/doc-preview-drawer";
import { DocumentTable, isDriveManaged } from "@/components/admin/document-table";
import { DriveSyncStrip } from "@/components/admin/drive-sync-strip";
import { DocumentUploadDialog } from "@/components/admin/document-upload-dialog";
import { DeleteDocumentDialog } from "@/components/admin/delete-document-dialog";
import { NewCategoryModal } from "@/components/admin/new-category-modal";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEFAULT_TYPE_COLORS,
  buildCustomTypeColor,
  type TypeColor,
} from "@/lib/doc-type-colors";
import { cn } from "@/lib/utils";

export default function DocumentsPage() {
  const course = useQuery(api.courses.getActive);
  const documents = useQuery(
    api.documents.list,
    course ? { courseId: course._id } : "skip"
  );
  const customCategories = useQuery(
    api.documentCategories.list,
    course ? { courseId: course._id } : "skip"
  );
  const driveSyncState = useQuery(
    api.driveSyncState.getForCourse,
    course ? { courseId: course._id } : "skip"
  );
  const driveSyncEnabled = driveSyncState?.enabled ?? false;

  const retryProcessing = useMutation(api.documents.retryProcessing);
  const renameMutation = useMutation(api.documents.rename);
  const setCategoryMutation = useMutation(api.documents.setCategory);
  const addCategoryMutation = useMutation(api.documentCategories.add);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteDoc, setDeleteDoc] = useState<Doc<"documents"> | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<Doc<"documents"> | null>(null);
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<string>("All");

  const customColors = useMemo<Record<string, TypeColor>>(() => {
    if (!customCategories) return {};
    return Object.fromEntries(
      customCategories.map((c) => [c.name, buildCustomTypeColor(c.accent)])
    );
  }, [customCategories]);

  const allTypes = useMemo(
    () => Object.keys({ ...DEFAULT_TYPE_COLORS, ...customColors }),
    [customColors]
  );

  const visible = useMemo(() => {
    if (!documents) return documents;
    if (filter === "All") return documents;
    return documents.filter((d) => d.category === filter);
  }, [documents, filter]);

  const visibleSelectedDocs = useMemo(() => {
    if (!visible) return [];
    return visible.filter((d) => selected.has(d._id));
  }, [visible, selected]);

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Drive-managed docs are read-only, so they never enter a bulk selection
  // (bulk delete / re-index would bypass the sync pipeline).
  const selectableDocs = useMemo(
    () => (visible ?? []).filter((d) => !isDriveManaged(d, driveSyncEnabled)),
    [visible, driveSyncEnabled]
  );

  function toggleAll() {
    const allSelected =
      selectableDocs.length > 0 &&
      selectableDocs.every((d) => selected.has(d._id));
    setSelected(
      allSelected ? new Set() : new Set(selectableDocs.map((d) => d._id))
    );
  }

  function clearSelection() {
    setSelected(new Set());
  }

  async function bulkReindex() {
    const docs = visibleSelectedDocs;
    if (docs.length === 0) return;
    let ok = 0;
    for (const d of docs) {
      try {
        await retryProcessing({ documentId: d._id });
        ok++;
      } catch {
        // continue
      }
    }
    toast.success(`Re-indexing ${ok} document${ok === 1 ? "" : "s"}`);
    clearSelection();
  }

  async function bulkChangeType(type: string) {
    const docs = visibleSelectedDocs;
    if (docs.length === 0) return;
    let ok = 0;
    for (const d of docs) {
      try {
        await setCategoryMutation({ documentId: d._id, category: type });
        ok++;
      } catch {
        // continue
      }
    }
    toast.success(
      `Updated type to "${type}" for ${ok} document${ok === 1 ? "" : "s"}`
    );
    clearSelection();
  }

  async function addCategory(name: string, colors: TypeColor) {
    if (!course) return;
    try {
      await addCategoryMutation({
        courseId: course._id,
        name,
        accent: colors.accent,
      });
      toast.success(`Added type "${name}"`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to add category"
      );
    }
  }

  if (course === undefined) {
    return (
      <div className="min-h-screen bg-secondary">
        <AdminHeader title="Documents" />
        <div className="space-y-4 p-8">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-[300px] w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (course === null) {
    return (
      <div className="min-h-screen bg-secondary">
        <AdminHeader title="Documents" />
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <h2 className="text-lg font-medium">No Active Course</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Create an active course to start uploading documents.
          </p>
        </div>
      </div>
    );
  }

  const filterTypes = ["All", ...allTypes];

  return (
    <div className="min-h-screen bg-secondary">
      <AdminHeader
        title="Documents"
        subtitle="Manage course materials indexed for retrieval"
        actions={
          <>
            <button
              onClick={() => setShowNewCategory(true)}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-foreground"
            >
              <Plus size={15} /> Add type
            </button>
            <button
              onClick={() => setUploadOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
            >
              <Upload size={16} /> Upload
            </button>
          </>
        }
      />

      <div className="flex flex-col gap-[18px] px-4 py-6 sm:px-8">
        <DriveSyncStrip courseId={course._id} />

        {selected.size > 0 && (
          <BulkActionBar
            count={selected.size}
            typeOptions={allTypes}
            onReindex={bulkReindex}
            onChangeType={bulkChangeType}
            onDelete={() => setBulkDeleteOpen(true)}
            onClear={clearSelection}
          />
        )}

        {/* Type filter: chip row on md+, a single select on phones — the
            full chip wall stacks 8 rows tall at 390px. */}
        <div className="md:hidden">
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {filterTypes.map((t) => (
                <SelectItem key={t} value={t}>
                  {t === "All" ? "All types" : t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="hidden flex-wrap items-center gap-1.5 md:flex">
          {filterTypes.map((t) => {
            const active = filter === t;
            return (
              <button
                key={t}
                onClick={() => setFilter(t)}
                className={cn(
                  "rounded-full border px-3.5 py-1 text-[13px] transition-colors",
                  active
                    ? "border-primary bg-primary/15 font-semibold text-primary"
                    : "border-border bg-transparent text-muted-foreground hover:border-primary/25"
                )}
              >
                {t}
              </button>
            );
          })}
          <button
            onClick={() => setShowNewCategory(true)}
            className="flex items-center gap-1 rounded-full border border-dashed border-primary/25 bg-transparent px-3 py-1 text-[13px] text-primary"
          >
            <Plus size={12} /> Add type
          </button>
        </div>

        <DocumentTable
          documents={visible}
          selected={selected}
          onToggleSelect={toggleSelect}
          onToggleAll={toggleAll}
          customColors={customColors}
          driveSyncEnabled={driveSyncEnabled}
          onPreviewRequest={setPreviewDoc}
          onDeleteRequest={setDeleteDoc}
          onRename={async (doc, title) => {
            try {
              await renameMutation({ documentId: doc._id, title });
              toast.success("Document renamed");
            } catch (err) {
              toast.error(
                err instanceof Error ? err.message : "Failed to rename"
              );
              throw err;
            }
          }}
        />
      </div>

      <DocumentUploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        courseId={course._id}
        categories={allTypes}
      />

      <DeleteDocumentDialog
        document={deleteDoc}
        open={deleteDoc !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteDoc(null);
        }}
      />

      <BulkDeleteDialog
        documentIds={visibleSelectedDocs.map((d) => d._id)}
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        onComplete={clearSelection}
      />

      <DocPreviewDrawer
        document={previewDoc}
        customColors={customColors}
        driveManaged={
          previewDoc ? isDriveManaged(previewDoc, driveSyncEnabled) : false
        }
        onClose={() => setPreviewDoc(null)}
        onReindex={async (doc) => {
          try {
            await retryProcessing({ documentId: doc._id });
            toast.success(`Re-indexing "${doc.title}"`);
            setPreviewDoc(null);
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "Failed to re-index"
            );
          }
        }}
        onDelete={(doc) => {
          setPreviewDoc(null);
          setDeleteDoc(doc);
        }}
      />

      <NewCategoryModal
        open={showNewCategory}
        onClose={() => setShowNewCategory(false)}
        onAdd={addCategory}
      />
    </div>
  );
}
