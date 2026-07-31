"use client";

import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AXIS_TICK,
  AXIS_LINE,
  CHART_ANSWERED,
  CHART_DEEMPHASIZED,
  ChartTooltipFrame,
} from "@/components/admin/chart-theme";

const PEAK_START = 8;
const PEAK_END = 17;

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: { hour: number; count: number } }>;
}) {
  if (!active || !payload?.[0]) return null;
  const { hour, count } = payload[0].payload;
  const hourLabel =
    hour === 0
      ? "12 AM"
      : hour < 12
        ? `${hour} AM`
        : hour === 12
          ? "12 PM"
          : `${hour - 12} PM`;
  return (
    <ChartTooltipFrame>
      <div className="font-semibold text-foreground">{hourLabel}</div>
      <div className="text-muted-foreground tabular-nums">
        {count} {count === 1 ? "query" : "queries"}
      </div>
    </ChartTooltipFrame>
  );
}

interface HourlyChartProps {
  data?: Array<{ hour: number; count: number }>;
}

export function HourlyChart({ data }: HourlyChartProps) {
  const chartData =
    data ??
    Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="mb-1 text-[15px] font-bold tracking-tight text-foreground">
        Queries by Hour of Day
      </div>
      <p className="mb-4 text-xs text-muted-foreground">
        Total over last 7 days · Peak hours in violet
      </p>
      <div className="h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
          >
            <XAxis
              dataKey="hour"
              tickLine={false}
              axisLine={AXIS_LINE}
              tick={AXIS_TICK}
              interval={1}
              tickFormatter={(h: number) => {
                if (h === 0) return "12a";
                if (h === 12) return "12p";
                return h < 12 ? `${h}a` : `${h - 12}p`;
              }}
            />
            <YAxis hide />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: "transparent" }} />
            <Bar dataKey="count" radius={[3, 3, 0, 0]} minPointSize={2}>
              {chartData.map((d) => {
                const peak = d.hour >= PEAK_START && d.hour <= PEAK_END;
                return (
                  <Cell
                    key={d.hour}
                    fill={peak ? CHART_ANSWERED : CHART_DEEMPHASIZED}
                    fillOpacity={peak ? 0.9 : 0.8}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
