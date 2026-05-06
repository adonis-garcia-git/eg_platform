/**
 * EG Platform — Component Reference Sheet
 * Copy-paste ready TSX snippets for key components.
 * These are implementation stubs — wire up to your Convex data.
 */

// ─── EggbertLogo ────────────────────────────────────────────────────────────
// File: components/ui/eggbert-logo.tsx

export function EggbertLogo({
  size = 32,
  bg = "#57068C",
}: {
  size?: number;
  bg?: string;
}) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50% 50% 45% 45%",
        background: bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 22 22" fill="none">
        <circle cx="8"  cy="12" r="2" fill="white" opacity="0.9" />
        <circle cx="14" cy="12" r="2" fill="white" opacity="0.9" />
        <path
          d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3"
          stroke="white" strokeWidth="1.5" strokeLinecap="round"
        />
        <path
          d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z"
          stroke="white" strokeWidth="1.4" fill="none"
        />
      </svg>
    </div>
  );
}


// ─── SourceBadge ─────────────────────────────────────────────────────────────
// File: components/ui/source-badge.tsx
// Usage: below assistant message content

import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

interface SourceBadgeProps {
  label: string;
  page?: number;
  active?: boolean;
  onClick?: () => void;
}

export function SourceBadge({ label, page, active, onClick }: SourceBadgeProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border",
        "text-[11px] font-semibold font-mono transition-all cursor-pointer",
        active
          ? "border-violet-500 bg-violet-100 text-violet-700"
          : "border-violet-200 bg-violet-50 text-violet-700 hover:border-violet-400"
      )}
    >
      <FileText size={10} />
      {label}
      {page && <span className="opacity-60">p.{page}</span>}
    </button>
  );
}


// ─── FallbackMessage ─────────────────────────────────────────────────────────
// File: components/chat/fallback-message.tsx
// Usage: render instead of ChatMessage when answer is a fallback

import { EggbertLogo } from "@/components/ui/eggbert-logo";

export function FallbackMessage() {
  return (
    <div className="flex items-start gap-2.5">
      <EggbertLogo size={28} bg="#9CA3AF" />
      <div className="flex-1 px-[18px] py-3.5 rounded-[4px_12px_12px_12px] bg-gray-50 border border-border">
        <p className="text-[15px] text-foreground leading-relaxed mb-3">
          I wasn't able to find a confident answer to that in the uploaded EG 1004 course materials.
        </p>
        <ul className="flex flex-col gap-1.5">
          {[
            "Check the course syllabus on Brightspace",
            "Ask your lab instructor or TA",
            "Post in the course discussion board",
          ].map((s) => (
            <li key={s} className="flex items-center gap-2 text-[13px] text-muted-foreground">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-200 shrink-0" />
              {s}
            </li>
          ))}
        </ul>
        <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200">
          <span className="text-[11px] font-bold text-amber-700">⚠ Fallback response</span>
        </div>
      </div>
    </div>
  );
}


// ─── StatCard ────────────────────────────────────────────────────────────────
// File: components/admin/stat-card.tsx
// Usage: KPI row on dashboard

interface StatCardProps {
  label: string;
  value: string;
  delta?: number;
  sub?: string;
  accent?: string;
}

