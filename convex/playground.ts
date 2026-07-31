import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { requireAdminAction } from "./authHelpers";
import { MODELS, RAG_CONFIG } from "../lib/constants";

const RRF_K = 60;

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

export interface PlaygroundResponse {
  expansions: string[];
  chunks: PlaygroundChunk[];
  reranked: boolean;
  latencyMs: number;
}

async function embedQuery(query: string): Promise<number[]> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not configured");

  const res = await fetch("https://openrouter.ai/api/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELS.embedding,
      input:
        "Instruct: Given a student question about a university course, retrieve relevant passages\nQuery: " +
        query,
      dimensions: RAG_CONFIG.embeddingDimensions,
    }),
  });

  if (!res.ok) {
    throw new Error(`Embedding API error (${res.status}): ${await res.text()}`);
  }

  const json = await res.json();
  return json.data[0].embedding as number[];
}

async function expandQuery(
  query: string,
  count: number
): Promise<string[]> {
  if (count <= 1) return [query];

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return [query];
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELS.utility,
      max_tokens: 400,
      temperature: 0.4,
      system:
        "You generate alternative phrasings of a student's question for retrieval. " +
        "Return ONLY the alternative queries, one per line, no numbering or commentary. " +
        "Each variant should preserve the original meaning but use different vocabulary, " +
        "specificity, or sentence structure.",
      messages: [
        {
          role: "user",
          content: `Original question: ${query}\n\nGenerate ${count - 1} alternative phrasings (one per line):`,
        },
      ],
    }),
  });

  if (!res.ok) return [query];

  const json = await res.json();
  const text: string =
    json.content?.[0]?.type === "text" ? json.content[0].text : "";
  const variants = text
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, count - 1);

  return [query, ...variants];
}

interface RerankResult {
  index: number;
  score: number;
}

async function llmRerank(
  query: string,
  chunks: Array<{ documentTitle: string; preview: string }>
): Promise<RerankResult[] | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey || chunks.length === 0) return null;

  const numbered = chunks
    .map(
      (c, i) =>
        `[${i}] (${c.documentTitle}) ${c.preview.slice(0, 280)}`
    )
    .join("\n\n");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELS.utility,
      max_tokens: 800,
      temperature: 0,
      system:
        "You are a relevance reranker. Score each numbered passage from 0 to 100 " +
        "based on how well it answers the user's query. " +
        'Respond ONLY with one JSON object: {"scores":[{"index":N,"score":S},...]} — no prose.',
      messages: [
        {
          role: "user",
          content: `Query: ${query}\n\nPassages:\n${numbered}`,
        },
      ],
    }),
  });

  if (!res.ok) return null;

  try {
    const json = await res.json();
    const text: string =
      json.content?.[0]?.type === "text" ? json.content[0].text : "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as { scores: RerankResult[] };
    return parsed.scores;
  } catch {
    return null;
  }
}

export const testQuery = action({
  args: {
    query: v.string(),
    courseId: v.id("courses"),
    topK: v.optional(v.number()),
    mqExpansions: v.optional(v.number()),
    llmRerank: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<PlaygroundResponse> => {
    await requireAdminAction(ctx);

    const start = Date.now();
    const topK = Math.min(Math.max(args.topK ?? 8, 1), 20);
    const mqCount = Math.min(Math.max(args.mqExpansions ?? 1, 1), 8);
    const useRerank = args.llmRerank === true;

    const expansions = await expandQuery(args.query, mqCount);
    const uniqueQueries = Array.from(new Set(expansions));

    const embeddings = await Promise.all(uniqueQueries.map(embedQuery));

    const perQueryHits: Array<
      Array<{ chunkId: string; vecScore: number; rank: number }>
    > = await Promise.all(
      embeddings.map(async (vector) => {
        const results = await ctx.vectorSearch("chunks", "by_embedding", {
          vector,
          limit: topK * 2,
          filter: (q) => q.eq("courseId", args.courseId),
        });
        return results.map((r, i) => ({
          chunkId: r._id,
          vecScore: r._score,
          rank: i + 1,
        }));
      })
    );

    const fused = new Map<
      string,
      { rrfScore: number; bestVecScore: number }
    >();
    for (const hits of perQueryHits) {
      for (const h of hits) {
        const prev = fused.get(h.chunkId) ?? {
          rrfScore: 0,
          bestVecScore: 0,
        };
        prev.rrfScore += 1 / (RRF_K + h.rank);
        prev.bestVecScore = Math.max(prev.bestVecScore, h.vecScore);
        fused.set(h.chunkId, prev);
      }
    }

    const prelim: Array<
      PlaygroundChunk & { _fusedKey: string }
    > = [];
    const candidateIds = Array.from(fused.entries())
      .sort((a, b) => b[1].rrfScore - a[1].rrfScore)
      .slice(0, topK * 3);

    for (const [chunkId, scores] of candidateIds) {
      const chunk: Doc<"chunks"> | null = await ctx.runQuery(
        internal.chunks.getById,
        { id: chunkId as never }
      );
      // Pending chunks are staged replacements mid-swap — never serve them.
      if (!chunk || chunk.pending) continue;
      const doc: Doc<"documents"> | null = await ctx.runQuery(
        internal.documents.getInternal,
        { id: chunk.documentId }
      );

      prelim.push({
        rank: 0,
        chunkId,
        documentId: chunk.documentId,
        documentTitle: doc?.title ?? "Unknown",
        page: chunk.metadata.pageNumber,
        chunkIndex: chunk.metadata.chunkIndex,
        vecScore: scores.bestVecScore,
        rrfScore: scores.rrfScore,
        finalScore: scores.rrfScore,
        preview: chunk.content.slice(0, 320),
        _fusedKey: chunkId,
      });
    }

    let reranked = false;
    if (useRerank && prelim.length > 0) {
      const scored = await llmRerank(
        args.query,
        prelim.map((c) => ({
          documentTitle: c.documentTitle,
          preview: c.preview,
        }))
      );
      if (scored) {
        reranked = true;
        const scoreMap = new Map<number, number>();
        for (const s of scored) scoreMap.set(s.index, s.score);
        prelim.forEach((c, i) => {
          c.finalScore = (scoreMap.get(i) ?? 0) / 100;
        });
        prelim.sort((a, b) => b.finalScore - a.finalScore);
      }
    }

    const top = prelim.slice(0, topK).map((c, i) => ({
      ...c,
      rank: i + 1,
    }));

    return {
      expansions,
      chunks: top.map(({ _fusedKey: _ignored, ...c }) => c),
      reranked,
      latencyMs: Date.now() - start,
    };
  },
});
