"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface BulkDeleteDialogProps {
  documentIds: Id<"documents">[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete?: () => void;
}

export function BulkDeleteDialog({
  documentIds,
  open,
  onOpenChange,
  onComplete,
}: BulkDeleteDialogProps) {
  const [busy, setBusy] = useState(false);
  const removeMany = useMutation(api.documents.removeMany);

  async function handleDelete() {
    if (documentIds.length === 0) return;
    setBusy(true);
    try {
      const { removed } = await removeMany({ documentIds });
      toast.success(
        `Deleted ${removed} document${removed === 1 ? "" : "s"}`
      );
      onComplete?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete documents"
      );
    } finally {
      setBusy(false);
    }
  }

  const count = documentIds.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Delete {count} document{count === 1 ? "" : "s"}?
          </DialogTitle>
          <DialogDescription>
            This permanently removes the selected documents and all their
            indexed chunks. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={busy || count === 0}
          >
            {busy && <Loader2 className="animate-spin" />}
            Delete {count}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
