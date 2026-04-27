"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Skeleton } from "@/components/ui/skeleton";
import { KpiCards } from "@/components/admin/kpi-cards";
import { QueryVolumeChart } from "@/components/admin/query-volume-chart";
import {
  DateRangePicker,
  getDateRange,
  type RangePreset,
} from "@/components/admin/date-range-picker";
import { TrendingQuestions } from "@/components/admin/trending-questions";
import { TopicDistributionChart } from "@/components/admin/topic-distribution-chart";
import { UnansweredQueue } from "@/components/admin/unanswered-queue";
import { FeedbackSummaryCard } from "@/components/admin/feedback-summary-card";
import { DocumentUsageCard } from "@/components/admin/document-usage-card";
import { RecentNegativeFeedback } from "@/components/admin/recent-negative-feedback";

export default function DashboardPage() {
  const [rangePreset, setRangePreset] = useState<RangePreset>("30d");
  // Stabilize from/to so Convex useQuery doesn't re-subscribe on every render.
  // Recomputed only when the user changes the preset.
  const { from, to } = useMemo(() => getDateRange(rangePreset), [rangePreset]);

  const course = useQuery(api.courses.getActive);

  const overview = useQuery(
    api.analytics.getOverviewStats,
    course ? { courseId: course._id, from, to } : "skip"
  );
  const queryVolume = useQuery(
    api.analytics.getQueryVolume,
    course ? { courseId: course._id, from, to } : "skip"
  );
  const trending = useQuery(
    api.analytics.getTrendingClusters,
    course ? { courseId: course._id } : "skip"
  );
  const topicDist = useQuery(
    api.analytics.getTopicDistribution,
    course ? { courseId: course._id } : "skip"
  );
  const unanswered = useQuery(
    api.analytics.getUnansweredQueue,
    course ? { courseId: course._id } : "skip"
  );
  const feedbackStats = useQuery(
    api.analytics.getFeedbackStats,
    course ? { courseId: course._id } : "skip"
  );
  const documentUsage = useQuery(
    api.analytics.getDocumentUsage,
    course ? { courseId: course._id, from, to } : "skip"
  );
  const recentNegative = useQuery(
    api.analytics.getRecentNegativeFeedback,
    course ? { courseId: course._id, limit: 5 } : "skip"
  );

  // Loading state — course hasn't resolved yet
  if (course === undefined) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-9 w-[120px]" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-[350px] rounded-xl" />
      </div>
    );
  }

  // No active course
  if (course === null) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="text-lg font-medium">No Active Course</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Create an active course in the Convex dashboard to view analytics.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Overview</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Analytics for {course.name} ({course.code})
          </p>
        </div>
        <DateRangePicker value={rangePreset} onChange={setRangePreset} />
      </div>

      <KpiCards data={overview} />
      <QueryVolumeChart data={queryVolume} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TrendingQuestions data={trending} />
        <TopicDistributionChart data={topicDist} />
      </div>

      <UnansweredQueue data={unanswered} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FeedbackSummaryCard data={feedbackStats} />
        <DocumentUsageCard data={documentUsage} />
      </div>

      <RecentNegativeFeedback data={recentNegative} />
    </div>
  );
}
