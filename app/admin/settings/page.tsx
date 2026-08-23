"use client";

import { useEffect, useMemo, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { api } from "@/convex/_generated/api";
import { AdminHeader } from "@/components/admin/admin-header";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FieldRow,
  SettingsCard,
} from "@/components/admin/settings/settings-card";
import { PillToggleRow } from "@/components/admin/settings/pill-toggle";
import { SegmentedControl } from "@/components/admin/settings/segmented-control";
import { SliderRow } from "@/components/admin/settings/slider-row";
import { WipeConfirmDialog } from "@/components/admin/settings/wipe-confirm-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const DEFAULT_SYSTEM_PROMPT =
  "You are Eggbert, a helpful and concise assistant for NYU Tandon's EG 1004 (Introduction to Engineering & Design). Answer questions strictly using the provided course materials. Always cite the document and section. If the answer is not in the materials, say so honestly and suggest where the student might look.";

type FallbackBehavior = "eggbert" | "strict" | "general";

interface Draft {
  semester: string;
  systemPrompt: string;
  topK: number;
  similarityThreshold: number;
  mqExpansions: number;
  llmRerank: boolean;
  semanticCache: boolean;
  verifyCitations: boolean;
  trackStudentProfiles: boolean;
  answerModel: string;
  rerankModel: string;
  temperature: number;
  maxOutputTokens: number;
  streaming: boolean;
  perStudentPerDay: number;
  perStudentPerMinute: number;
  profanityFilter: boolean;
  hardCourseCap: boolean;
  fallbackBehavior: FallbackBehavior;
  followUpEnabled: boolean;
  requireFeedback: boolean;
}

const DEFAULT_DRAFT: Draft = {
  semester: "",
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  topK: 8,
  similarityThreshold: 0.4,
  mqExpansions: 3,
  llmRerank: true,
  semanticCache: true,
  verifyCitations: true,
  trackStudentProfiles: true,
  answerModel: "",
  rerankModel: "",
  temperature: 0.2,
  maxOutputTokens: 800,
  streaming: true,
  perStudentPerDay: 50,
  perStudentPerMinute: 5,
  profanityFilter: true,
  hardCourseCap: true,
  fallbackBehavior: "eggbert",
  followUpEnabled: true,
  requireFeedback: false,
};

