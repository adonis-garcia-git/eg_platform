"use client";

import { RefreshCw, Trash2 } from "lucide-react";

interface BulkActionBarProps {
  count: number;
  typeOptions: string[];
  onReindex: () => void;
  onChangeType: (type: string) => void;
  onDelete: () => void;
  onClear: () => void;
}

export function BulkActionBar({
  count,
  typeOptions,
  onReindex,
  onChangeType,
  onDelete,
  onClear,
}: BulkActionBarProps) {
  return (
    <div className="animate-fade-in-up flex items-center gap-2.5 rounded-[10px] border border-violet-200 bg-violet-100 px-4 py-3">
      <span className="text-sm font-bold text-primary">{count} selected</span>
      <div className="h-4 w-px bg-violet-200" />
      <button
        onClick={onReindex}
        className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white"
      >
        <RefreshCw size={12} /> Re-index all
      </button>
      <select
        onChange={(e) => {
          if (e.target.value) {
            onChangeType(e.target.value);
            e.target.value = "";
          }
        }}
        className="cursor-pointer rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-primary outline-none"
      >
        <option value="">Change type…</option>
        {typeOptions.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <button
        onClick={onDelete}
        className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600"
      >
        <Trash2 size={12} /> Delete
      </button>
      <button
        onClick={onClear}
        className="ml-auto text-xs text-muted-foreground"
      >
        ✕ Clear
      </button>
    </div>
  );
}
