"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Loader2, Play, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AdminHeader } from "@/components/admin/admin-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function fmt(n: number | undefined, digits = 2): string {
  if (n === undefined || n < 0) return "—";
  return n.toFixed(digits);
}

export default function EvalPage() {
  const course = useQuery(api.courses.getActive);
  const courseId = course?._id as Id<"courses"> | undefined;

  const goldens = useQuery(
    api.evalData.listGoldens,
    courseId ? { courseId } : "skip"
  );
  const runs = useQuery(
    api.evalData.listRuns,
    courseId ? { courseId } : "skip"
  );

  const createGolden = useMutation(api.evalData.createGolden);
  const deleteGolden = useMutation(api.evalData.deleteGolden);
  const seedFromClusters = useMutation(api.evalData.seedFromClusters);

  // New-golden form state.
  const [question, setQuestion] = useState("");
  const [titles, setTitles] = useState("");
  const [shouldBeAnswered, setShouldBeAnswered] = useState(true);
  const [minConfidence, setMinConfidence] = useState("");
  const [adding, setAdding] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Run + compare state.
  const [label, setLabel] = useState("");
  const [running, setRunning] = useState(false);
  const [runA, setRunA] = useState<Id<"evalRuns"> | null>(null);
  const [runB, setRunB] = useState<Id<"evalRuns"> | null>(null);

  const resultsA = useQuery(
    api.evalData.getRunResults,
    runA ? { runId: runA } : "skip"
  );
  const resultsB = useQuery(
    api.evalData.getRunResults,
    runB ? { runId: runB } : "skip"
  );

  if (course === undefined) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }
  if (course === null) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="text-lg font-medium">No active course</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Initialize a course before running evaluations.
        </p>
      </div>
    );
  }

  async function handleAdd() {
    if (!courseId) return;
    if (!question.trim()) {
      toast.error("Enter a question");
      return;
    }
    setAdding(true);
    try {
      await createGolden({
        courseId,
        question: question.trim(),
        expectedDocumentTitles: titles
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        shouldBeAnswered,
        minConfidence: minConfidence ? Number(minConfidence) : undefined,
      });
      setQuestion("");
      setTitles("");
      setMinConfidence("");
      setShouldBeAnswered(true);
      toast.success("Golden question added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add");
    } finally {
      setAdding(false);
    }
  }

  async function handleSeed() {
    if (!courseId) return;
    setSeeding(true);
    try {
      const { created } = await seedFromClusters({ courseId, limit: 10 });
      toast.success(
        created > 0
          ? `Seeded ${created} golden question${created === 1 ? "" : "s"} from traffic`
          : "No new questions to seed"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Seed failed");
    } finally {
      setSeeding(false);
    }
  }

  async function handleRun() {
    if (!courseId) return;
    if (!goldens || goldens.length === 0) {
      toast.error("Add at least one golden question first");
      return;
    }
    setRunning(true);
    try {
      const res = await fetch("/api/eval/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          label: label.trim() || "manual",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Run failed");
      } else {
        toast.success(`Run complete: ${json.questionCount} questions`);
        if (json.runId) setRunA(json.runId as Id<"evalRuns">);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Run failed");
    } finally {
      setRunning(false);
    }
  }

  function selectRun(id: Id<"evalRuns">) {
    if (runA === id) {
      setRunA(runB);
      setRunB(null);
      return;
    }
    if (runB === id) {
      setRunB(null);
      return;
    }
    if (!runA) setRunA(id);
    else if (!runB) setRunB(id);
    else {
      setRunA(id);
      setRunB(null);
    }
  }

  return (
    <div className="min-h-screen bg-secondary">
      <AdminHeader
        title="Evaluation"
        subtitle="Measure retrieval and answer quality against a fixed set of golden questions. Run the suite after any prompt, model, or retrieval change and compare runs to catch regressions before students do."
      />
      <div className="space-y-6 p-4 sm:p-8">

      {/* ── Run controls ───────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Run the suite</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grow">
              <Label htmlFor="label">Run label</Label>
              <Input
                id="label"
                placeholder="e.g. 'baseline' or 'topK=8 + new prompt'"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="mt-1"
              />
            </div>
            <Button onClick={handleRun} disabled={running}>
              {running ? <Loader2 className="animate-spin" /> : <Play />}
              {running ? "Running…" : "Run eval suite"}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            {goldens?.length ?? 0} golden question
            {goldens?.length === 1 ? "" : "s"} · uses the live course settings
            (model, topK, threshold). The run captures a config snapshot so it
            stays comparable later.
          </p>
        </CardContent>
      </Card>

      {/* ── Runs list + compare ────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>Runs</CardTitle>
        </CardHeader>
        <CardContent>
          {runs === undefined ? (
            <Skeleton className="h-24 w-full" />
          ) : runs.length === 0 ? (
            <p className="text-muted-foreground text-sm italic">
              No runs yet. Run the suite above.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Label</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Pass</TableHead>
                  <TableHead>Recall</TableHead>
                  <TableHead>MRR</TableHead>
                  <TableHead>Faith.</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>topK/thr</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((r) => {
                  const slot =
                    runA === r._id ? "A" : runB === r._id ? "B" : null;
                  return (
                    <TableRow key={r._id}>
                      <TableCell className="font-medium">{r.label}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            r.status === "complete"
                              ? "secondary"
                              : r.status === "error"
                                ? "destructive"
                                : "outline"
                          }
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {r.passCount}/{r.questionCount}
                      </TableCell>
                      <TableCell>{fmt(r.avgRecall)}</TableCell>
                      <TableCell>{fmt(r.avgMrr)}</TableCell>
                      <TableCell>{fmt(r.avgFaithfulness)}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {r.answerModel.replace("claude-", "")}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {r.topK}/{r.similarityThreshold}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant={slot ? "default" : "outline"}
                          onClick={() => selectRun(r._id)}
                        >
                          {slot ? `Selected ${slot}` : "Select"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ── Results / diff ─────────────────────────────── */}
      {runA ? (
        <ResultsPanel
          resultsA={resultsA}
          resultsB={runB ? resultsB : undefined}
        />
      ) : null}

      {/* ── Golden questions management ────────────────── */}
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Golden questions</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSeed}
            disabled={seeding}
          >
            {seeding ? <Loader2 className="animate-spin" /> : <Sparkles />}
            Seed from traffic
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Add form */}
          <div className="space-y-3 rounded-md border p-4">
            <Textarea
              placeholder="Golden question, e.g. 'When is the Lab 3 report due?'"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={2}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="titles">Expected document titles (comma-separated)</Label>
                <Input
                  id="titles"
                  placeholder="Syllabus, Lab 3 Guide"
                  value={titles}
                  onChange={(e) => setTitles(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="minconf">Min confidence (optional)</Label>
                <Input
                  id="minconf"
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  placeholder="e.g. 0.5"
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(e.target.value)}
                  className="mt-1 w-40"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={shouldBeAnswered}
                  onChange={(e) => setShouldBeAnswered(e.target.checked)}
                  className="size-4"
                />
                Should be answerable from the corpus
              </label>
              <Button onClick={handleAdd} disabled={adding}>
                {adding ? <Loader2 className="animate-spin" /> : <Plus />}
                Add
              </Button>
            </div>
          </div>

          {/* List */}
          {goldens === undefined ? (
            <Skeleton className="h-24 w-full" />
          ) : goldens.length === 0 ? (
            <p className="text-muted-foreground text-sm italic">
              No golden questions yet. Add one above or seed from traffic.
            </p>
          ) : (
            <div className="space-y-2">
              {goldens.map((g) => (
                <div
                  key={g._id}
                  className="flex items-start justify-between gap-3 rounded-md border p-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium">{g.question}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.shouldBeAnswered ? (
                        <Badge variant="secondary">answerable</Badge>
                      ) : (
                        <Badge variant="outline">should decline</Badge>
                      )}
                      {g.expectedDocumentTitles.map((t) => (
                        <Badge key={t} variant="outline">
                          {t}
                        </Badge>
                      ))}
                      {g.expectedDocumentTitles.length === 0 ? (
                        <span className="text-muted-foreground text-xs italic">
                          no expected sources (retrieval unscored)
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={async () => {
                      try {
                        await deleteGolden({ id: g._id });
                      } catch (err) {
                        toast.error(
                          err instanceof Error ? err.message : "Delete failed"
                        );
                      }
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

type RunResults = {
  run: {
    _id: Id<"evalRuns">;
    label: string;
  } | null;
  results: Array<{
    _id: Id<"evalResults">;
    goldenQuestionId: Id<"goldenQuestions">;
    question: string;
    passed: boolean;
    recallAtK: number;
    mrr: number;
    faithfulnessScore: number;
    actualConfidence: number;
    wasAnswered: boolean;
    failReason?: string;
  }>;
};

function ResultsPanel({
  resultsA,
  resultsB,
}: {
  resultsA: RunResults | undefined;
  resultsB: RunResults | undefined;
}) {
  const compare = resultsB !== undefined;

  // Index B results by golden question id for diffing.
  const bByGolden = useMemo(() => {
    const map = new Map<string, RunResults["results"][number]>();
    for (const r of resultsB?.results ?? []) map.set(r.goldenQuestionId, r);
    return map;
  }, [resultsB]);

  if (resultsA === undefined) {
    return (
      <Card>
        <CardContent className="p-6">
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {compare
            ? `Compare: ${resultsA.run?.label ?? "A"} vs ${resultsB?.run?.label ?? "B"}`
            : `Results: ${resultsA.run?.label ?? ""}`}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Question</TableHead>
              <TableHead>{compare ? "A pass" : "Pass"}</TableHead>
              {compare ? <TableHead>B pass</TableHead> : null}
              <TableHead>Recall</TableHead>
              <TableHead>Faith.</TableHead>
              <TableHead>Conf.</TableHead>
              <TableHead>Note</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {resultsA.results.map((r) => {
              const b = compare ? bByGolden.get(r.goldenQuestionId) : undefined;
              return (
                <TableRow key={r._id}>
                  <TableCell className="max-w-xs truncate">
                    {r.question}
                  </TableCell>
                  <TableCell>
                    <PassDot passed={r.passed} />
                  </TableCell>
                  {compare ? (
                    <TableCell>
                      {b ? <PassDot passed={b.passed} /> : "—"}
                    </TableCell>
                  ) : null}
                  <TableCell>{fmt(r.recallAtK)}</TableCell>
                  <TableCell>{fmt(r.faithfulnessScore)}</TableCell>
                  <TableCell>{fmt(r.actualConfidence)}</TableCell>
                  <TableCell className="text-muted-foreground max-w-xs truncate text-xs">
                    {r.failReason ?? ""}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function PassDot({ passed }: { passed: boolean }) {
  return (
    <span
      className={
        passed
          ? "text-green-600 dark:text-green-400"
          : "text-red-600 dark:text-red-400"
      }
    >
      {passed ? "pass" : "fail"}
    </span>
  );
}
