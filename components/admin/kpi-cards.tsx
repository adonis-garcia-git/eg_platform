"use client";

import { CheckCircle, MessageSquare, Target, TrendingDown, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface KpiCardsProps {
  data: {
    totalQueries: number;
    uniqueSessions: number;
    answerRate: number;
    avgConfidence: number;
    queryChange: number;
  } | undefined;
}

const kpiConfig = [
  {
    key: "totalQueries" as const,
    label: "Total Queries",
    icon: MessageSquare,
    format: (v: number) => v.toLocaleString(),
  },
  {
    key: "uniqueSessions" as const,
    label: "Unique Sessions",
    icon: Users,
    format: (v: number) => v.toLocaleString(),
  },
  {
    key: "answerRate" as const,
    label: "Answer Rate",
    icon: CheckCircle,
    format: (v: number) => `${Math.round(v * 100)}%`,
  },
  {
    key: "avgConfidence" as const,
    label: "Avg Confidence",
    icon: Target,
    format: (v: number) => v.toFixed(2),
  },
] as const;

export function KpiCards({ data }: KpiCardsProps) {
  if (data === undefined) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent>
              <Skeleton className="h-24 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {kpiConfig.map((kpi) => {
        const Icon = kpi.icon;
        const value = data[kpi.key];

        return (
          <Card key={kpi.key}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Icon className="text-muted-foreground size-4" />
                <CardTitle className="text-sm font-medium">
                  {kpi.label}
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-end justify-between">
                <span className="text-2xl font-bold">{kpi.format(value)}</span>
                <TrendBadge change={data.queryChange} />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function TrendBadge({ change }: { change: number }) {
  if (change > 0) {
    return (
      <Badge
        variant="outline"
        className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
      >
        <TrendingUp className="size-3" />
        +{change}%
      </Badge>
    );
  }

  if (change < 0) {
    return (
      <Badge
        variant="outline"
        className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
      >
        <TrendingDown className="size-3" />
        {change}%
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="text-muted-foreground"
    >
      N/A
    </Badge>
  );
}
