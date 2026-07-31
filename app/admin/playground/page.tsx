"use client";

import { useState } from "react";
import { useAction, useQuery } from "convex/react";
import { FlaskConical, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { AdminHeader } from "@/components/admin/admin-header";
import { cn } from "@/lib/utils";

interface PlaygroundChunk {
  rank: number;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  page?: number;
  chunkIndex: number;
  vecScore: number;
  rrfScore: number;
  finalScore: number;
  preview: string;
}

interface PlaygroundResult {
  expansions: string[];
  chunks: PlaygroundChunk[];
  reranked: boolean;
  latencyMs: number;
}

export default function PlaygroundPage() {
  const course = useQuery(api.courses.getActive);
  const testQuery = useAction(api.playground.testQuery);

  const [query, setQuery] = useState("");
  const [topK, setTopK] = useState(8);
  const [mqExpansions, setMqExpansions] = useState(1);
  const [llmRerank, setLlmRerank] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PlaygroundResult | null>(null);

  async function handleRun() {
    if (!course || !query.trim()) return;
    setRunning(true);
    try {
      const res = await testQuery({
        courseId: course._id,
        query: query.trim(),
        topK,
        mqExpansions,
        llmRerank,
      });
      setResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Query failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="flex h-screen flex-col bg-secondary">
      <AdminHeader
        title="Playground"
        subtitle="Test the retrieval pipeline against the indexed corpus"
      />

      <div className="flex flex-1 overflow-hidden">
        <aside className="flex w-[280px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-border bg-muted p-5">
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
              Query
            </label>
            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              rows={4}
              placeholder="e.g. What is the grading breakdown for EG 1004?"
              className="w-full resize-y rounded-lg border-[1.5px] border-primary/25 bg-card px-3 py-2.5 text-[13px] leading-relaxed outline-none focus:border-primary"
            />
          </div>

          <SliderField
            label="Top-K"
            value={topK}
            onChange={setTopK}
            min={1}
            max={20}
            hint="Final results returned"
          />

          <SliderField
            label="MQ Expansions"
            value={mqExpansions}
            onChange={setMqExpansions}
            min={1}
            max={8}
            hint="Multi-query rephrasings (Haiku)"
          />

          <ToggleField
            label="LLM Rerank"
            checked={llmRerank}
            onChange={setLlmRerank}
            hint="Re-score top candidates with Haiku"
          />

          <button
            onClick={handleRun}
            disabled={running || !query.trim() || !course}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
          >
            {running ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Running…
              </>
            ) : (
              <>
                <Play size={14} /> Run Query
              </>
            )}
          </button>

          {result && (
            <div className="rounded-lg border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground">
              <div className="font-mono">
                {result.latencyMs} ms · {result.chunks.length} chunks
              </div>
              {result.reranked && (
                <div className="mt-0.5 font-semibold text-primary">
                  Reranked by Haiku
                </div>
              )}
            </div>
          )}
        </aside>

        <main className="flex flex-1 flex-col gap-5 overflow-y-auto p-6">
          {!result && !running && (
            <EmptyState />
          )}

          {result && (
            <>
              <section className="rounded-xl border border-border bg-card p-5">
                <div className="mb-1 text-[15px] font-bold tracking-tight text-foreground">
                  Multi-Query Expansion
                </div>
                <p className="mb-4 text-xs text-muted-foreground">
                  {result.expansions.length === 1
                    ? "No expansion — single query embedded"
                    : `${result.expansions.length} variants embedded and fused via RRF`}
                </p>
                <div className="flex flex-col gap-2">
                  {result.expansions.map((q, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 rounded-lg border border-primary/25 bg-accent px-3 py-2"
                    >
                      <span className="font-mono text-[11px] font-bold text-primary">
                        Q{i + 1}
                      </span>
                      <span className="text-[13px] leading-relaxed text-foreground">
                        {q}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-border bg-card p-5">
                <div className="mb-1 text-[15px] font-bold tracking-tight text-foreground">
                  Retrieved Chunks
                </div>
                <p className="mb-4 text-xs text-muted-foreground">
                  Ranked by {result.reranked ? "LLM rerank score" : "RRF"} · vec
                  score = best cosine similarity across queries
                </p>

                {result.chunks.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No chunks matched. Try uploading more documents or
                    rephrasing.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {result.chunks.map((chunk) => (
                      <ChunkRow
                        key={chunk.chunkId}
                        chunk={chunk}
                        reranked={result.reranked}
                      />
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {running && !result && (
            <div className="flex flex-1 items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="animate-spin" size={18} />
              <span className="text-sm">Embedding query and searching…</span>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function SliderField({
  label,
  value,
  onChange,
  min,
  max,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  hint: string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
          {label}
        </label>
        <span className="font-mono text-[13px] font-bold text-foreground">
          {value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer accent-primary"
      />
      <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>
    </div>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground">
          {label}
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={cn(
            "relative h-[22px] w-10 rounded-full transition-colors",
            checked ? "bg-primary" : "bg-muted-foreground/40"
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-transform",
              checked ? "translate-x-[20px]" : "translate-x-0.5"
            )}
          />
        </button>
      </div>
      <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>
    </div>
  );
}

function ChunkRow({
  chunk,
  reranked,
}: {
  chunk: PlaygroundChunk;
  reranked: boolean;
}) {
  const isTop = chunk.rank === 1;
  return (
    <div className="flex gap-3 rounded-lg border border-border p-3">
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-bold",
          isTop
            ? "bg-primary text-primary-foreground"
            : "bg-primary/15 text-primary"
        )}
      >
        {chunk.rank}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-[13px] font-semibold text-foreground">
            {chunk.documentTitle}
            {chunk.page !== undefined && (
              <span className="ml-1.5 text-muted-foreground">
                p.{chunk.page}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
            <span>vec {chunk.vecScore.toFixed(3)}</span>
            <span>·</span>
            <span
              className={
                reranked ? "text-muted-foreground" : "font-bold text-primary"
              }
            >
              rrf {chunk.rrfScore.toFixed(3)}
            </span>
            {reranked && (
              <>
                <span>·</span>
                <span className="font-bold text-primary">
                  llm {chunk.finalScore.toFixed(2)}
                </span>
              </>
            )}
          </div>
        </div>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {chunk.preview}
          {chunk.preview.length >= 320 && "…"}
        </p>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15">
          <FlaskConical className="size-6 text-primary" />
        </div>
        <h3 className="text-lg font-bold text-foreground">
          Ready to test retrieval
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Type a question on the left and click Run. You&apos;ll see the
          expanded queries, the chunks pulled from your indexed corpus, and the
          per-stage scores driving Eggbert&apos;s answers.
        </p>
      </div>
    </div>
  );
}
