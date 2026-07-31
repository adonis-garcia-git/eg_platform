import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string;
  delta?: number;
  sub?: string;
}

/**
 * Dashboard stat card. Numerals stay neutral — color is reserved for the
 * delta, which is the only semantic signal here. Zero deltas are hidden.
 */
export function StatCard({ label, value, delta, sub }: StatCardProps) {
  const up = delta !== undefined && delta > 0;
  const down = delta !== undefined && delta < 0;

  return (
    <div className="flex-1 rounded-xl border border-border bg-card p-[22px]">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </div>
      <div className="text-[28px] font-bold tracking-tight tabular-nums text-foreground">
        {value}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        {(up || down) && (
          <span
            className={cn(
              "font-semibold",
              up
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            )}
          >
            {up ? "↑" : "↓"} {Math.abs(delta!)}%
          </span>
        )}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
