import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { withModelFallback } from "@/lib/rag/model-fallback";

// Pass thresholds for a golden question.
export const RECALL_PASS = 0.5;
export const FAITHFULNESS_PASS = 0.7;

export interface RetrievalMetrics {
  // -1 is a sentinel meaning "not applicable" (golden has no expected sources).
  recallAtK: number;
  mrr: number;
}

/**
 * Retrieval quality vs ground truth, matched on document title (case- and
 * whitespace-insensitive). Titles are the stable signal across re-embeds.
 */
export function computeRetrievalMetrics(
  expectedTitles: string[],
  actualTitles: string[]
): RetrievalMetrics {
  const expected = expectedTitles.map((t) => t.trim().toLowerCase());
  if (expected.length === 0) return { recallAtK: -1, mrr: -1 };

  const actual = actualTitles.map((t) => t.trim().toLowerCase());
  const matched = expected.filter((t) => actual.includes(t));
  const recallAtK = matched.length / expected.length;
  const firstRank = actual.findIndex((t) => expected.includes(t));
  const mrr = firstRank >= 0 ? 1 / (firstRank + 1) : 0;
  return { recallAtK, mrr };
}

/**
 * Faithfulness judge: how well is every factual claim in `answer` supported by
 * the retrieved `numberedChunks`? Returns 0..1. Uses the course utility model.
 * Returns 0 on any failure so a flaky judge never silently passes a run.
 */
export async function judgeFaithfulness(
  question: string,
  numberedChunks: string,
  answer: string,
  utilityModel?: string
): Promise<number> {
  try {
    const result = await withModelFallback("utility", utilityModel, (modelId) =>
      generateText({
        model: anthropic(modelId),
        temperature: 0,
        maxOutputTokens: 10,
        prompt: `You are grading whether an AI tutor's answer is GROUNDED in the provided course passages (it must not assert anything the passages do not support).

Question: "${question}"

Passages:
${numberedChunks}

Answer:
${answer}

Score how well every factual claim in the Answer is supported by the Passages, from 0 (fabricated / unsupported) to 100 (fully grounded). Reply with ONLY the integer.`,
      })
    );
    const match = result.text.match(/\d+/);
    if (!match) return 0;
    return Math.max(0, Math.min(1, parseInt(match[0], 10) / 100));
  } catch {
    return 0;
  }
}

export interface PassInput {
  shouldBeAnswered: boolean;
  wasAnswered: boolean;
  recallAtK: number;
  confidenceScore: number;
  minConfidence?: number | null;
  faithfulnessScore: number;
}

export interface PassVerdict {
  passed: boolean;
  failReason?: string;
}

/** Combine the per-question signals into a single pass/fail with a reason. */
export function decidePass(input: PassInput): PassVerdict {
  const answeredMatch = input.wasAnswered === input.shouldBeAnswered;
  const retrievalOk = input.recallAtK < 0 || input.recallAtK >= RECALL_PASS;
  const confidenceOk =
    input.minConfidence == null ||
    input.confidenceScore >= input.minConfidence;
  const faithfulnessOk =
    !input.shouldBeAnswered || input.faithfulnessScore >= FAITHFULNESS_PASS;

  if (!answeredMatch) {
    return {
      passed: false,
      failReason: `answered=${input.wasAnswered}, expected=${input.shouldBeAnswered}`,
    };
  }
  if (!retrievalOk) {
    return {
      passed: false,
      failReason: `recall ${input.recallAtK.toFixed(2)} < ${RECALL_PASS}`,
    };
  }
  if (!confidenceOk) {
    return {
      passed: false,
      failReason: `confidence ${input.confidenceScore.toFixed(2)} < ${input.minConfidence}`,
    };
  }
  if (!faithfulnessOk) {
    return {
      passed: false,
      failReason: `faithfulness ${input.faithfulnessScore.toFixed(2)} < ${FAITHFULNESS_PASS}`,
    };
  }
  return { passed: true };
}
