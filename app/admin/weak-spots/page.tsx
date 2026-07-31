"use client";

import { useQuery } from "convex/react";
import { Users, AlertTriangle, ThumbsDown } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { AdminHeader } from "@/components/admin/admin-header";
import { Skeleton } from "@/components/ui/skeleton";
import { humanizeClusterLabel } from "@/lib/display-hygiene";

export default function WeakSpotsPage() {
  const course = useQuery(api.courses.getActive);
  const data = useQuery(
    api.studentProfiles.getCohortWeakSpots,
    course ? { courseId: course._id } : "skip"
  );

  const loading = course === undefined || data === undefined;
  const maxUnanswered = data
    ? Math.max(1, ...data.topics.map((t) => t.unansweredCount))
    : 1;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <AdminHeader
        title="Weak spots"
        subtitle="Topics students struggle with most, aggregated across the class. No individual student is identified."
      />

      <div className="flex-1 overflow-y-auto px-8 py-6">
        {loading && (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        )}

        {!loading && data && (
          <>
            <div className="mb-6 inline-flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 py-2 text-sm text-muted-foreground">
              <Users className="h-4 w-4" />
              {data.totalStudents} student
              {data.totalStudents === 1 ? "" : "s"} tracked
            </div>

            {data.topics.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No tracked topics yet. Weak spots appear once students start
                asking questions (and tracking is enabled in Settings).
              </p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-3 font-semibold">Topic</th>
                      <th className="px-4 py-3 font-semibold">Students</th>
                      <th className="px-4 py-3 font-semibold">Unanswered</th>
                      <th className="px-4 py-3 font-semibold">Downvotes</th>
                      <th className="px-4 py-3 font-semibold">Avg. conf.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topics.map((t, i) => (
                      <tr
                        key={i}
                        className="border-b border-border last:border-0"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {humanizeClusterLabel(t.topicLabel)}
                          </div>
                          <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{
                                width: `${(t.unansweredCount / maxUnanswered) * 100}%`,
                              }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Users className="h-3.5 w-3.5" />
                            {t.students}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {t.unansweredCount}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <ThumbsDown className="h-3.5 w-3.5" />
                            {t.negativeFeedbackCount}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {Math.round(t.avgConfidence * 100)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
