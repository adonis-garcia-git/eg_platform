"use client";

import { formatDistanceToNow } from "date-fns";
import { ThumbsDown } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface NegativeRow {
  _id: string;
  createdAt: number;
  comment?: string;
  question?: string;
  assistantSnippet?: string;
}

export function RecentNegativeFeedback({
  data,
}: {
  data: NegativeRow[] | undefined;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ThumbsDown className="text-destructive size-4" />
          Recent thumbs-down
        </CardTitle>
        <CardDescription>
          The most recent answers students rated negatively
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data === undefined ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <p className="text-muted-foreground text-sm italic">
            No negative feedback yet.
          </p>
        ) : (
          <ul className="space-y-4">
            {data.map((row) => (
              <li key={row._id} className="rounded-md border p-3 text-sm">
                <p className="text-muted-foreground text-xs">
                  {formatDistanceToNow(row.createdAt, { addSuffix: true })}
                </p>
                {row.question ? (
                  <p className="mt-1 font-medium">Q: {row.question}</p>
                ) : null}
                {row.assistantSnippet ? (
                  <p className="text-muted-foreground mt-1 line-clamp-3">
                    A: {row.assistantSnippet}
                    {row.assistantSnippet.length === 240 ? "…" : ""}
                  </p>
                ) : null}
                {row.comment ? (
                  <p className="bg-muted mt-2 rounded p-2 text-xs italic">
                    “{row.comment}”
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
