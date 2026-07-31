"use client";

import { Skeleton } from "@/components/ui/skeleton";

const FALLBACK_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

const TYPE_COLORS: Record<string, string> = {
  Syllabus: "var(--chart-1)",
  "Lab Manual": "#1D4ED8",
  Lecture: "#15803D",
  Lab: "#B45309",
  Rubric: "#BE123C",
};

interface DocCitationsChartProps {
  data:
    | Array<{
        documentId: string;
        title: string;
        count: number;
        category?: string;
      }>
    | undefined;
  limit?: number;
}

export function DocCitationsChart({
  data,
  limit = 6,
}: DocCitationsChartProps) {
  if (data === undefined) {
    return (
      <div className="rounded-xl border border-border bg-white p-5">
        <div className="mb-4 text-[15px] font-bold tracking-tight text-foreground">
          Most-Cited Documents
        </div>
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const top = data.slice(0, limit);
  const max = top.reduce((m, d) => Math.max(m, d.count), 0) || 1;

  return (
    <div className="rounded-xl border border-border bg-white p-5">
      <div className="mb-1 text-[15px] font-bold tracking-tight text-foreground">
        Most-Cited Documents
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Citations across recent answers
      </p>

      {top.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No citations yet.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {top.map((d, i) => {
            const pct = (d.count / max) * 100;
            const color =
              (d.category && TYPE_COLORS[d.category]) ??
              FALLBACK_COLORS[i % FALLBACK_COLORS.length];
            return (
              <div key={d.documentId} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-foreground">
                    {d.title}
                  </span>
                  <span className="ml-3 shrink-0 font-mono text-muted-foreground">
                    {d.count}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-violet-50">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
