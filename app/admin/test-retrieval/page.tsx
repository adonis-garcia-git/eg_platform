"use client";

import { useState } from "react";
import { useAction, useQuery } from "convex/react";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { TestSearchResponse } from "@/convex/search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

// Calibrated for Qwen3-Embedding-8B (MRL@1536). Relevant matches typically
// score 0.45–0.65; unrelated content sits below ~0.35.
function scoreColor(score: number): string {
  if (score >= 0.55) return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
  if (score >= 0.4) return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400";
  return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
}

export default function TestRetrievalPage() {
  const course = useQuery(api.courses.getActive);
  const testSearch = useAction(api.search.testSearch);

  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(10);
  const [threshold, setThreshold] = useState(0);
  const [running, setRunning] = useState(false);
  const [response, setResponse] = useState<TestSearchResponse | null>(null);

  if (course === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (course === null) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="text-lg font-medium">No Active Course</h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Initialize a course before testing retrieval.
        </p>
      </div>
    );
  }

  async function handleRun() {
    if (!query.trim()) {
      toast.error("Enter a question to test");
      return;
    }
    setRunning(true);
    try {
      const res = await testSearch({
        query: query.trim(),
        courseId: course!._id,
        limit,
        similarityThreshold: threshold,
      });
      setResponse(res);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Retrieval failed"
      );
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Test retrieval</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Run a query against the vector index and inspect what chunks would
          be returned, with raw scores. The LLM answer step is skipped — this
          is for debugging retrieval quality.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Query</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="Ask a question the way a student would. e.g. 'When is the lab 3 deadline?'"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            rows={3}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="limit">Top K</Label>
              <Input
                id="limit"
                type="number"
                min={1}
                max={20}
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="mt-1 w-32"
              />
            </div>
            <div>
              <Label htmlFor="threshold">Score floor</Label>
              <Input
                id="threshold"
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="mt-1 w-32"
              />
            </div>
          </div>

          <Button onClick={handleRun} disabled={running}>
            {running ? <Loader2 className="animate-spin" /> : <Search />}
            {running ? "Running…" : "Run retrieval"}
          </Button>
          <p className="text-muted-foreground text-xs">
            Score scale (Qwen3-Embedding-8B): green ≥ 0.55 = strong match,
            yellow ≥ 0.40 = partial, red &lt; 0.40 = unrelated. Don&apos;t expect
            OpenAI-style 0.8+ scores from this model.
          </p>
        </CardContent>
      </Card>

      {response ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>
              Results
              <span className="text-muted-foreground ml-2 text-sm font-normal">
                {response.results.length} chunks · {response.latencyMs}ms · dim {response.embeddingDimensions}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {response.results.length === 0 ? (
              <p className="text-muted-foreground text-sm italic">
                No chunks returned. Either no documents are indexed, or
                everything fell below the score floor.
              </p>
            ) : (
              response.results.map((r, i) => (
                <div
                  key={r.chunkId}
                  className="rounded-md border p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={scoreColor(r.score)}>
                      score {r.score.toFixed(3)}
                    </Badge>
                    <Badge variant="secondary">#{i + 1}</Badge>
                    <span className="text-sm font-medium">
                      {r.documentTitle}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      chunk {r.chunkIndex}
                    </span>
                  </div>
                  {r.contextSummary ? (
                    <p className="text-muted-foreground text-xs italic">
                      {r.contextSummary}
                    </p>
                  ) : null}
                  <pre className="bg-muted rounded-md p-3 text-xs whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
                    {r.content}
                  </pre>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
