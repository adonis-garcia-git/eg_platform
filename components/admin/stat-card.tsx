interface StatCardProps {
  label: string;
  value: string;
  delta?: number;
  sub?: string;
  accent?: string;
}

export function StatCard({ label, value, delta, sub, accent }: StatCardProps) {
  const up = delta !== undefined && delta > 0;
  const down = delta !== undefined && delta < 0;

  return (
    <div className="flex-1 rounded-xl border border-border bg-white p-[22px]">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </div>
      <div
        className="text-[28px] font-bold tracking-tight"
        style={{ color: accent ?? "var(--foreground)" }}
      >
        {value}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        {delta !== undefined && (
          <span
            className="font-semibold"
            style={{ color: up ? "#16A34A" : down ? "#DC2626" : "#6B7280" }}
          >
            {up ? "↑" : down ? "↓" : "·"} {Math.abs(delta)}%
          </span>
        )}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
