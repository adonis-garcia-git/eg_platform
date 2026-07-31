export const SITE_NAME = "EG Course Q&A Platform";

// 1.3.0: voice/format contract (plain paragraphs, no emojis or em/en
// dashes, answer-first, no bold-lead-in bullets, number/date conventions).
// Semantic-cache entries are stamped with this version and a mismatch reads
// as a miss, so bumping it retires old-style cached answers without a wipe.
export const PROMPT_VERSION = "1.3.0";

export const MODELS = {
  embedding: "qwen/qwen3-embedding-8b",
  answer: "claude-sonnet-5",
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
  // multiQueryThreshold sits just above the similarity floor: expansion is
  // the recall rescue for weak matches, not a default extra ~2-3s on
  // ordinary questions (most relevant matches score 0.45+).
  multiQueryThreshold: 0.45,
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

// Backstop for answer length when the course sets no override. The brevity
// rule in the system prompt does the real work; this cap only prevents the
// multi-section-essay pathology (~600 tokens ≈ 450 words ≈ 8-9s generation).
export const DEFAULT_MAX_OUTPUT_TOKENS = 600;

// Work-review critiques are long-form by design: a one-sentence summary plus a
// Strength / Gap / Suggestion for EACH rubric criterion (5-8 is common) and a
// follow-up line. The short-answer Q&A cap above truncates them mid-critique,
// so review generation floors its output budget here instead of reusing the
// Q&A `maxOutputTokens` setting. A course may raise it, never lower it below
// this floor (a truncated rubric review is worse than a slightly longer one).
export const DEFAULT_REVIEW_MAX_OUTPUT_TOKENS = 4000;

// Pre-warm treats cache entries expiring within this window as misses, so
// common questions are re-generated before they expire rather than after
// (refresh-on-expiry).
export const CACHE_REFRESH_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

// Empty-state suggestion cards. Shared with the semantic-cache pre-warm so
// the exact questions students click are always warm (~1s instead of 8-30s).
// Grounded in the real EG 1004 corpus (lab reports, the semester-long design
// project, technical memos, presenting data) plus the ingested syllabus
// (grading, Brightspace) — kept general and answerable, no unanswerable
// topics like a midterm the course doesn't have.
export const SUGGESTED_QUESTIONS = [
  "How is my grade broken down?",
  "How do I write a lab report?",
  "What is the semester-long design project?",
  "How do I submit my work on Brightspace?",
  "What should a technical memo include?",
  "How do I present data in a report?",
] as const;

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
