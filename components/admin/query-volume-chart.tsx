"use client";

import { format, parseISO } from "date-fns";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AXIS_TICK,
  AXIS_LINE,
  GRID_STROKE,
  CHART_ANSWERED,
  CHART_UNANSWERED,
  ChartTooltipFrame,
  ChartTooltipRow,
} from "@/components/admin/chart-theme";

interface QueryVolumeChartProps {
  data: Array<{ date: string; answered: number; unanswered: number }> | undefined;
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload || !label) return null;

  return (
    <ChartTooltipFrame>
      <p className="mb-1 font-medium">
        {format(parseISO(label), "MMM d, yyyy")}
      </p>
      {payload.map((entry) => (
        <ChartTooltipRow
          key={entry.name}
          color={entry.color}
          label={entry.name}
          value={entry.value}
        />
      ))}
    </ChartTooltipFrame>
  );
}

export function QueryVolumeChart({ data }: QueryVolumeChartProps) {
  if (data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Query Volume</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[300px] w-full" />
        </CardContent>
      </Card>
    );
  }

  // Trim empty leading days — a range that starts before the course went
  // live otherwise renders as a long flat run-in.
  const firstActive = data.findIndex(
    (d) => d.answered > 0 || d.unanswered > 0
  );
  const trimmed = firstActive > 0 ? data.slice(firstActive) : data;

  const isEmpty =
    firstActive === -1 ||
    trimmed.length === 0;

  if (isEmpty) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Query Volume</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-[300px] items-center justify-center">
            <p className="text-muted-foreground text-sm">No query data yet</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Query Volume</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={trimmed}>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke={GRID_STROKE}
              vertical={false}
            />
            <XAxis
              dataKey="date"
              tickFormatter={(value: string) =>
                format(parseISO(value), "MMM d")
              }
              tick={AXIS_TICK}
              axisLine={AXIS_LINE}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="answered"
              stackId="1"
              stroke={CHART_ANSWERED}
              fill={CHART_ANSWERED}
              fillOpacity={0.45}
            />
            <Area
              type="monotone"
              dataKey="unanswered"
              stackId="1"
              stroke={CHART_UNANSWERED}
              fill={CHART_UNANSWERED}
              fillOpacity={0.45}
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
