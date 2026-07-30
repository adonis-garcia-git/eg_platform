import { OpenAIEmbeddings } from "@langchain/openai";
import { MODELS, RAG_CONFIG } from "@/lib/constants";
import { normalizeQuery } from "@/lib/rag/normalize";

export { normalizeQuery };

export class EmbeddingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbeddingError";
  }
}

export const QUERY_INSTRUCTION_PREFIX =
  "Instruct: Given a student question about a university course, retrieve relevant passages\nQuery: ";

// The OpenRouter embedding call sits on the critical path of every chat
// request. Median latency is ~0.6s, but without a timeout the tail has been
// measured at 8-21s. First attempt is cut fast (a retry usually lands on a
// faster provider edge); the retry gets a patient budget so a genuinely
// slow-but-healthy provider still succeeds instead of failing the request.
const EMBED_ATTEMPT_TIMEOUTS_MS = [3000, 8000];

/**
 * Embed a single query via OpenRouter with per-attempt timeouts and one
 * retry. Shared by the chat route, the retriever, and the cache pre-warm so
 * all query vectors are produced identically (same instruction prefix, same
 * normalization, same dimensions).
 */
export async function embedQueryHttp(query: string): Promise<number[]> {
  let lastError: unknown;
  for (const timeoutMs of EMBED_ATTEMPT_TIMEOUTS_MS) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: MODELS.embedding,
          input: QUERY_INSTRUCTION_PREFIX + normalizeQuery(query),
          dimensions: RAG_CONFIG.embeddingDimensions,
          // OpenRouter load-balances this model across providers, some of
          // which stall for 20s+ (measured). Latency-sorted routing keeps
          // the interactive path on the fastest healthy provider.
          provider: { sort: "latency" },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new EmbeddingError(
          `Embedding API error (${response.status}): ${errorText}`
        );
      }

      const data = await response.json();
      return data.data[0].embedding;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new EmbeddingError(`Failed to embed query: ${String(lastError)}`);
}

export function getEmbeddingModel(): OpenAIEmbeddings {
  return new OpenAIEmbeddings({
    modelName: "qwen/qwen3-embedding-8b",
    dimensions: 1536,
    configuration: {
      baseURL: "https://openrouter.ai/api/v1",
    },
    openAIApiKey: process.env.OPENROUTER_API_KEY,
  });
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  try {
    return await getEmbeddingModel().embedDocuments(texts);
  } catch (error) {
    throw new EmbeddingError(
      `Failed to embed texts: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function embedQuery(query: string): Promise<number[]> {
  try {
    return await getEmbeddingModel().embedQuery(
      QUERY_INSTRUCTION_PREFIX + query,
    );
  } catch (error) {
    throw new EmbeddingError(
      `Failed to embed query: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
