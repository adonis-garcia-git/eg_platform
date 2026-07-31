"use client";

import { HelpCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { humanizeClusterLabel } from "@/lib/display-hygiene";

interface TrendingQuestionsProps {
  data: Array<{ _id: string; label: string; count: number; barPercent: number }> | undefined;
}

export function TrendingQuestions({ data }: TrendingQuestionsProps) {
  if (data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Trending Questions</CardTitle>
          <CardDescription>Most frequently asked questions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-4 w-5" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-2 w-24" />
                <Skeleton className="h-4 w-10" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (data.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Trending Questions</CardTitle>
          <CardDescription>Most frequently asked questions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <HelpCircle className="text-muted-foreground mb-4 size-12" />
            <p className="text-muted-foreground text-sm">
              No trending questions yet
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Trending Questions</CardTitle>
        <CardDescription>Most frequently asked questions</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {data.map((item, index) => (
            <div key={item._id} className="flex items-center gap-3">
              <span className="text-muted-foreground w-5 text-right text-sm">
                {index + 1}
              </span>
              <span className="flex-1 truncate text-sm">
                {humanizeClusterLabel(item.label)}
              </span>
              <div className="w-24">
                <div className="bg-muted h-2 rounded-full">
                  <div
                    className="bg-primary h-2 rounded-full"
                    style={{ width: `${item.barPercent}%` }}
                  />
                </div>
              </div>
              <span className="text-muted-foreground w-10 text-right text-sm tabular-nums">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
