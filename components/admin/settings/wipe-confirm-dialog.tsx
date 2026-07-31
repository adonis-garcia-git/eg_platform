"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

interface WipeConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseCode: string;
  onConfirm: () => Promise<void>;
}

export function WipeConfirmDialog({
  open,
  onOpenChange,
  courseCode,
  onConfirm,
}: WipeConfirmDialogProps) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setText("");
  }, [open]);

  const matches = text === courseCode;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        if (!busy) onOpenChange(o);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Wipe all chat history?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes every conversation, message, and feedback row for{" "}
            <strong>{courseCode}</strong>. Indexed documents and analytics
            clusters are preserved. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="my-2">
          <label className="mb-1.5 block text-xs font-semibold text-foreground">
            Type{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground">
              {courseCode}
            </code>{" "}
            to confirm
          </label>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={courseCode}
            className="w-full rounded-lg border-[1.5px] border-border bg-input px-3 py-2 font-mono text-sm outline-none focus:border-primary"
          />
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={!matches || busy}
            onClick={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await onConfirm();
                onOpenChange(false);
              } finally {
                setBusy(false);
              }
            }}
            className={cn("bg-red-600 text-white hover:bg-red-700")}
          >
            {busy && <Loader2 size={14} className="mr-1.5 animate-spin" />}
            Wipe history
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
