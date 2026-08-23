"use client";

/**
 * The single source of chart styling for every admin chart.
 *
 * Palette: one violet-derived categorical ramp (tokens --chart-1..5,
 * light + dark values in globals.css). Semantics are fixed:
 *   - chart-1  brand violet — the primary series ("answered", counts)
 *   - chart-2  mid violet   — secondary brand series
 *   - chart-3  lavender     — de-emphasized series (off-peak, remainder)
 *   - chart-4  amber        — the counterpoint series ("unanswered")
 *   - chart-5  magenta      — rare fifth category
 * Never introduce chart colors outside this file.
 */

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

export const CHART_ANSWERED = "var(--chart-1)";
export const CHART_UNANSWERED = "var(--chart-4)";
export const CHART_DEEMPHASIZED = "var(--chart-3)";

/** Shared axis tick styling — 11px, muted, tabular numerals via globals. */
export const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };

/** Shared axis/grid line colors. */
export const AXIS_LINE = { stroke: "var(--border)" };
export const GRID_STROKE = "var(--border)";

/** Shared tooltip container — matches popover styling everywhere. */
export function ChartTooltipFrame({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md tabular-nums">
      {children}
    </div>
  );
}

/** Standard series row inside a tooltip: swatch, label, value. */
export function ChartTooltipRow({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <span className="capitalize">{label}</span>
      <span className="ml-auto pl-3 font-medium">{value}</span>
    </div>
  );
}
