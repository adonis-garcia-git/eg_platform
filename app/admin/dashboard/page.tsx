"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminHeader } from "@/components/admin/admin-header";
import { KpiCards } from "@/components/admin/kpi-cards";
import { QueryVolumeChart } from "@/components/admin/query-volume-chart";
import {
  DateRangePicker,
  getDateRange,
  type RangePreset,
} from "@/components/admin/date-range-picker";
import { TrendingQuestions } from "@/components/admin/trending-questions";
import { HourlyChart } from "@/components/admin/hourly-chart";
import { DocCitationsChart } from "@/components/admin/doc-citations-chart";
import { UnansweredQueue } from "@/components/admin/unanswered-queue";

export default function DashboardPage() {
  const [rangePreset, setRangePreset] = useState<RangePreset>("30d");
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
  const documents = useQuery(
    api.documents.list,
    course ? { courseId: course._id } : "skip"
  );
  const hourlyActivity = useQuery(
    api.analytics.getHourlyActivity,
    course ? { courseId: course._id } : "skip"
  );

  if (course === undefined) {
    return (
      <div className="min-h-screen bg-[#F4F0FA]">
        <AdminHeader title="Dashboard" />
        <div className="space-y-4 p-8">
          <Skeleton className="h-[112px] w-full rounded-xl" />
          <Skeleton className="h-[300px] w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (course === null) {
    return (
      <div className="min-h-screen bg-[#F4F0FA]">
        <AdminHeader title="Dashboard" />
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <h2 className="text-lg font-medium">No Active Course</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Create an active course in the Convex dashboard to view analytics.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F0FA]">
      <AdminHeader
        title="Dashboard"
        subtitle={`Analytics for ${course.name} (${course.code})`}
        actions={
          <DateRangePicker value={rangePreset} onChange={setRangePreset} />
        }
      />

      <div className="flex flex-col gap-5 p-4 sm:p-8">
        <KpiCards
          data={overview}
          satisfactionPercent={feedbackStats?.satisfactionPercent}
          avgResponseMs={overview?.avgResponseMs}
          docsIndexed={documents?.length}
        />

        <QueryVolumeChart data={queryVolume} />

        <HourlyChart data={hourlyActivity} />

        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          <TrendingQuestions data={trending} />
          <DocCitationsChart data={documentUsage} />
        </div>

        <UnansweredQueue data={unanswered} />
      </div>
    </div>
  );
}
