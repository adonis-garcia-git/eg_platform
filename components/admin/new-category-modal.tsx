"use client";

import { useEffect, useState } from "react";
import {
  buildCustomTypeColor,
  type TypeColor,
} from "@/lib/doc-type-colors";

const PRESETS = [
  "#57068C",
  "#1D4ED8",
  "#15803D",
  "#B45309",
  "#BE123C",
  "#0891B2",
  "#7C3AED",
  "#065F46",
];

interface NewCategoryModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (name: string, colors: TypeColor) => void;
}

export function NewCategoryModal({
  open,
  onClose,
  onAdd,
}: NewCategoryModalProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#57068C");

  useEffect(() => {
    if (open) {
      setName("");
      setColor("#57068C");
    }
  }, [open]);

  if (!open) return null;

  const trimmed = name.trim();
  const submit = () => {
    if (!trimmed) return;
    onAdd(trimmed, buildCustomTypeColor(color));
    onClose();
  };

  return (
    <div
      className="animate-fade-in-up fixed inset-0 z-[60] flex items-center justify-center bg-black/35"
      onClick={onClose}
    >
      <div
        className="w-[360px] rounded-2xl bg-card p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 text-[17px] font-bold text-foreground">
          New Document Category
        </div>
        <div className="mb-5 text-[13px] text-muted-foreground">
          Add a custom type for organizing your course materials.
        </div>

        <label className="mb-1.5 block text-[13px] font-semibold text-foreground">
          Category name
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Problem Set, Exam, Project Brief"
          className="mb-[18px] w-full rounded-lg border-[1.5px] border-primary/25 bg-input px-3 py-2.5 text-sm outline-none focus:border-primary"
        />

        <label className="mb-2 block text-[13px] font-semibold text-foreground">
          Accent color
        </label>
        <div className="mb-[18px] flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setColor(p)}
              className="h-7 w-7 rounded-full"
              style={{
                background: p,
                border:
                  color === p
                    ? "3px solid var(--foreground)"
                    : "2px solid transparent",
              }}
            />
          ))}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-7 w-7 cursor-pointer rounded-full border-0 p-0"
          />
        </div>

        {trimmed && (
          <div className="mb-5 flex items-center gap-2.5">
            <span className="text-xs text-muted-foreground">Preview:</span>
            <span
              className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              style={{
                background: buildCustomTypeColor(color).bg,
                color: buildCustomTypeColor(color).text,
              }}
            >
              {trimmed}
            </span>
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-lg border border-border bg-card px-3 py-2.5 text-sm font-semibold text-foreground"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={!trimmed}
            className="flex-1 rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            Create Category
          </button>
        </div>
      </div>
    </div>
  );
}
