import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import {
  RAG_CONFIG,
  CONFIDENCE_THRESHOLDS,
} from "@/lib/constants";
import { QUERY_INSTRUCTION_PREFIX } from "@/lib/rag/embeddings";
import type { ConfidenceLevel } from "@/lib/rag/prompt";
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
  };
  embeddingModel: string;
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
}

async function embedQueryEdge(query: string): Promise<number[]> {
  const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "qwen/qwen3-embedding-8b",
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

export async function retrieveChunks(
  query: string,
  courseId: Id<"courses">,
  convexUrl: string
): Promise<RetrievalResult> {
  const client = new ConvexHttpClient(convexUrl);

  // Embed the query using direct fetch (Edge-compatible)
  const embedding = await embedQueryEdge(query);

  // Run vector search via Convex action
  const results = await client.action(api.search.vectorSearch, {
    embedding,
    courseId,
    limit: RAG_CONFIG.topK,
  });

  // Filter by similarity threshold
  const filteredChunks: RetrievedChunk[] = results
    .filter((r: { _score: number }) => r._score >= RAG_CONFIG.similarityThreshold)
    .map((r: {
      _id: Id<"chunks">;
      _score: number;
      documentId: Id<"documents">;
      documentTitle: string;
      courseId: Id<"courses">;
      content: string;
      metadata: { pageNumber?: number; sectionHeading?: string; chunkIndex: number };
      embeddingModel: string;
    }) => ({
      _id: r._id,
      _score: r._score,
      documentId: r.documentId,
      documentTitle: r.documentTitle,
      courseId: r.courseId,
      content: r.content,
      metadata: r.metadata,
      embeddingModel: r.embeddingModel,
    }));

  // Compute confidence
  const confidenceScore =
    filteredChunks.length > 0
      ? filteredChunks.reduce((sum, c) => sum + c._score, 0) /
        filteredChunks.length
      : 0;

  const confidenceLevel = computeConfidenceLevel(confidenceScore);

  return { chunks: filteredChunks, confidenceScore, confidenceLevel };
}
