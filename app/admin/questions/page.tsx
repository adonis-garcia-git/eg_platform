"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AdminHeader } from "@/components/admin/admin-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ClusterTable } from "@/components/admin/cluster-table";

export default function QuestionsPage() {
  const course = useQuery(api.courses.getActive);
  const clusters = useQuery(
    api.analytics.getClusterList,
    course ? { courseId: course._id } : "skip"
  );

  function handleExportCsv() {
    if (!clusters || clusters.length === 0) return;

    const headers = [
      "Topic Label",
      "Total Queries",
      "Answered",
      "Unanswered",
      "Answered %",
      "Avg Confidence",
      "Last Updated",
    ];
    const rows = clusters.map((c: (typeof clusters)[number]) => [
      `"${c.label.replace(/"/g, '""')}"`,
      c.count,
      c.answeredCount,
      c.unansweredCount,
      c.answeredPercent,
      c.avgConfidence.toFixed(2),
      new Date(c.lastUpdated).toISOString().slice(0, 10),
    ]);
    const csv = [headers.join(","), ...rows.map((r: (string | number)[]) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `question-clusters-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Loading
  if (course === undefined) {
    return (
      <div className="min-h-screen bg-secondary">
        <AdminHeader title="Questions" />
        <div className="space-y-4 p-4 sm:p-8">
          <Skeleton className="h-[400px] rounded-xl" />
        </div>
      </div>
    );
  }

  // No active course
  if (course === null) {
    return (
      <div className="min-h-screen bg-secondary">
        <AdminHeader title="Questions" />
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <h2 className="text-lg font-medium">No Active Course</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Create an active course in the Convex dashboard to view question analytics.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary">
      <AdminHeader
        title="Questions"
        subtitle={`Question clusters and analytics for ${course.name} (${course.code})`}
      />
      <div className="p-4 sm:p-8">
        <ClusterTable clusters={clusters} onExportCsv={handleExportCsv} />
      </div>
    </div>
  );
}