export default function SettingsPage() {
  const course = useQuery(api.courses.getActive);
  const stats = useQuery(
    api.courses.getStats,
    course ? { courseId: course._id } : "skip"
  );

  const updateSettings = useMutation(api.courses.updateSettings);
  const updateSemester = useMutation(api.courses.updateSemester);
  const clearCache = useMutation(api.cache.clearByCourse);
  const wipeHistory = useMutation(api.conversations.wipeForCourse);
  const reprocessCourse = useAction(api.ingest.reprocessCourse);

  const [draft, setDraft] = useState<Draft>(DEFAULT_DRAFT);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [reembedBusy, setReembedBusy] = useState(false);
  const [clearCacheBusy, setClearCacheBusy] = useState(false);

  const initialDraft: Draft | null = useMemo(() => {
    if (!course) return null;
    const s = course.settings;
    return {
      semester: course.semester,
      systemPrompt: s.systemPrompt || DEFAULT_SYSTEM_PROMPT,
      topK: s.topK,
      similarityThreshold: s.similarityThreshold,
      mqExpansions: s.mqExpansions ?? 3,
      llmRerank: s.llmRerank ?? true,
      semanticCache: s.semanticCache ?? true,
      verifyCitations: s.verifyCitations ?? true,
      trackStudentProfiles: s.trackStudentProfiles ?? true,
      answerModel: s.answerModel ?? "",
      rerankModel: s.utilityModel ?? "",
      temperature: s.temperature ?? 0.2,
      maxOutputTokens: s.maxOutputTokens ?? 800,
      streaming: s.streaming ?? true,
      perStudentPerDay: s.maxQueriesPerDay,
      perStudentPerMinute: s.perStudentPerMinute ?? 5,
      profanityFilter: s.profanityFilter ?? true,
      hardCourseCap: s.hardCourseCap ?? true,
      fallbackBehavior: s.fallbackBehavior ?? "eggbert",
      followUpEnabled: s.followUpEnabled ?? true,
      requireFeedback: s.requireFeedback ?? false,
    };
  }, [course]);

  useEffect(() => {
    if (initialDraft) setDraft(initialDraft);
  }, [initialDraft]);

  const isDirty = useMemo(() => {
    if (!initialDraft) return false;
    return JSON.stringify(initialDraft) !== JSON.stringify(draft);
  }, [initialDraft, draft]);

  function patch<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  }

  function discard() {
    if (initialDraft) setDraft(initialDraft);
    setSaved(false);
  }

  async function handleSave() {
    if (!course || !isDirty) return;

    if (!draft.semester.trim()) {
      toast.error("Semester cannot be empty");
      return;
    }
    if (!draft.systemPrompt.trim()) {
      toast.error("System prompt cannot be empty");
      return;
    }
    if (draft.topK < 1) {
      toast.error("Top K must be at least 1");
      return;
    }
    if (draft.maxOutputTokens < 100) {
      toast.error("Max output tokens must be at least 100");
      return;
    }
    if (draft.temperature < 0 || draft.temperature > 1) {
      toast.error("Temperature must be between 0 and 1");
      return;
    }

    setSaving(true);
    try {
      if (draft.semester !== course.semester) {
        await updateSemester({
          courseId: course._id,
          semester: draft.semester,
        });
      }
      await updateSettings({
        courseId: course._id,
        settings: {
          maxQueriesPerDay: draft.perStudentPerDay,
          systemPrompt: draft.systemPrompt,
          topK: draft.topK,
          similarityThreshold: draft.similarityThreshold,
          embeddingModel: course.settings.embeddingModel,
          embeddingDimensions: course.settings.embeddingDimensions,
          answerModel: draft.answerModel || undefined,
          utilityModel: draft.rerankModel || undefined,
          mqExpansions: draft.mqExpansions,
          llmRerank: draft.llmRerank,
          semanticCache: draft.semanticCache,
          verifyCitations: draft.verifyCitations,
          trackStudentProfiles: draft.trackStudentProfiles,
          temperature: draft.temperature,
          maxOutputTokens: draft.maxOutputTokens,
          streaming: draft.streaming,
          perStudentPerMinute: draft.perStudentPerMinute,
          profanityFilter: draft.profanityFilter,
          hardCourseCap: draft.hardCourseCap,
          fallbackBehavior: draft.fallbackBehavior,
          followUpEnabled: draft.followUpEnabled,
          requireFeedback: draft.requireFeedback,
        },
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save settings"
      );
    } finally {
      setSaving(false);
    }
  }

  if (course === undefined) {
    return (
      <div className="min-h-screen bg-secondary">
        <AdminHeader title="Settings" />
        <div className="space-y-3 p-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (course === null) {
    return (
      <div className="min-h-screen bg-secondary">
        <AdminHeader title="Settings" />
        <div className="px-8 py-24 text-center text-sm text-muted-foreground">
          No active course.
        </div>
      </div>
    );
  }

  const lastEditAt = course.settings.lastSettingsEditAt;
  const characterCount = draft.systemPrompt.length;
  const wordCount = draft.systemPrompt.split(/\s+/).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-secondary">
      <AdminHeader
        title="Settings"
        subtitle={`Course-wide configuration for ${course.code}`}
        actions={
          <Button
            onClick={handleSave}
            disabled={!isDirty || saving}
            className={cn(saved && "bg-green-600 text-white hover:bg-green-700")}
          >
            {saving && <Loader2 className="animate-spin" size={14} />}
            {saved ? "✓ Saved" : "Save Settings"}
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 px-8 py-6 lg:grid-cols-2">
        {/* 1. Course Info — full width */}
        <div className="lg:col-span-2">
          <SettingsCard
            title="Course Info"
            description="Read-only course details"
          >
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              <FieldRow label="Name">
                <ReadOnly>{course.name}</ReadOnly>
              </FieldRow>
              <FieldRow label="Code">
                <ReadOnly>{course.code}</ReadOnly>
              </FieldRow>
              <FieldRow label="Semester">
                <input
                  value={draft.semester}
                  onChange={(e) => patch("semester", e.target.value)}
                  placeholder="Spring 2026"
                  className="w-full rounded-lg border-[1.5px] border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </FieldRow>
              <FieldRow label="Active students">
                <ReadOnly mono>
                  {stats === undefined ? "—" : stats.activeStudents}
                </ReadOnly>
              </FieldRow>
              <FieldRow label="Documents indexed">
                <ReadOnly>
                  {stats === undefined ? "—" : stats.docsIndexed}
                </ReadOnly>
              </FieldRow>
              <FieldRow label="Chunks in vector store">
                <ReadOnly>
                  {stats === undefined ? "—" : stats.chunks}
                </ReadOnly>
              </FieldRow>
            </div>
          </SettingsCard>
        </div>

        {/* 2. System Prompt — full width */}
        <div className="lg:col-span-2">
          <SettingsCard
            title="System Prompt"
            description="The base instructions sent to the LLM with every query"
          >
            <textarea
              value={draft.systemPrompt}
              onChange={(e) => patch("systemPrompt", e.target.value)}
              rows={8}
              className="w-full resize-y rounded-lg border-[1.5px] border-border bg-card px-3.5 py-2.5 font-mono text-[13px] leading-[1.55] outline-none focus:border-primary"
            />
            <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground/70">
              <span>
                {characterCount.toLocaleString()} characters · {wordCount} words
                {lastEditAt && (
                  <>
                    {" · "}
                    Last edited{" "}
                    {formatDistanceToNow(lastEditAt, { addSuffix: true })}
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => patch("systemPrompt", DEFAULT_SYSTEM_PROMPT)}
                className="font-semibold text-primary"
              >
                Restore default →
              </button>
            </div>
          </SettingsCard>
        </div>

        {/* 3. RAG Configuration */}
        <SettingsCard
          title="RAG Configuration"
          description="Tuning parameters for retrieval-augmented generation"
        >
          <div className="flex flex-col gap-[22px]">
            <SliderRow
              label="Top K (chunks retrieved)"
              value={draft.topK}
              min={1}
              max={20}
              step={1}
              hint="Higher = more context but slower & more $.  Default: 8"
              onChange={(v) => patch("topK", v)}
            />
            <SliderRow
              label="Similarity threshold"
              value={draft.similarityThreshold}
              min={0}
              max={1}
              step={0.01}
              format={(v) => v.toFixed(2)}
              hint="Below this score, chunks are dropped. Lower = more lenient retrieval."
              onChange={(v) => patch("similarityThreshold", v)}
            />
            <SliderRow
              label="Multi-query expansions"
              value={draft.mqExpansions}
              min={1}
              max={8}
              step={1}
              hint="How many paraphrased queries Haiku generates before retrieval."
              onChange={(v) => patch("mqExpansions", v)}
            />
            <PillToggleRow
              title="LLM rerank"
              description="Use Haiku to rerank top-K candidates for relevance."
              checked={draft.llmRerank}
              onChange={(v) => patch("llmRerank", v)}
            />
            <PillToggleRow
              title="Semantic answer cache"
              description="Cache similar questions for 24h. Saves cost and latency."
              checked={draft.semanticCache}
              onChange={(v) => patch("semanticCache", v)}
            />
            <PillToggleRow
              title="Verify citations"
              description="Before showing an answer, check each [n] citation against its source and regenerate once if unsupported. Higher trust, adds latency."
              checked={draft.verifyCitations}
              onChange={(v) => patch("verifyCitations", v)}
            />
            <PillToggleRow
              title="Track student weak spots"
              description="Record which topics each student revisits, so they see their own review suggestions and staff see aggregate trends. Students only ever see their own data."
              checked={draft.trackStudentProfiles}
              onChange={(v) => patch("trackStudentProfiles", v)}
            />
          </div>
        </SettingsCard>

        {/* 4. Models */}
        <SettingsCard
          title="Models"
          description="Override the default Anthropic model IDs used for this course. Leave blank to use platform defaults."
        >
          <div className="flex flex-col gap-4">
            <FieldRow label="Answer model" hint="default: claude-sonnet-4-6">
              <input
                value={draft.answerModel}
                onChange={(e) => patch("answerModel", e.target.value)}
                placeholder="claude-sonnet-4-6"
                className="w-full rounded-lg border-[1.5px] border-border bg-card px-3 py-2 font-mono text-sm outline-none focus:border-primary"
              />
            </FieldRow>
            <FieldRow
              label="Rerank / expansion model"
              hint="default: claude-haiku-4-5-20251001"
            >
              <input
                value={draft.rerankModel}
                onChange={(e) => patch("rerankModel", e.target.value)}
                placeholder="claude-haiku-4-5-20251001"
                className="w-full rounded-lg border-[1.5px] border-border bg-card px-3 py-2 font-mono text-sm outline-none focus:border-primary"
              />
            </FieldRow>

            <div className="grid grid-cols-2 gap-4">
              <FieldRow label="Temperature" hint="Lower = more deterministic">
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={draft.temperature}
                    onChange={(e) =>
                      patch("temperature", parseFloat(e.target.value))
                    }
                    className="settings-slider h-1 flex-1 cursor-pointer appearance-none rounded-full"
                    style={{
                      background: `linear-gradient(to right, var(--primary) 0%, var(--primary) ${draft.temperature * 100}%, var(--border) ${draft.temperature * 100}%, var(--border) 100%)`,
                    }}
                  />
                  <span className="min-w-[36px] text-right font-mono text-[13px] font-bold text-primary">
                    {draft.temperature.toFixed(2)}
                  </span>
                </div>
              </FieldRow>
              <FieldRow label="Max output tokens" hint="Cap on answer length">
                <div className="flex items-center gap-2.5">
                  <input
                    type="number"
                    value={draft.maxOutputTokens}
                    onChange={(e) =>
                      patch(
                        "maxOutputTokens",
                        parseInt(e.target.value, 10) || 0
                      )
                    }
                    className="w-[100px] rounded-lg border-[1.5px] border-border bg-card px-3 py-2 font-mono text-sm outline-none focus:border-primary"
                  />
                  <span className="text-sm text-muted-foreground">tokens</span>
                </div>
              </FieldRow>
            </div>

            <PillToggleRow
              title="Stream responses"
              description="Show tokens as they generate. Faster perceived latency."
              checked={draft.streaming}
              onChange={(v) => patch("streaming", v)}
            />

            <div className="rounded-lg bg-muted px-3.5 py-2.5 text-xs text-muted-foreground">
              <span className="font-bold text-foreground">
                Embedding model (read-only):
              </span>{" "}
              <span className="font-mono text-foreground">
                {course.settings.embeddingModel} @{" "}
                {course.settings.embeddingDimensions}d
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-100 px-3.5 py-2.5 dark:border-amber-500/30 dark:bg-amber-500/10">
              <div className="text-xs leading-snug text-amber-900 dark:text-amber-300">
                If a model retires, the platform automatically falls back to a
                previous Claude version.
              </div>
              <Link
                href="/admin/health"
                className="flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-card px-3 py-1.5 text-xs font-bold text-amber-900 dark:border-amber-500/30 dark:text-amber-300"
              >
                System Health <ChevronRight size={12} />
              </Link>
            </div>
          </div>
        </SettingsCard>

        {/* 5. Rate Limiting & Abuse */}
        <SettingsCard
          title="Rate Limiting & Abuse"
          description="Protect the API budget from runaway usage"
        >
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <FieldRow
                label="Per student / day"
                hint="Resets at midnight ET"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="number"
                    value={draft.perStudentPerDay}
                    onChange={(e) =>
                      patch(
                        "perStudentPerDay",
                        parseInt(e.target.value, 10) || 0
                      )
                    }
                    className="w-[100px] rounded-lg border-[1.5px] border-border bg-card px-3 py-2 font-mono text-sm outline-none focus:border-primary"
                  />
                  <span className="text-sm text-muted-foreground">queries</span>
                </div>
              </FieldRow>
              <FieldRow
                label="Per student / minute"
                hint="Burst limit, prevents scripted abuse"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="number"
                    value={draft.perStudentPerMinute}
                    onChange={(e) =>
                      patch(
                        "perStudentPerMinute",
                        parseInt(e.target.value, 10) || 0
                      )
                    }
                    className="w-[100px] rounded-lg border-[1.5px] border-border bg-card px-3 py-2 font-mono text-sm outline-none focus:border-primary"
                  />
                  <span className="text-sm text-muted-foreground">queries</span>
                </div>
              </FieldRow>
            </div>
            <PillToggleRow
              title="Profanity & abuse filter"
              description="Flags inappropriate content for admin review."
              checked={draft.profanityFilter}
              onChange={(v) => patch("profanityFilter", v)}
            />
            <PillToggleRow
              title="Hard course-wide cap"
              description="Pause Eggbert if monthly API spend exceeds budget."
              checked={draft.hardCourseCap}
              onChange={(v) => patch("hardCourseCap", v)}
            />
          </div>
        </SettingsCard>

        {/* 6. Chat Behavior */}
        <SettingsCard
          title="Chat Behavior"
          description="How Eggbert responds to students"
        >
          <div className="flex flex-col gap-4">
            <FieldRow
              label="Fallback behavior"
              hint="What Eggbert does when no relevant chunk is found"
            >
              <SegmentedControl<FallbackBehavior>
                value={draft.fallbackBehavior}
                onChange={(v) => patch("fallbackBehavior", v)}
                options={[
                  { id: "eggbert", label: "Friendly fallback" },
                  { id: "strict", label: "Strict — refuse" },
                  { id: "general", label: "Allow general knowledge" },
                ]}
              />
            </FieldRow>
            <PillToggleRow
              title="Suggest follow-up questions"
              description="Show 3 suggested follow-ups after every answer."
              checked={draft.followUpEnabled}
              onChange={(v) => patch("followUpEnabled", v)}
            />
            <PillToggleRow
              title="Require feedback on every answer"
              description="Force students to thumbs-up or thumbs-down before next message."
              checked={draft.requireFeedback}
              onChange={(v) => patch("requireFeedback", v)}
            />
          </div>
        </SettingsCard>

        {/* 7. Save bar */}
        <div className="flex justify-end gap-2 py-2 lg:col-span-2">
          <Button
            variant="outline"
            onClick={discard}
            disabled={!isDirty || saving}
          >
            Discard changes
          </Button>
          <Button
            onClick={handleSave}
            disabled={!isDirty || saving}
            className={cn(saved && "bg-green-600 text-white hover:bg-green-700")}
          >
            {saving && <Loader2 className="animate-spin" size={14} />}
            {saved ? "✓ Saved" : "Save Settings"}
          </Button>
        </div>

        {/* 8. Danger Zone */}
        <div className="lg:col-span-2">
          <SettingsCard
            title="Danger Zone"
            description="Irreversible actions that affect production data"
            danger
          >
            <div className="flex flex-col gap-2.5">
              <DangerRow
                title="Re-embed all documents"
                description="Re-runs the full embedding pipeline. Takes ~8 minutes."
                status={
                  course.reembedStatus === "running"
                    ? `Running… (${course.reembedProgress ?? 0}%)`
                    : course.reembedStatus === "complete"
                      ? "Last run complete"
                      : course.reembedStatus === "error"
                        ? "Last run errored"
                        : "Idle"
                }
                statusColor={
                  course.reembedStatus === "error"
                    ? "light-dark(#DC2626, #F87171)"
                    : course.reembedStatus === "running"
                      ? "light-dark(#B45309, #FBBF24)"
                      : "var(--muted-foreground)"
                }
                buttonLabel="Re-embed"
                busy={reembedBusy}
                disabled={course.reembedStatus === "running"}
                onClick={async () => {
                  setReembedBusy(true);
                  try {
                    await reprocessCourse({ courseId: course._id });
                    toast.success("Re-embed started");
                  } catch (err) {
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : "Failed to start re-embed"
                    );
                  } finally {
                    setReembedBusy(false);
                  }
                }}
              />
              <DangerRow
                title="Clear semantic cache"
                description="Drop all cached answers. Next queries hit the LLM fresh."
                buttonLabel="Clear cache"
                busy={clearCacheBusy}
                onClick={async () => {
                  setClearCacheBusy(true);
                  try {
                    const removed = await clearCache({ courseId: course._id });
                    toast.success(
                      `Cleared ${removed} cached entr${removed === 1 ? "y" : "ies"}`
                    );
                  } catch (err) {
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : "Failed to clear cache"
                    );
                  } finally {
                    setClearCacheBusy(false);
                  }
                }}
              />
              <DangerRow
                title="Wipe all chat history"
                description="Deletes every student message and feedback record. Permanent."
                status={
                  stats
                    ? `${stats.activeStudents} active student${stats.activeStudents === 1 ? "" : "s"} affected`
                    : undefined
                }
                buttonLabel="Wipe history"
                buttonVariant="solid"
                onClick={() => setWipeOpen(true)}
              />
            </div>
          </SettingsCard>
        </div>
      </div>

      <WipeConfirmDialog
        open={wipeOpen}
        onOpenChange={setWipeOpen}
        courseCode={course.code}
        onConfirm={async () => {
          try {
            const res = await wipeHistory({
              courseId: course._id,
              confirm: course.code,
            });
            toast.success(
              `Wiped ${res.conversationsDeleted} conversations · ${res.messagesDeleted} messages · ${res.feedbackDeleted} feedback rows`
            );
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "Failed to wipe history"
            );
          }
        }}
      />
    </div>
  );
}

