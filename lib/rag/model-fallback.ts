import { MODELS } from "@/lib/constants";

/**
 * Fallback chain for each role. If the configured model returns
 * "model_not_found" / 404 / NotFoundError, the helper walks down this list
 * until something works. Order: newest → oldest, all known good IDs.
 */
export const MODEL_FALLBACKS: Record<string, string[]> = {
  // answer model: Claude Sonnet line. The default is claude-sonnet-5; if a
  // deployment's API tier doesn't yet resolve it, fall back to the prior
  // default (claude-sonnet-4-6) then the older known-good Sonnet ids.
  [MODELS.answer]: [
    MODELS.answer,
    "claude-sonnet-4-6",
    "claude-3-5-sonnet-20241022",
    "claude-3-5-sonnet-latest",
  ],
  // utility model: Claude Haiku line
  [MODELS.utility]: [
    MODELS.utility,
    "claude-haiku-4-5-20251001",
    "claude-3-5-haiku-20241022",
    "claude-3-5-haiku-latest",
  ],
  // embedding model: Qwen line on OpenRouter
  [MODELS.embedding]: [
    MODELS.embedding,
    "qwen/qwen3-embedding-8b",
    "qwen/qwen3-embedding-4b",
  ],
};

// Sampling-params support is model-generation-dependent; the single source
// of truth is `samplingParams(modelId)` in lib/model-caps.ts.

export function isModelNotFound(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  // The AI SDK throws AI_APICallError whose `.message` is just
  // "model: <id>" — the 404 lives on `.statusCode`, not the message. Check
  // both the status code and the text so a bad model id always advances.
  const e = error as {
    statusCode?: number;
    status?: number;
    message?: string;
    responseBody?: string;
  };
  if (e.statusCode === 404 || e.status === 404) return true;
  const haystack = `${e.message ?? ""} ${e.responseBody ?? ""}`.toLowerCase();
  return (
    haystack.includes("model_not_found") ||
    haystack.includes("not_found_error") ||
    haystack.includes("not found") ||
    haystack.includes("404")
  );
}

/** Deduplicate while preserving order. */
function dedupe(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

/**
 * Resolve the ordered list of model IDs to try for a given role.
 * Always begins with `requested` so callers control the primary choice
 * (e.g. when reading from course.settings.answerModel).
 */
export function resolveFallbackChain(
  role: "answer" | "utility" | "embedding",
  requested?: string
): string[] {
  const primary = requested ?? MODELS[role];
  const baseChain = MODEL_FALLBACKS[primary] ?? [];
  return dedupe([primary, ...baseChain, MODELS[role]]);
}

/**
 * Run `fn(modelId)` with the resolved chain. On model_not_found, advances
 * to the next entry. Other errors propagate immediately.
 */
export async function withModelFallback<T>(
  role: "answer" | "utility" | "embedding",
  requested: string | undefined,
  fn: (modelId: string) => Promise<T>
): Promise<T> {
  const chain = resolveFallbackChain(role, requested);
  let lastError: unknown;
  for (const modelId of chain) {
    try {
      return await fn(modelId);
    } catch (err) {
      lastError = err;
      if (!isModelNotFound(err)) throw err;
      console.warn(
        `[model-fallback] ${role} model "${modelId}" not found, trying next…`
      );
    }
  }
  throw lastError ?? new Error(`No working model in chain for role "${role}"`);
}
