import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import {
  RAG_CONFIG,
  CONFIDENCE_THRESHOLDS,
  MODELS,
} from "@/lib/constants";
import { QUERY_INSTRUCTION_PREFIX } from "@/lib/rag/embeddings";
import { MULTI_QUERY_PROMPT, RERANK_PROMPT } from "@/lib/rag/prompt";
import type { ConfidenceLevel } from "@/lib/rag/prompt";
import { withModelFallback } from "@/lib/rag/model-fallback";
import type { Id } from "@/convex/_generated/dataModel";

export interface RetrievedChunk {
  _id: Id<"chunks">;
  _score: number;
  documentId: Id<"documents">;
  documentTitle: string;
  courseId: Id<"courses">;
  content: string;
  metadata: {
    pageNumber?: number;
    sectionHeading?: string;
    chunkIndex: number;
    mediaType?: "text" | "diagram" | "image";
    imageStorageId?: Id<"_storage">;
  };
  embeddingModel: string;
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
  queryEmbedding: number[];
}

async function embedQueryEdge(query: string): Promise<number[]> {
  const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELS.embedding,
      input: QUERY_INSTRUCTION_PREFIX + query,
      dimensions: RAG_CONFIG.embeddingDimensions,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Embedding API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  return data.data[0].embedding;
}

function computeConfidenceLevel(score: number): ConfidenceLevel {
  if (score >= CONFIDENCE_THRESHOLDS.high) return "high";
  if (score >= CONFIDENCE_THRESHOLDS.medium) return "medium";
  return "low";
}

async function expandQuery(
  query: string,
  utilityModel?: string
): Promise<string[]> {
  try {
    const result = await withModelFallback("utility", utilityModel, (modelId) =>
      generateText({
        model: anthropic(modelId),
        prompt: MULTI_QUERY_PROMPT.replace("{question}", query),
        temperature: 0,
        maxOutputTokens: 200,
      })
    );
    return result.text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 3);
  } catch {
    return [];
  }
}

function mergeByRRF(resultSets: RetrievedChunk[][]): RetrievedChunk[] {
  const k = 60;
  const scoreMap = new Map<string, { chunk: RetrievedChunk; score: number }>();

  for (const results of resultSets) {
    for (let rank = 0; rank < results.length; rank++) {
      const chunk = results[rank];
      const id = chunk._id;
      const rrfScore = 1 / (k + rank);
      const existing = scoreMap.get(id);
      if (existing) {
        existing.score += rrfScore;
        // Keep the higher _score version
        if (chunk._score > existing.chunk._score) {
          existing.chunk = chunk;
        }
      } else {
        scoreMap.set(id, { chunk, score: rrfScore });
      }
    }
  }

  return Array.from(scoreMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, RAG_CONFIG.retrievalLimit)
    .map((entry) => entry.chunk);
}

async function rerankChunks(
  query: string,
  chunks: RetrievedChunk[],
  topK: number,
  utilityModel?: string
): Promise<RetrievedChunk[]> {
  if (chunks.length <= 1) return chunks;

  try {
    const passagesWithNumbers = chunks
      .map((chunk, i) => `[${i + 1}] ${chunk.content.slice(0, 300)}`)
      .join("\n\n");

    const result = await withModelFallback("utility", utilityModel, (modelId) =>
      generateText({
        model: anthropic(modelId),
        prompt: RERANK_PROMPT.replace("{question}", query).replace(
          "{passages_with_numbers}",
          passagesWithNumbers
        ),
        temperature: 0,
        maxOutputTokens: 100,
      })
    );

    const indices = result.text
      .trim()
      .split(",")
      .map((s) => parseInt(s.trim(), 10) - 1)
      .filter((idx) => idx >= 0 && idx < chunks.length);

    if (indices.length === 0) return chunks.slice(0, topK);

    // De-duplicate indices while preserving order
    const seen = new Set<number>();
    const uniqueIndices: number[] = [];
    for (const idx of indices) {
      if (!seen.has(idx)) {
        seen.add(idx);
        uniqueIndices.push(idx);
      }
    }

    return uniqueIndices
      .slice(0, topK)
      .map((idx) => chunks[idx]);
  } catch {
    // Fallback to original order on parse failure
    return chunks.slice(0, topK);
  }
}

type VectorSearchResult = {
  _id: Id<"chunks">;
  _score: number;
  documentId: Id<"documents">;
  documentTitle: string;
  courseId: Id<"courses">;
  content: string;
  metadata: { pageNumber?: number; sectionHeading?: string; chunkIndex: number };
  embeddingModel: string;
};

async function vectorSearch(
  client: ConvexHttpClient,
  embedding: number[],
  courseId: Id<"courses">,
  similarityThreshold: number
): Promise<RetrievedChunk[]> {
  const results: VectorSearchResult[] = await client.action(
    api.search.vectorSearch,
    {
      embedding,
      courseId,
      limit: RAG_CONFIG.retrievalLimit,
    }
  );

  return results
    .filter((r) => r._score >= similarityThreshold)
    .map((r) => ({
      _id: r._id,
      _score: r._score,
      documentId: r.documentId,
      documentTitle: r.documentTitle,
      courseId: r.courseId,
      content: r.content,
      metadata: r.metadata,
      embeddingModel: r.embeddingModel,
    }));
}

export interface RetrieveOptions {
  topK?: number;
  similarityThreshold?: number;
  utilityModel?: string;
}

export async function retrieveChunks(
  query: string,
  courseId: Id<"courses">,
  convexUrl: string,
  precomputedEmbedding?: number[],
  options: RetrieveOptions = {}
): Promise<RetrievalResult> {
  const client = new ConvexHttpClient(convexUrl);
  const topK = options.topK ?? RAG_CONFIG.rerankedTopK;
  const similarityThreshold =
    options.similarityThreshold ?? RAG_CONFIG.similarityThreshold;
  const utilityModel = options.utilityModel;

  // Embed the query (or use precomputed)
  const queryEmbedding = precomputedEmbedding ?? (await embedQueryEdge(query));

  // Run initial vector search
  let chunks = await vectorSearch(
    client,
    queryEmbedding,
    courseId,
    similarityThreshold
  );

  // Check if best score is below multi-query threshold
  const bestScore =
    chunks.length > 0 ? Math.max(...chunks.map((c) => c._score)) : 0;

  if (bestScore < RAG_CONFIG.multiQueryThreshold && chunks.length > 0) {
    // Expand query and search with variations
    const alternativeQueries = await expandQuery(query, utilityModel);

    if (alternativeQueries.length > 0) {
      // Embed all variations in parallel
      const altEmbeddings = await Promise.all(
        alternativeQueries.map((q) => embedQueryEdge(q))
      );

      // Search all variations in parallel
      const altResults = await Promise.all(
        altEmbeddings.map((emb) =>
          vectorSearch(client, emb, courseId, similarityThreshold)
        )
      );

      // Merge via RRF (include original results)
      chunks = mergeByRRF([chunks, ...altResults]);
    }
  }

  // Re-rank top chunks
  if (chunks.length > 1) {
    chunks = await rerankChunks(query, chunks, topK, utilityModel);
  }

  // Compute confidence
  const confidenceScore =
    chunks.length > 0
      ? chunks.reduce((sum, c) => sum + c._score, 0) / chunks.length
      : 0;

  const confidenceLevel = computeConfidenceLevel(confidenceScore);

  return { chunks, confidenceScore, confidenceLevel, queryEmbedding };
}
