"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { CheckCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CONFIDENCE_THRESHOLDS } from "@/lib/constants";

interface UnansweredQueueProps {
  data: Array<{
    _id: string;
    question: string;
    timesAsked: number;
    avgConfidence: number;
    lastAsked: number;
  }> | undefined;
}

function ConfidenceBadge({ value }: { value: number }) {
  if (value >= CONFIDENCE_THRESHOLDS.high) {
    return (
      <Badge
        variant="outline"
        className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
      >
        High
      </Badge>
    );
  }

  if (value >= CONFIDENCE_THRESHOLDS.medium) {
    return (
      <Badge
        variant="outline"
        className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
      >
        Medium
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
    >
      Low
    </Badge>
  );
}

export function UnansweredQueue({ data }: UnansweredQueueProps) {
  if (data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Unanswered Questions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Question</TableHead>
                  <TableHead>Times Asked</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Last Asked</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Skeleton className="h-4 w-48" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-8" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-5 w-16" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-8 w-24" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (data.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Unanswered Questions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-12 text-center">
            <CheckCircle className="mb-4 size-12 text-green-500 dark:text-green-400" />
            <h3 className="text-lg font-medium">All questions are answered!</h3>
            <p className="text-muted-foreground mt-1 text-sm">
              There are no unanswered questions at this time.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Unanswered Questions</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Question</TableHead>
                <TableHead>Times Asked</TableHead>
                <TableHead>Confidence</TableHead>
                <TableHead>Last Asked</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((item) => (
                <TableRow key={item._id}>
                  <TableCell className="max-w-xs truncate font-medium">
                    {item.question}
                  </TableCell>
                  <TableCell>{item.timesAsked}</TableCell>
                  <TableCell>
                    <ConfidenceBadge value={item.avgConfidence} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDistanceToNow(item.lastAsked, { addSuffix: true })}
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" asChild>
                      <Link href="/admin/documents">Upload Doc</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
