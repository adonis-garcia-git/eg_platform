"use client";

import { cn } from "@/lib/utils";

interface PillToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
  disabled?: boolean;
}

export function PillToggle({
  checked,
  onChange,
  ariaLabel,
  disabled,
}: PillToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className={cn(
        "relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors",
        checked ? "bg-primary" : "bg-muted-foreground/30",
        disabled && "cursor-not-allowed opacity-50"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-[left]",
          checked ? "left-[18px]" : "left-0.5"
        )}
      />
    </button>
  );
}

interface PillToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

export function PillToggleRow({
  title,
  description,
  checked,
  onChange,
}: PillToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg bg-muted px-3.5 py-2.5">
      <div className="min-w-0">
        <div className="text-[13px] font-bold text-foreground">{title}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      <PillToggle checked={checked} onChange={onChange} ariaLabel={title} />
    </div>
  );
}
