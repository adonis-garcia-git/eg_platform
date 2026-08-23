"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface UsageRow {
  documentId: string;
  title: string;
  count: number;
}

export function DocumentUsageCard({ data }: { data: UsageRow[] | undefined }) {
  const max = data && data.length > 0 ? data[0].count : 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Document usage</CardTitle>
        <CardDescription>
          How often each document was cited in answers
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data === undefined ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <p className="text-muted-foreground text-sm italic">
            No documents have been cited yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.slice(0, 8).map((row) => (
              <li key={row.documentId} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="truncate">{row.title}</span>
                  <span className="text-muted-foreground ml-2 shrink-0 text-xs">
                    {row.count} answer{row.count === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="bg-muted h-1.5 overflow-hidden rounded-full">
                  <div
                    className="bg-primary h-full"
                    style={{ width: `${Math.round((row.count / max) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
