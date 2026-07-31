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
        // Added on the branch; may be absent until Convex is redeployed, so
        // these are optional and the card degrades to "—".
        citationVerifiedRate?: number | null;
        unverifiedCount?: number;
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
      <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap">
        {Array.from({ length: 6 }).map((_, i) => (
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
  const verifiedLabel =
    data.citationVerifiedRate !== undefined &&
    data.citationVerifiedRate !== null
      ? `${data.citationVerifiedRate}%`
      : "—";
  const unverified = data.unverifiedCount;
  const verifiedSub =
    unverified !== undefined && unverified > 0
      ? `${unverified} to review`
      : "citations checked";

  return (
    <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap">
      <StatCard
        label="Queries today"
        value={data.totalQueries.toLocaleString()}
        delta={data.queryChange}
      />
      <StatCard
        label="Fallback rate"
        value={`${fallbackRate}%`}
        sub="vs answered"
      />
      <StatCard
        label="Positive feedback"
        value={
          satisfactionPercent !== undefined
            ? `${satisfactionPercent}%`
            : "—"
        }
      />
      <StatCard label="Avg response" value={avgResponseLabel} />
      <StatCard
        label="Citations verified"
        value={verifiedLabel}
        sub={verifiedSub}
      />
      <StatCard
        label="Docs indexed"
        value={docsIndexed !== undefined ? docsIndexed.toLocaleString() : "—"}
      />
    </div>
  );
}