export function StatCard({ label, value, delta, sub, accent }: StatCardProps) {
  const up = delta !== undefined && delta > 0;
  return (
    <div className="flex-1 bg-white border border-border rounded-xl p-[22px]">
      <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground mb-2">
        {label}
      </div>
      <div
        className="text-[28px] font-bold tracking-tight"
        style={{ color: accent ?? "var(--foreground)" }}
      >
        {value}
      </div>
      <div className="flex items-center gap-1.5 text-xs mt-1.5 text-muted-foreground">
        {delta !== undefined && (
          <span style={{ color: up ? "#16A34A" : "#DC2626" }} className="font-semibold">
            {up ? "↑" : "↓"} {Math.abs(delta)}%
          </span>
        )}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}


// ─── DocTypeIcon ──────────────────────────────────────────────────────────────
// File: components/admin/doc-type-icon.tsx
// Usage: first column of documents table

import { FileText } from "lucide-react";

const TYPE_COLORS: Record<string, { accent: string; light: string; text: string }> = {
  Syllabus:     { accent: "#57068C", light: "#EDE9FE", text: "#5B21B6" },
  "Lab Manual": { accent: "#1D4ED8", light: "#DBEAFE", text: "#1D4ED8" },
  Lecture:      { accent: "#15803D", light: "#F0FDF4", text: "#15803D" },
  Lab:          { accent: "#B45309", light: "#FEF3C7", text: "#B45309" },
  Rubric:       { accent: "#BE123C", light: "#FFF1F2", text: "#BE123C" },
};

export function DocTypeIcon({
  type,
  customColors,
  size = 36,
  onClick,
}: {
  type: string;
  customColors?: Record<string, { accent: string; light: string; text: string }>;
  size?: number;
  onClick?: () => void;
}) {
  const all = { ...TYPE_COLORS, ...customColors };
  const color = all[type] ?? { accent: "#6B7280", light: "#F3F4F6", text: "#374151" };
  const letter = (type ?? "?")[0].toUpperCase();

  return (
    <div
      onClick={onClick}
      style={{
        width: size, height: size, borderRadius: 8,
        background: color.light,
        border: `1px solid ${color.accent}33`,
        display: "flex", alignItems: "center", justifyContent: "center",
        flexShrink: 0, cursor: onClick ? "pointer" : "default",
        position: "relative",
      }}
    >
      <FileText size={size * 0.45} style={{ color: color.accent, opacity: 0.7 }} />
      <span
        style={{
          position: "absolute", bottom: 3, right: 4,
          fontSize: size * 0.22, fontWeight: 800, color: color.accent,
          fontFamily: "'DM Sans', sans-serif", lineHeight: 1,
        }}
      >
        {letter}
      </span>
    </div>
  );
}


// ─── AdminHeader ──────────────────────────────────────────────────────────────
// File: components/admin/admin-header.tsx
// Usage: top of every admin page

import { ReactNode } from "react";

interface AdminHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function AdminHeader({ title, subtitle, actions }: AdminHeaderProps) {
  return (
    <div className="flex items-start justify-between px-8 py-6 bg-white border-b border-border">
      <div>
        <h1 className="text-[22px] font-bold text-foreground tracking-tight">{title}</h1>
        {subtitle && (
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}


// ─── BulkActionBar ────────────────────────────────────────────────────────────
// File: components/admin/bulk-action-bar.tsx
// Usage: documents page, appears when rows are selected

import { RefreshCw, Trash2 } from "lucide-react";

interface BulkActionBarProps {
  count: number;
  typeOptions: string[];
  onReindex: () => void;
  onChangeType: (type: string) => void;
  onDelete: () => void;
  onClear: () => void;
}

export function BulkActionBar({
  count, typeOptions, onReindex, onChangeType, onDelete, onClear
}: BulkActionBarProps) {
  return (
    <div className="flex items-center gap-2.5 px-4 py-3 rounded-[10px] bg-violet-100 border border-violet-200 animate-fade-in-up">
      <span className="text-sm font-bold text-primary">{count} selected</span>
      <div className="w-px h-4 bg-violet-200" />
      <button
        onClick={onReindex}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold"
      >
        <RefreshCw size={12} /> Re-index all
      </button>
      <select
        onChange={(e) => { if (e.target.value) { onChangeType(e.target.value); e.target.value = ""; } }}
        className="border border-violet-200 bg-white text-xs font-bold text-primary rounded-lg px-3 py-1.5 outline-none cursor-pointer"
      >
        <option value="">Change type…</option>
        {typeOptions.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <button
        onClick={onDelete}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-bold"
      >
        <Trash2 size={12} /> Delete
      </button>
      <button onClick={onClear} className="ml-auto text-xs text-muted-foreground">
        ✕ Clear
      </button>
    </div>
  );
}
