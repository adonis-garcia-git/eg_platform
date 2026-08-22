"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, FileText, Save } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AdminHeader } from "@/components/admin/admin-header";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type FilterValue = "needs_review" | "corrected" | "all";

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: "needs_review", label: "Needs Review" },
  { value: "corrected", label: "Corrected" },
  { value: "all", label: "All" },
];

export default function QueryReviewPage() {
  const course = useQuery(api.courses.getActive);
  const queue = useQuery(
    api.analytics.getUnansweredQueue,
    course ? { courseId: course._id, limit: 50 } : "skip"
  );
  const corrections = useQuery(
    api.corrections.list,
    course ? { courseId: course._id } : "skip"
  );
  const documents = useQuery(
    api.documents.list,
    course ? { courseId: course._id } : "skip"
  );

  const saveMutation = useMutation(api.corrections.save);
  const dismissMutation = useMutation(api.corrections.dismiss);

  const [filter, setFilter] = useState<FilterValue>("needs_review");
  const [selectedId, setSelectedId] = useState<Id<"queryClusters"> | null>(
    null
  );
  const [draft, setDraft] = useState("");
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  const correctionByCluster = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<typeof corrections> extends Array<infer T> ? T : never
    >();
    for (const c of corrections ?? []) map.set(c.queryClusterId, c);
    return map;
  }, [corrections]);

  const enriched = useMemo(() => {
    if (!queue) return undefined;
    return queue.map((q) => {
      const correction = correctionByCluster.get(q._id);
      const status: "needs_review" | "corrected" | "dismissed" =
        correction?.status === "saved"
          ? "corrected"
          : correction?.status === "dismissed"
            ? "dismissed"
            : "needs_review";
      return { ...q, status, correction };
    });
  }, [queue, correctionByCluster]);

  const visible = useMemo(() => {
    if (!enriched) return enriched;
    if (filter === "all") return enriched.filter((q) => q.status !== "dismissed");
    return enriched.filter((q) => q.status === filter);
  }, [enriched, filter]);

  const counts = useMemo(() => {
    if (!enriched) return { needs_review: 0, corrected: 0, all: 0 };
    return {
      needs_review: enriched.filter((q) => q.status === "needs_review").length,
      corrected: enriched.filter((q) => q.status === "corrected").length,
      all: enriched.filter((q) => q.status !== "dismissed").length,
    };
  }, [enriched]);

  const selected = useMemo(
    () => enriched?.find((q) => q._id === selectedId) ?? null,
    [enriched, selectedId]
  );

  useEffect(() => {
    if (!selected) return;
    setDraft(selected.correction?.correctedAnswer ?? "");
    setPinned(new Set(selected.correction?.sources ?? []));
    setSavedFlash(false);
  }, [selectedId, selected?.correction]); // eslint-disable-line react-hooks/exhaustive-deps

  function togglePin(label: string) {
    setPinned((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  async function handleSave() {
    if (!course || !selected || !draft.trim()) return;
    setSaving(true);
    try {
      await saveMutation({
        courseId: course._id,
        queryClusterId: selected._id,
        correctedAnswer: draft,
        sources: Array.from(pinned),
      });
      setSavedFlash(true);
      toast.success("Correction saved");
      setTimeout(() => setSavedFlash(false), 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  async function handleDismiss() {
    if (!course || !selected) return;
    try {
      await dismissMutation({
        courseId: course._id,
        queryClusterId: selected._id,
      });
      toast.success("Query dismissed");
      setSelectedId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to dismiss");
    }
  }

  // Pinnable sources are the course's indexed documents. Labels already
  // pinned on a saved correction stay listed even if the document has since
  // been deleted or renamed, so they can still be seen and unpinned.
  const pinOptions = useMemo(() => {
    const titles = (documents ?? [])
      .filter((d) => d.status === "ready")
      .map((d) => d.title)
      .sort((a, b) => a.localeCompare(b));
    const options = new Set(titles);
    for (const label of pinned) options.add(label);
    return Array.from(options);
  }, [documents, pinned]);

  return (
    <div className="flex h-screen flex-col bg-secondary">
      <AdminHeader
        title="Query review"
        subtitle="Flag poor answers, write corrections, and improve Eggbert's responses"
      />

      <div className="flex flex-1 overflow-hidden">
        <div className="flex w-[360px] shrink-0 flex-col border-r border-border bg-card">
          <div className="flex gap-1.5 border-b border-border px-4 py-3">
            {FILTERS.map((f) => {
              const active = filter === f.value;
              return (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                    active
                      ? "border-primary bg-primary/15 font-bold text-primary"
                      : "border-border bg-transparent text-muted-foreground"
                  )}
                >
                  {f.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px] font-bold",
                      active
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {counts[f.value]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto">
            {visible === undefined && (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            )}
            {visible !== undefined && visible.length === 0 && (
              <div className="p-8 text-center text-sm text-muted-foreground">
                No queries in this category.
              </div>
            )}
            {visible?.map((q) => {
              const isSelected = q._id === selectedId;
              return (
                <button
                  key={q._id}
                  onClick={() => setSelectedId(q._id)}
                  className={cn(
                    "block w-full border-b border-border border-l-[3px] px-[18px] py-3.5 text-left transition-colors",
                    isSelected
                      ? "border-l-primary bg-accent"
                      : "border-l-transparent hover:bg-muted"
                  )}
                >
                  <div className="mb-1.5 flex items-start justify-between gap-2">
                    <span className="flex-1 text-[13px] font-semibold leading-snug text-foreground">
                      {q.question}
                    </span>
                    {q.status === "needs_review" && (
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                        Review
                      </span>
                    )}
                    {q.status === "corrected" && (
                      <span className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700 dark:bg-green-500/10 dark:text-green-400">
                        Fixed
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {q.avgConfidence < 0.5 && (
                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                        Low confidence
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      Asked {q.timesAsked}×
                    </span>
                    <span className="ml-auto text-[11px] text-muted-foreground/70">
                      {new Date(q.lastAsked).toLocaleDateString()}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {selected ? (
          <div className="flex flex-1 flex-col overflow-y-auto">
            <div className="border-b border-border bg-muted px-7 py-5">
              <div className="mb-2.5 text-base font-bold text-foreground">
                {selected.question}
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-muted-foreground/15 px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  Asked {selected.timesAsked}×
                </span>
                {selected.avgConfidence < 0.5 && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                    Avg confidence {selected.avgConfidence.toFixed(2)}
                  </span>
                )}
                {selected.status === "corrected" && (
                  <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700 dark:bg-green-500/10 dark:text-green-400">
                    Correction saved
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-5 px-7 py-6">
              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-[0.07em] text-muted-foreground">
                  {selected.status === "corrected"
                    ? "Corrected Answer"
                    : "Write Correction"}
                </div>
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={6}
                  placeholder="Write the correct answer here. This will be saved as high-priority context for similar questions."
                  className="w-full resize-y rounded-lg border-[1.5px] border-primary/25 bg-card px-4 py-3.5 text-sm leading-[1.65] text-foreground outline-none focus:border-primary"
                />
              </div>

              <div>
                <div className="mb-2 text-xs font-bold uppercase tracking-[0.07em] text-muted-foreground">
                  Pin Sources
                </div>
                {pinOptions.length === 0 && (
                  <div className="text-[13px] text-muted-foreground">
                    No indexed documents yet — upload course documents to pin
                    them as sources.
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {pinOptions.map((s) => {
                    const active = pinned.has(s);
                    return (
                      <button
                        key={s}
                        onClick={() => togglePin(s)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                          active
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-muted text-muted-foreground"
                        )}
                      >
                        {active ? "✓ " : ""}
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-primary/20 bg-accent/60 px-4 py-3 text-[13px] leading-relaxed text-accent-foreground">
                💡 Corrections are stored as high-confidence context and will
                be prioritized in future retrievals for similar questions.
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={handleSave}
                  disabled={saving || !draft.trim()}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    savedFlash
                      ? "bg-green-600 text-white"
                      : "bg-primary text-primary-foreground"
                  )}
                >
                  {savedFlash ? (
                    <>
                      <Check size={16} /> Saved!
                    </>
                  ) : (
                    <>
                      <Save size={16} />
                      {saving ? "Saving…" : "Save Correction"}
                    </>
                  )}
                </button>
                <button
                  onClick={handleDismiss}
                  className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-semibold text-muted-foreground"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
              <FileText size={24} />
            </div>
            <div className="text-sm">Select a query to review</div>
          </div>
        )}
      </div>
    </div>
  );
}
