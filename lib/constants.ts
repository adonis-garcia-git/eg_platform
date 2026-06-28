export const SITE_NAME = "EG Course Q&A Platform";

export const PROMPT_VERSION = "1.1.0";

export const MODELS = {
  embedding: "qwen/qwen3-embedding-8b",
  answer: "claude-sonnet-4-6",
  utility: "claude-haiku-4-5-20251001",
  // Vision-to-text for image ingestion (Phase 3). Sonnet gives the richest
  // diagram reads; a valid id, so it never hits the stale answer-model 404.
  vision: "claude-sonnet-4-6",
} as const;

export const RAG_CONFIG = {
  chunkSize: 1000,
  chunkOverlap: 150,
  topK: 8,
  retrievalLimit: 10,
  rerankedTopK: 5,
  // Qwen3-Embedding-8B (instruction-tuned, MRL@1536) produces cosine
  // similarities in the 0.3–0.65 range for relevant matches — much lower
  // than OpenAI text-embedding-3. Floors below are calibrated for Qwen3.
  multiQueryThreshold: 0.55,
  similarityThreshold: 0.4,
  embeddingModel: MODELS.embedding,
  embeddingDimensions: 1536,
  temperature: 0,
  maxTokens: 2048,
} as const;

export const CONFIDENCE_THRESHOLDS = {
  high: 0.8,
  medium: 0.6,
  low: 0,
} as const;

export const FALLBACK_PHRASE = "I couldn't find this in the course materials";

export const DEFAULT_MAX_QUERIES_PER_DAY = 50;
export const DEFAULT_MAX_QUERIES_PER_MINUTE = 5;
export const DEFAULT_MONTHLY_BUDGET_USD = 50;

// Rough Anthropic API pricing (USD per 1M tokens). Used for the
// hard-course-cap spend estimator. Update when Anthropic changes pricing.
export const MODEL_PRICING = {
  // Sonnet 4.x family
  sonnet: { inputPerMTok: 3, outputPerMTok: 15 },
  // Haiku 4.x family
  haiku: { inputPerMTok: 1, outputPerMTok: 5 },
} as const;

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const tier = model.toLowerCase().includes("haiku")
    ? MODEL_PRICING.haiku
    : MODEL_PRICING.sonnet;
  return (
    (inputTokens * tier.inputPerMTok + outputTokens * tier.outputPerMTok) /
    1_000_000
  );
}
