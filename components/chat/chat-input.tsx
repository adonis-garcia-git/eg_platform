"use client";

import {
  useRef,
  useCallback,
  type KeyboardEvent,
  type ChangeEvent,
} from "react";
import { ArrowUp, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type WorkType = "draft" | "lab_report" | "code";

interface RubricOption {
  _id: string;
  title: string;
}

interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
  disabled?: boolean;
  // Phase 5: work review attachment
  attachedFile?: File | null;
  onAttach?: (file: File) => void;
  onClearAttach?: () => void;
  workType?: WorkType;
  onWorkTypeChange?: (t: WorkType) => void;
  rubricOptions?: RubricOption[];
  selectedRubricId?: string;
  onSelectRubric?: (id: string) => void;
}

const WORK_TYPE_LABELS: Record<WorkType, string> = {
  draft: "Draft",
  lab_report: "Lab report",
  code: "Code",
};

// Files a student can submit for review.
const ACCEPT =
  ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp,.gif,.py,.ts,.js,.java,.c,.cpp,.m,text/*,application/pdf,image/*";

export function ChatInput({
  value,
  onChange,
  onSubmit,
  isLoading,
  disabled,
  attachedFile,
  onAttach,
  onClearAttach,
  workType = "lab_report",
  onWorkTypeChange,
  rubricOptions = [],
  selectedRubricId,
  onSelectRubric,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasAttachment = !!attachedFile;
  // With a file attached the text note is optional; without one, text required.
  const canSubmit =
    !isLoading &&
    !disabled &&
    (hasAttachment ? !!selectedRubricId : value.trim().length > 0);

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    const lineHeight = 24;
    const maxHeight = lineHeight * 5;
    textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
  }, []);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    adjustHeight();
  };

  const resetHeight = () => {
    requestAnimationFrame(() => {
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSubmit) {
        onSubmit();
        resetHeight();
      }
    }
  };

  const handleClick = () => {
    if (canSubmit) {
      onSubmit();
      resetHeight();
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onAttach?.(file);
    // Allow re-selecting the same file later.
    e.target.value = "";
  };

  const placeholder = hasAttachment
    ? "Add a note for the reviewer (optional)…"
    : "Ask a question about your course...";

  return (
    <div className="border-t bg-background px-4 py-3">
      <div className="mx-auto max-w-3xl">
        {hasAttachment && (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/60 px-3 py-2">
            <Paperclip className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span
              className="max-w-[180px] truncate text-xs font-medium text-foreground"
              title={attachedFile?.name}
            >
              {attachedFile?.name}
            </span>
            <button
              type="button"
              onClick={onClearAttach}
              aria-label="Remove attachment"
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            <div className="ml-auto flex items-center gap-2">
              <label className="sr-only" htmlFor="work-type">
                Work type
              </label>
              <select
                id="work-type"
                value={workType}
                onChange={(e) =>
                  onWorkTypeChange?.(e.target.value as WorkType)
                }
                className="rounded-md border border-violet-200 bg-white px-2 py-1 text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/20"
              >
                {(Object.keys(WORK_TYPE_LABELS) as WorkType[]).map((t) => (
                  <option key={t} value={t}>
                    {WORK_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>

              <label className="sr-only" htmlFor="rubric">
                Rubric
              </label>
              <select
                id="rubric"
                value={selectedRubricId ?? ""}
                onChange={(e) => onSelectRubric?.(e.target.value)}
                className="max-w-[200px] rounded-md border border-violet-200 bg-white px-2 py-1 text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/20"
              >
                {rubricOptions.length === 0 ? (
                  <option value="">No rubrics available</option>
                ) : (
                  rubricOptions.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.title}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        )}

        <div className="flex items-end gap-2 rounded-2xl border bg-background px-4 py-2 shadow-sm focus-within:ring-2 focus-within:ring-primary/20">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            onChange={handleFileChange}
            className="hidden"
            aria-hidden
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || disabled}
            aria-label="Attach work for review"
            title="Attach work for review"
          >
            <Paperclip className="h-4 w-4" />
          </Button>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label="Message"
            rows={1}
            className="flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-muted-foreground"
            disabled={isLoading || disabled}
          />
          <Button
            size="icon"
            className="h-8 w-8 shrink-0 rounded-full"
            onClick={handleClick}
            disabled={!canSubmit}
            aria-label={hasAttachment ? "Submit for review" : "Send message"}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          AI-generated from course materials. Verify with your instructor for graded work.
        </p>
      </div>
    </div>
  );
}
