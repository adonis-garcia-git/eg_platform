"use client";

import Link from "next/link";
import { useConvexAuth, useQuery } from "convex/react";
import { Sparkles, MessageCircle, AlertTriangle, Clock } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { api } from "@/convex/_generated/api";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { humanizeClusterLabel } from "@/lib/display-hygiene";

function confidenceLabel(score: number): string {
  if (score >= 0.8) return "Strong";
  if (score >= 0.6) return "Mixed";
  return "Needs review";
}

export default function MyProgressPage() {
  // Hard-loading /me races the Clerk→Convex token handshake — hold the
  // authed profile query until Convex auth settles.
  const { isLoading: authLoading } = useConvexAuth();
  const course = useQuery(api.courses.getActive);
  const profile = useQuery(
    api.studentProfiles.getMyProfile,
    !authLoading && course ? { courseId: course._id } : "skip"
  );

  const loading = authLoading || course === undefined || profile === undefined;

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-6 py-10">
      <div className="mb-8 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            My progress
          </h1>
          <p className="text-sm text-muted-foreground">
            Topics you have asked about most, and where a quick review might
            help. Only you can see this.
          </p>
        </div>
      </div>

      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {!loading && (!profile || !profile.hasData) && (
        <Card className="items-center gap-3 py-12 text-center">
          <MessageCircle className="h-8 w-8 text-muted-foreground" />
          <p className="max-w-sm text-sm text-muted-foreground">
            No activity yet. Ask a few questions in the chat and your most
            revisited topics will show up here as suggestions for review.
          </p>
          <Link
            href="/"
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Start a chat
          </Link>
        </Card>
      )}

      {!loading && profile && profile.hasData && (
        <>
          <div className="mb-6 grid grid-cols-3 gap-3">
            <Card className="gap-1 py-4 text-center">
              <div className="text-2xl font-bold text-foreground">
                {profile.messageCount}
              </div>
              <div className="text-xs text-muted-foreground">
                Questions asked
              </div>
            </Card>
            <Card className="gap-1 py-4 text-center">
              <div className="text-2xl font-bold text-foreground">
                {Math.round(profile.avgConfidence * 100)}%
              </div>
              <div className="text-xs text-muted-foreground">
                Avg. answer confidence
              </div>
            </Card>
            <Card className="gap-1 py-4 text-center">
              <div className="text-2xl font-bold text-foreground">
                {profile.weakSpots.length}
              </div>
              <div className="text-xs text-muted-foreground">
                Topics tracked
              </div>
            </Card>
          </div>

          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
            Topics to review
          </h2>
          <div className="space-y-3">
            {profile.weakSpots.map((w, i) => (
              <Card key={i} className="gap-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-semibold text-foreground">
                    {humanizeClusterLabel(w.topicLabel)}
                  </div>
                  <span
                    className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary"
                    title="How grounded the answers on this topic were"
                  >
                    {confidenceLabel(w.avgConfidence)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="h-3.5 w-3.5" />
                    Asked {w.count}
                    {w.count === 1 ? " time" : " times"}
                  </span>
                  {w.unansweredCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-600">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {w.unansweredCount} unanswered
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDistanceToNow(w.lastSeenAt, { addSuffix: true })}
                  </span>
                </div>
              </Card>
            ))}
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            This view is private to you and is not shared with instructors.
          </p>
        </>
      )}
    </div>
  );
}