function ReadOnly({
  children,
  mono,
}: {
  children: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div
      className={cn(
        "text-sm font-semibold text-foreground",
        mono && "font-mono"
      )}
    >
      {children}
    </div>
  );
}

interface DangerRowProps {
  title: string;
  description: string;
  status?: string;
  statusColor?: string;
  buttonLabel: string;
  buttonVariant?: "outline" | "solid";
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

function DangerRow({
  title,
  description,
  status,
  statusColor = "var(--muted-foreground)",
  buttonLabel,
  buttonVariant = "outline",
  busy,
  disabled,
  onClick,
}: DangerRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3.5">
      <div className="min-w-0">
        <div className="text-[13px] font-bold text-foreground">{title}</div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          {description}
        </div>
        {status && (
          <div
            className="mt-1.5 text-[11px] font-semibold"
            style={{ color: statusColor }}
          >
            {status}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClick}
        disabled={busy || disabled}
        className={cn(
          "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
          buttonVariant === "solid"
            ? "bg-red-600 text-white hover:bg-red-700"
            : "border border-red-300 bg-card text-red-700 hover:border-red-500 dark:border-red-500/30 dark:text-red-400 dark:hover:border-red-500"
        )}
      >
        {busy && <Loader2 size={12} className="animate-spin" />}
        {buttonLabel}
      </button>
    </div>
  );
}
