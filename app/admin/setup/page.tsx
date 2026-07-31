"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { AdminHeader } from "@/components/admin/admin-header";
import { cn } from "@/lib/utils";

interface ChecklistStep {
  id: string;
  title: string;
  desc: string;
  done: boolean;
  stat: string;
  actionHref?: string;
  actionLabel: string;
  copyLink?: boolean;
}

const TIPS: Array<{ tip: string; detail: string }> = [
  {
    tip: "Upload documents early",
    detail: "Eggbert improves with more context — don't wait until mid-semester.",
  },
  {
    tip: "Use descriptive filenames",
    detail:
      'e.g. "Lab 3 — Bridge Design" helps Eggbert categorize content accurately.',
  },
  {
    tip: "Check Query Review weekly",
    detail:
      "Even one correction per week dramatically improves answer quality over time.",
  },
  {
    tip: "Keep the syllabus updated",
    detail:
      "Re-upload the syllabus if dates, policies, or grading weights change.",
  },
];

export default function SetupPage() {
  const course = useQuery(api.courses.getActive);
  const documents = useQuery(
    api.documents.list,
    course ? { courseId: course._id } : "skip"
  );
  const queue = useQuery(
    api.analytics.getUnansweredQueue,
    course ? { courseId: course._id, limit: 50 } : "skip"
  );
  const corrections = useQuery(
    api.corrections.list,
    course ? { courseId: course._id } : "skip"
  );
  const feedbackStats = useQuery(
    api.analytics.getFeedbackStats,
    course ? { courseId: course._id } : "skip"
  );

  const [studentLink, setStudentLink] = useState<string>(
    typeof window !== "undefined" ? window.location.origin + "/" : "/"
  );

  const steps: ChecklistStep[] = useMemo(() => {
    const docs = documents ?? [];
    const syllabus = docs.find(
      (d) => d.category === "Syllabus" && d.status === "ready"
    );
    const labManual = docs.find(
      (d) => d.category === "Lab Manual" && d.status === "ready"
    );
    const lectures = docs.filter(
      (d) => d.category === "Lecture" && d.status === "ready"
    );
    const flagged = (queue ?? []).length;
    const reviewed = (corrections ?? []).filter(
      (c) => c.status === "saved"
    ).length;

    return [
      {
        id: "upload_syllabus",
        title: "Upload the course syllabus",
        desc: "The syllabus is Eggbert's most-cited document. Upload it first for grading, policy, and schedule questions.",
        done: !!syllabus,
        stat: syllabus
          ? `${syllabus.chunkCount} chunks indexed`
          : "Not uploaded yet",
        actionHref: "/admin/documents",
        actionLabel: "Go to Documents",
      },
      {
        id: "upload_lab_manual",
        title: "Upload the lab manual",
        desc: "Students ask lab questions most frequently. The full lab manual dramatically improves answer coverage.",
        done: !!labManual,
        stat: labManual
          ? `${labManual.chunkCount} chunks indexed`
          : "Not uploaded yet",
        actionHref: "/admin/documents",
        actionLabel: "Go to Documents",
      },
      {
        id: "upload_lectures",
        title: "Upload lecture slides",
        desc: "Add slides for each lecture as the semester progresses to keep Eggbert current throughout the term.",
        done: lectures.length >= 3,
        stat: `${lectures.length} lecture${lectures.length === 1 ? "" : "s"} uploaded`,
        actionHref: "/admin/documents",
        actionLabel: "Go to Documents",
      },
      {
        id: "test_query",
        title: "Run a test query in the Playground",
        desc: "Verify Eggbert retrieves relevant chunks before sharing with students. Try asking a grading question.",
        done: docs.some((d) => d.status === "ready"),
        stat: docs.some((d) => d.status === "ready")
          ? "Indexed corpus ready"
          : "Index a document first",
        actionHref: "/admin/playground",
        actionLabel: "Go to Playground",
      },
      {
        id: "review_answers",
        title: "Review and correct early answers",
        desc: "After students start using Eggbert, check the Query Review page and fix any wrong or fallback responses.",
        done: reviewed > 0,
        stat:
          flagged > 0
            ? `${flagged} flagged answer${flagged === 1 ? "" : "s"}`
            : reviewed > 0
              ? `${reviewed} correction${reviewed === 1 ? "" : "s"} saved`
              : "No flagged queries yet",
        actionHref: "/admin/review",
        actionLabel: "Go to Query Review",
      },
      {
        id: "share",
        title: "Share Eggbert with your students",
        desc: "Students sign in with their NYU credentials — no setup needed on their end. Just share the link.",
        done: false,
        stat: "0 students so far",
        actionLabel: "Copy student link",
        copyLink: true,
      },
    ];
  }, [documents, queue, corrections]);

  const doneCount = steps.filter((s) => s.done).length;
  const pct = Math.round((doneCount / steps.length) * 100);
  const allDone = pct === 100;
  const ringDashOffset = 2 * Math.PI * 38 * (1 - pct / 100);

  const quickStats: Array<{
    label: string;
    value: string;
    sub: string;
    color: string;
  }> = [
    {
      label: "Questions answered",
      value: ((documents ?? []).reduce((sum, d) => sum + d.chunkCount, 0) || 0)
        .toLocaleString(),
      sub: "indexed chunks",
      color: "var(--primary)",
    },
    {
      label: "Flagged answers",
      value: (queue?.length ?? 0).toLocaleString(),
      sub: "awaiting review",
      color: "light-dark(#F59E0B, #FBBF24)",
    },
    {
      label: "Positive feedback",
      value:
        feedbackStats?.satisfactionPercent !== undefined
          ? `${feedbackStats.satisfactionPercent}%`
          : "—",
      sub: "all time",
      color: "light-dark(#16A34A, #4ADE80)",
    },
    {
      label: "Documents indexed",
      value: (documents ?? []).length.toLocaleString(),
      sub: `across ${new Set((documents ?? []).map((d) => d.category).filter(Boolean)).size} types`,
      color: "light-dark(#1D4ED8, #60A5FA)",
    },
  ];

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(studentLink);
      toast.success("Student link copied");
    } catch {
      toast.error("Couldn't copy — copy it manually below.");
      setStudentLink(studentLink);
    }
  }

  const nextStep = steps.find((s) => !s.done);

  return (
    <div className="min-h-screen bg-secondary">
      <AdminHeader
        title="Setup checklist"
        subtitle={`Get Eggbert ready for your ${course?.code ?? "course"} students`}
      />

      <div className="flex flex-col gap-6 p-8">
        <div
          className={cn(
            "flex flex-col items-start gap-6 rounded-2xl border p-7 sm:flex-row sm:items-center sm:gap-8",
            allDone
              ? "border-green-300 bg-green-50 dark:border-green-500/30 dark:bg-green-500/10"
              : "border-border bg-card"
          )}
        >
          <div className="relative h-[90px] w-[90px] shrink-0">
            <svg width="90" height="90" viewBox="0 0 90 90">
              <circle
                cx="45"
                cy="45"
                r="38"
                fill="none"
                stroke="var(--muted)"
                strokeWidth="8"
              />
              <circle
                cx="45"
                cy="45"
                r="38"
                fill="none"
                stroke={allDone ? "light-dark(#16A34A, #4ADE80)" : "var(--primary)"}
                strokeWidth="8"
                strokeDasharray={2 * Math.PI * 38}
                strokeDashoffset={ringDashOffset}
                strokeLinecap="round"
                transform="rotate(-90 45 45)"
                style={{ transition: "stroke-dashoffset 0.6s ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                className="text-xl font-extrabold leading-none"
                style={{
                  color: allDone
                    ? "light-dark(#16A34A, #4ADE80)"
                    : "var(--primary)",
                }}
              >
                {pct}%
              </span>
              <span className="mt-0.5 text-[10px] text-muted-foreground/70">done</span>
            </div>
          </div>

          <div className="flex-1">
            <div className="mb-1.5 text-xl font-bold tracking-tight text-foreground">
              {allDone
                ? "🎉 Eggbert is ready for your students!"
                : `${doneCount} of ${steps.length} setup steps complete`}
            </div>
            <div className="mb-3.5 text-sm leading-relaxed text-muted-foreground">
              {allDone
                ? "Everything is configured. Share the student link and monitor usage from the Dashboard."
                : `Complete ${steps.length - doneCount} more step${steps.length - doneCount === 1 ? "" : "s"} to fully launch Eggbert for your class.`}
            </div>
            <div className="h-2 max-w-[400px] rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${pct}%`,
                  background: allDone
                    ? "light-dark(#16A34A, #4ADE80)"
                    : "var(--primary)",
                }}
              />
            </div>
          </div>

          {!allDone && nextStep && (
            <div className="text-right">
              <div className="mb-1.5 text-xs text-muted-foreground/70">Next up</div>
              <div className="max-w-[160px] text-[13px] font-semibold leading-snug text-foreground">
                {nextStep.title}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className="flex flex-1 flex-col gap-2.5">
            {steps.map((step, i) => (
              <div
                key={step.id}
                className={cn(
                  "flex gap-3.5 rounded-xl border bg-card p-[18px]",
                  step.done
                    ? "border-green-200 dark:border-green-500/30"
                    : "border-border"
                )}
              >
                <div
                  className={cn(
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2",
                    step.done
                      ? "border-green-500 bg-green-500"
                      : "border-primary/25 bg-card"
                  )}
                >
                  {step.done && (
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 12 12"
                      fill="none"
                    >
                      <path
                        d="M2 6l3 3 5-5"
                        stroke="white"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-muted-foreground/70">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={cn(
                        "text-sm font-bold",
                        step.done
                          ? "text-muted-foreground/70 line-through"
                          : "text-foreground"
                      )}
                    >
                      {step.title}
                    </span>
                    {step.done && (
                      <span className="rounded-full bg-green-50 px-1.5 py-0.5 text-[10px] font-bold text-green-700 dark:bg-green-500/10 dark:text-green-400">
                        Done
                      </span>
                    )}
                  </div>
                  <p className="mb-2 text-[13px] leading-relaxed text-muted-foreground">
                    {step.desc}
                  </p>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] text-muted-foreground/70">
                      {step.stat}
                    </span>
                    {!step.done &&
                      (step.copyLink ? (
                        <button
                          onClick={copyLink}
                          className="text-[12px] font-semibold text-primary"
                        >
                          {step.actionLabel} →
                        </button>
                      ) : step.actionHref ? (
                        <Link
                          href={step.actionHref}
                          className="text-[12px] font-semibold text-primary"
                        >
                          {step.actionLabel} →
                        </Link>
                      ) : null)}
                  </div>
                </div>
              </div>
            ))}

            <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3.5 text-[13px] leading-relaxed text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
              <strong>Need help?</strong> Check the platform documentation or
              contact your NYU Tandon IT coordinator.
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-4 lg:w-[280px]">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border px-[18px] py-3.5 text-sm font-bold text-foreground">
                Platform at a glance
              </div>
              <div className="py-1">
                {quickStats.map((stat, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex items-center justify-between px-[18px] py-3",
                      i < quickStats.length - 1 && "border-b border-border"
                    )}
                  >
                    <div>
                      <div className="text-[11px] text-muted-foreground">
                        {stat.label}
                      </div>
                      <div className="text-[10px] text-muted-foreground/70">
                        {stat.sub}
                      </div>
                    </div>
                    <div
                      className="font-mono text-[22px] font-extrabold"
                      style={{ color: stat.color }}
                    >
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-[18px]">
              <div className="mb-3.5 text-sm font-bold text-foreground">
                💡 Tips for better answers
              </div>
              <div className="flex flex-col gap-3">
                {TIPS.map((item, i) => (
                  <div
                    key={i}
                    className={cn(
                      "pb-3",
                      i < TIPS.length - 1 && "border-b border-border"
                    )}
                  >
                    <div className="mb-0.5 text-[13px] font-semibold text-foreground">
                      {item.tip}
                    </div>
                    <div className="text-xs leading-relaxed text-muted-foreground">
                      {item.detail}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-primary/25 bg-accent p-[18px]">
              <div className="mb-1.5 text-sm font-bold text-primary">
                Share with students
              </div>
              <div className="mb-3 text-xs leading-relaxed text-accent-foreground">
                Students sign in with their NYU credentials. No extra setup
                needed.
              </div>
              <div className="mb-2.5 truncate rounded-lg border border-primary/25 bg-card px-3 py-2 font-mono text-xs text-foreground">
                {studentLink}
              </div>
              <button
                onClick={copyLink}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 text-[13px] font-semibold text-primary-foreground"
              >
                <Copy size={13} /> Copy Link
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
