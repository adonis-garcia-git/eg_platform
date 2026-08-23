"use client";

import { Fragment, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { ChevronDown, ChevronRight, Download, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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
import { humanizeClusterLabel } from "@/lib/display-hygiene";

interface ClusterTableProps {
  clusters: Array<{
    _id: string;
    label: string;
    canonicalQuestion: string;
    count: number;
    answeredCount: number;
    unansweredCount: number;
    answeredPercent: number;
    avgConfidence: number;
    lastUpdated: number;
  }> | undefined;
  onExportCsv: () => void;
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

export function ClusterTable({ clusters, onExportCsv }: ClusterTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (clusters === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Question Clusters</CardTitle>
          <CardAction>
            <Button variant="outline" size="sm" disabled>
              <Download />
              Export CSV
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Topic Label</TableHead>
                  <TableHead>Total Queries</TableHead>
                  <TableHead>Answered %</TableHead>
                  <TableHead>Avg Confidence</TableHead>
                  <TableHead>Last Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Skeleton className="h-4 w-4" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-36" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-12" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-28" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-5 w-16" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-24" />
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

  if (clusters.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Question Clusters</CardTitle>
          <CardAction>
            <Button variant="outline" size="sm" disabled>
              <Download />
              Export CSV
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center rounded-md border border-dashed py-16 text-center">
            <Layers className="text-muted-foreground mb-4 size-12" />
            <h3 className="text-lg font-medium">No question clusters yet</h3>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">
              Clusters are generated automatically by the scheduled clustering
              pipeline once enough questions have been asked.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Question Clusters</CardTitle>
        <CardAction>
          <Button variant="outline" size="sm" onClick={onExportCsv}>
            <Download />
            Export CSV
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Topic Label</TableHead>
                <TableHead>Total Queries</TableHead>
                <TableHead>Answered %</TableHead>
                <TableHead>Avg Confidence</TableHead>
                <TableHead>Last Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clusters.map((cluster) => {
                const isExpanded = expandedId === cluster._id;

                return (
                  <Fragment key={cluster._id}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : cluster._id)
                      }
                    >
                      <TableCell>
                        {isExpanded ? (
                          <ChevronDown className="text-muted-foreground size-4" />
                        ) : (
                          <ChevronRight className="text-muted-foreground size-4" />
                        )}
                      </TableCell>
                      <TableCell className="font-medium">
                        {humanizeClusterLabel(cluster.label)}
                      </TableCell>
                      <TableCell>{cluster.count}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress
                            value={cluster.answeredPercent}
                            className="w-20"
                          />
                          <span className="text-muted-foreground text-sm tabular-nums">
                            {cluster.answeredPercent}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <ConfidenceBadge value={cluster.avgConfidence} />
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDistanceToNow(cluster.lastUpdated, {
                          addSuffix: true,
                        })}
                      </TableCell>
                    </TableRow>
                    {isExpanded && (
                      <TableRow key={`${cluster._id}-detail`}>
                        <TableCell colSpan={6}>
                          <div className="bg-muted/50 rounded-md p-4">
                            <div className="space-y-2 text-sm">
                              <div>
                                <span className="font-medium">
                                  Canonical Question:
                                </span>{" "}
                                <span className="text-muted-foreground">
                                  {cluster.canonicalQuestion}
                                </span>
                              </div>
                              <div className="flex gap-6">
                                <div>
                                  <span className="font-medium">
                                    Answered:
                                  </span>{" "}
                                  <span className="text-muted-foreground">
                                    {cluster.answeredCount}
                                  </span>
                                </div>
                                <div>
                                  <span className="font-medium">
                                    Unanswered:
                                  </span>{" "}
                                  <span className="text-muted-foreground">
                                    {cluster.unansweredCount}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
