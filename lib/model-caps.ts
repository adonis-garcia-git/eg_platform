// Anthropic removed the sampling parameters (`temperature`, `top_p`, `top_k`)
// on newer models — Claude Opus 4.7+, Sonnet 5, Opus 5, Fable/Mythos 5 —
// where sending them returns a 400 ("`temperature` is deprecated for this
// model"). Older models (Sonnet 4.6, Opus 4.6, Haiku 4.5, …) still accept
// them, and the RAG pipeline wants temperature 0 there for determinism.
// The answer model is course-configurable and the fallback chain mixes both
// generations, so the decision must be made per resolved model id.

const NO_SAMPLING_PARAMS =
  /claude-(sonnet-5|opus-5|fable|mythos|opus-4-[789])/;

export function supportsTemperature(modelId: string): boolean {
  return !NO_SAMPLING_PARAMS.test(modelId);
}

/** Spread into a generateText/streamText call: `...samplingParams(modelId)`. */
export function samplingParams(modelId: string): { temperature?: number } {
  return supportsTemperature(modelId) ? { temperature: 0 } : {};
}
