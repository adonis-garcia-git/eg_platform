"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type RangePreset = "7d" | "30d" | "90d";

export function getDateRange(preset: RangePreset): { from: number; to: number } {
  const to = Date.now();
  const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
  const from = to - days * 24 * 60 * 60 * 1000;
  return { from, to };
}

interface DateRangePickerProps {
  value: RangePreset;
  onChange: (value: RangePreset) => void;
}

export function DateRangePicker({ value, onChange }: DateRangePickerProps) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as RangePreset)}>
      <SelectTrigger size="sm" className="w-[140px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="7d">Last 7 days</SelectItem>
        <SelectItem value="30d">Last 30 days</SelectItem>
        <SelectItem value="90d">Last 90 days</SelectItem>
      </SelectContent>
    </Select>
  );
}
