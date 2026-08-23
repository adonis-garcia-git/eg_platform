"use client";

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  hint?: string;
  format?: (v: number) => string;
  onChange: (next: number) => void;
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step,
  hint,
  format,
  onChange,
}: SliderRowProps) {
  const pct = ((value - min) / (max - min)) * 100;
  const display = format ? format(value) : String(value);

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <label className="text-xs font-bold tracking-[0.02em] text-foreground">
          {label}
        </label>
        <span className="font-mono text-[13px] font-bold text-primary">
          {display}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="settings-slider h-1 w-full cursor-pointer appearance-none rounded-full outline-none"
        style={{
          background: `linear-gradient(to right, var(--primary) 0%, var(--primary) ${pct}%, var(--border) ${pct}%, var(--border) 100%)`,
        }}
      />
      {hint && (
        <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>
      )}
    </div>
  );
}
