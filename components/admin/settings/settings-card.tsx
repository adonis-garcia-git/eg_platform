import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SettingsCardProps {
  title: string;
  description?: string;
  danger?: boolean;
  children: ReactNode;
  className?: string;
}

export function SettingsCard({
  title,
  description,
  danger,
  children,
  className,
}: SettingsCardProps) {
  return (
    <div
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-xl border bg-card",
        danger ? "border-red-300 dark:border-red-500/30" : "border-border",
        className
      )}
    >
      <div className="border-b border-border px-5 pt-4 pb-3">
        <div
          className={cn(
            "text-sm font-bold tracking-[-0.01em]",
            danger ? "text-red-700 dark:text-red-400" : "text-foreground"
          )}
        >
          {title}
        </div>
        {description && (
          <div className="mt-0.5 text-xs leading-snug text-muted-foreground">
            {description}
          </div>
        )}
      </div>
      <div className="flex-1 px-5 py-4">{children}</div>
    </div>
  );
}

interface FieldRowProps {
  label: string;
  hint?: string;
  children: ReactNode;
}

export function FieldRow({ label, hint, children }: FieldRowProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-bold tracking-[0.02em] text-foreground">
        {label}
      </label>
      {children}
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
