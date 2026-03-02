export const SITE_NAME = "EG Course Q&A Platform";

export const PROMPT_VERSION = "1.1.0";

export const RAG_CONFIG = {
  chunkSize: 1000,
  chunkOverlap: 150,
  topK: 8,
  retrievalLimit: 10,
  rerankedTopK: 5,
  multiQueryThreshold: 0.75,
  similarityThreshold: 0.7,
  embeddingModel: "qwen3-embedding-8b",
  embeddingDimensions: 1536,
  temperature: 0,
  maxTokens: 2048,
} as const;

export const CONFIDENCE_THRESHOLDS = {
  high: 0.8,
  medium: 0.6,
  low: 0,
} as const;
