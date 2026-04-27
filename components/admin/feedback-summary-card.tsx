"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface FeedbackStats {
  positive: number;
  negative: number;
  total: number;
  satisfactionPercent: number;
}

export function FeedbackSummaryCard({
  data,
}: {
  data: FeedbackStats | undefined;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Student feedback</CardTitle>
        <CardDescription>Thumbs up/down across all answers</CardDescription>
      </CardHeader>
      <CardContent>
        {data === undefined ? (
          <Skeleton className="h-16 w-full" />
        ) : data.total === 0 ? (
          <p className="text-muted-foreground text-sm italic">
            No feedback yet.
          </p>
        ) : (
          <div className="flex items-center gap-6">
            <div>
              <p className="text-3xl font-semibold">
                {data.satisfactionPercent}%
              </p>
              <p className="text-muted-foreground text-xs">
                satisfaction · {data.total} ratings
              </p>
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <span className="flex items-center gap-2 text-green-700 dark:text-green-400">
                <ThumbsUp className="size-4" />
                {data.positive}
              </span>
              <span className="text-destructive flex items-center gap-2">
                <ThumbsDown className="size-4" />
                {data.negative}
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
