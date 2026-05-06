"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/admin/stat-card";

interface KpiCardsProps {
  data:
    | {
        totalQueries: number;
        uniqueSessions: number;
        answerRate: number;
        avgConfidence: number;
        queryChange: number;
      }
    | undefined;
  satisfactionPercent?: number;
  avgResponseMs?: number;
  docsIndexed?: number;
}

export function KpiCards({
  data,
  satisfactionPercent,
  avgResponseMs,
  docsIndexed,
}: KpiCardsProps) {
  if (data === undefined) {
    return (
      <div className="flex flex-col gap-3.5 sm:flex-row">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-[112px] flex-1 rounded-xl" />
        ))}
      </div>
    );
  }

  const fallbackRate = Math.max(0, 100 - data.answerRate);
  const avgResponseLabel =
    avgResponseMs && avgResponseMs > 0
      ? avgResponseMs >= 1000
        ? `${(avgResponseMs / 1000).toFixed(1)}s`
        : `${Math.round(avgResponseMs)}ms`
      : "—";

  return (
    <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap">
      <StatCard
        label="Queries Today"
        value={data.totalQueries.toLocaleString()}
        delta={data.queryChange}
        accent="#57068C"
      />
      <StatCard
        label="Fallback Rate"
        value={`${fallbackRate}%`}
        sub="vs answered"
        accent="#16A34A"
      />
      <StatCard
        label="Positive Feedback"
        value={
          satisfactionPercent !== undefined
            ? `${satisfactionPercent}%`
            : "—"
        }
        accent="#57068C"
      />
      <StatCard
        label="Avg Response"
        value={avgResponseLabel}
        accent="#1D4ED8"
      />
      <StatCard
        label="Docs Indexed"
        value={docsIndexed !== undefined ? docsIndexed.toLocaleString() : "—"}
      />
    </div>
  );
}
