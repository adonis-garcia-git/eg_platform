"use client";

import { useMemo } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CHART_COLORS,
  ChartTooltipFrame,
} from "@/components/admin/chart-theme";

interface TopicDistributionChartProps {
  data: Array<{ name: string; value: number }> | undefined;
}

// Violet ramp first; overflow categories reuse the ramp at reduced opacity
// instead of drifting into off-palette grays.
function sliceStyle(index: number): { fill: string; opacity: number } {
  const fill = CHART_COLORS[index % CHART_COLORS.length];
  const cycle = Math.floor(index / CHART_COLORS.length);
  return { fill, opacity: cycle === 0 ? 1 : 0.55 };
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; payload: { name: string } }>;
}) {
  if (!active || !payload || !payload[0]) return null;

  const entry = payload[0];
  return (
    <ChartTooltipFrame>
      <p className="font-medium">{entry.payload.name}</p>
      <p className="text-muted-foreground">{entry.value} queries</p>
    </ChartTooltipFrame>
  );
}

function CenterLabel({ viewBox, total }: { viewBox?: { cx: number; cy: number }; total: number }) {
  if (!viewBox) return null;
  const { cx, cy } = viewBox;
  return (
    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">
      <tspan
        x={cx}
        dy="-0.5em"
        className="fill-foreground text-2xl font-bold"
      >
        {total}
      </tspan>
      <tspan
        x={cx}
        dy="1.5em"
        className="fill-muted-foreground text-xs"
      >
        total
      </tspan>
    </text>
  );
}

export function TopicDistributionChart({ data }: TopicDistributionChartProps) {
  const total = useMemo(
    () => (data ? data.reduce((sum, d) => sum + d.value, 0) : 0),
    [data]
  );

  if (data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Topic Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex justify-center">
            <Skeleton className="h-[200px] w-[200px] rounded-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (data.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Topic Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-[280px] items-center justify-center">
            <p className="text-muted-foreground text-sm">No topic data yet</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Topic Distribution</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={280}>
          <PieChart>
            <Pie
              data={data}
              innerRadius={60}
              outerRadius={90}
              paddingAngle={2}
              dataKey="value"
            >
              {data.map((_, index) => {
                const s = sliceStyle(index);
                return (
                  <Cell
                    key={index}
                    fill={s.fill}
                    fillOpacity={s.opacity}
                    stroke="none"
                  />
                );
              })}
              <CenterLabel total={total} />
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2">
          {data.map((item, index) => {
            const s = sliceStyle(index);
            return (
              <div key={item.name} className="flex items-center gap-1.5 text-sm">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: s.fill, opacity: s.opacity }}
                />
                <span className="text-muted-foreground">{item.name}</span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
