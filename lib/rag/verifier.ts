import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { withModelFallback } from "@/lib/rag/model-fallback";
import { samplingParams, reasoningParams } from "@/lib/model-caps";
import { REPAIR_INSTRUCTION } from "@/lib/rag/prompt";

export type Verdict = "supported" | "partial" | "unsupported";

export interface Citation {
  /** 1-based chunk number the model cited as [n]. */
  chunkIndex: number;
  /** The sentence the citation marker sits in. */
  claim: string;
}

export interface CitationVerdict extends Citation {
  verdict: Verdict;
}

export interface VerificationResult {
  verdicts: CitationVerdict[];
  /** chunkIndex (1-based) -> verified (all of its citations supported). */
  perChunkVerified: Record<number, boolean>;
  /** True when no citation is unsupported. */
  citationVerified: boolean;
  unsupportedCount: number;
  /** Distinct claims whose cited passage did not support them. */
  unsupportedClaims: string[];
}

const CITATION_RE = /\[(\d+)\]/g;

/**
 * True when text[i] terminates a sentence. A period between two digits is a
 * decimal point ("16.67%"), not a boundary — treating it as one used to
 * fragment numeric claims ("67% of your overall grade") that then correctly
 * failed verification against their passage.
 */
function isSentenceBoundary(text: string, i: number): boolean {
  const c = text[i];
  if (c === "\n" || c === "!" || c === "?") return true;
  if (c !== ".") return false;
  return !(/\d/.test(text[i - 1] ?? "") && /\d/.test(text[i + 1] ?? ""));
}

/** Find the sentence (by simple terminator boundaries) containing offset `pos`. */
function sentenceAround(text: string, pos: number): string {
  let start = 0;
  for (let i = pos - 1; i >= 0; i--) {
    if (isSentenceBoundary(text, i)) {
      start = i + 1;
      break;
    }
  }
  let end = text.length;
  for (let i = pos; i < text.length; i++) {
    if (isSentenceBoundary(text, i)) {
      end = i + 1;
      break;
    }
  }
  return text.slice(start, end).replace(CITATION_RE, "").replace(/\s+/g, " ").trim();
}

/**
 * Extract every [n] citation and the claim sentence it annotates. A claim that
 * cites multiple passages yields one Citation per passage. Deduplicated by
 * (chunkIndex, claim) so identical pairs are only verified once.
 */
export function extractCitations(text: string): Citation[] {
  const seen = new Set<string>();
  const out: Citation[] = [];
  for (const m of text.matchAll(CITATION_RE)) {
    const chunkIndex = parseInt(m[1], 10);
    const claim = sentenceAround(text, m.index ?? 0);
    const key = `${chunkIndex}::${claim}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ chunkIndex, claim });
  }
  return out;
}

interface ChunkForVerify {
  content: string;
}

async function judgeOne(
  claim: string,
  passage: string,
  utilityModel?: string
): Promise<Verdict> {
  try {
    const result = await withModelFallback("utility", utilityModel, (modelId) =>
      generateText({
        model: anthropic(modelId),
        ...samplingParams(modelId),
        ...reasoningParams(modelId),
        maxOutputTokens: 6,
        prompt: `Does the PASSAGE support the CLAIM?

CLAIM: "${claim}"

PASSAGE:
${passage.slice(0, 1200)}

Answer with exactly one word:
- "supported" if the passage directly supports the claim
- "partial" if it is related but does not fully support it
- "unsupported" if the passage does not support the claim`,
      })
    );
    const word = result.text.toLowerCase();
    if (word.includes("unsupported")) return "unsupported";
    if (word.includes("partial")) return "partial";
    if (word.includes("supported")) return "supported";
    return "unsupported";
  } catch {
    // Fail closed: an unclassifiable claim is treated as unsupported so a
    // flaky judge never silently passes an ungrounded citation.
    return "unsupported";
  }
}

function aggregateVerdicts(verdicts: CitationVerdict[]): VerificationResult {
  const perChunkVerified: Record<number, boolean> = {};
  for (const v of verdicts) {
    const prev = perChunkVerified[v.chunkIndex];
    const ok = v.verdict === "supported";
    perChunkVerified[v.chunkIndex] = prev === undefined ? ok : prev && ok;
  }

  const unsupported = verdicts.filter((v) => v.verdict === "unsupported");
  const unsupportedClaims = Array.from(new Set(unsupported.map((v) => v.claim)));

  return {
    verdicts,
    perChunkVerified,
    citationVerified: unsupported.length === 0,
    unsupportedCount: unsupported.length,
    unsupportedClaims,
  };
}

/**
 * Verify each citation. Out-of-range indices are unsupported for free (no LLM);
 * in-range citations are faithfulness-checked in parallel with the utility model.
 */
export async function verifyCitations(
  citations: Citation[],
  chunks: ChunkForVerify[],
  utilityModel?: string
): Promise<VerificationResult> {
  const verdicts: CitationVerdict[] = await Promise.all(
    citations.map(async (c) => {
      if (c.chunkIndex < 1 || c.chunkIndex > chunks.length) {
        return { ...c, verdict: "unsupported" as Verdict };
      }
      const verdict = await judgeOne(
        c.claim,
        chunks[c.chunkIndex - 1].content,
        utilityModel
      );
      return { ...c, verdict };
    })
  );

  return aggregateVerdicts(verdicts);
}

const BATCH_VERDICT_RE = /"claim"\s*:\s*(\d+)\s*,\s*"verdict"\s*:\s*"(supported|partial|unsupported)"/g;

/**
 * Verify all citations with a single utility-model call instead of one call
 * per claim: same verdicts, ~10x cheaper (the passages are shared context),
 * and latency is one call instead of the straggler of N. Falls back to the
 * per-claim parallel path when the batched response cannot be parsed into a
 * verdict for every claim (so the fail-closed guarantee is preserved).
 */
export async function verifyCitationsBatch(
  citations: Citation[],
  chunks: ChunkForVerify[],
  utilityModel?: string
): Promise<VerificationResult> {
  // Out-of-range citations are unsupported without any LLM; only in-range
  // claims go to the judge.
  const inRange = citations.filter(
    (c) => c.chunkIndex >= 1 && c.chunkIndex <= chunks.length
  );
  const outOfRange: CitationVerdict[] = citations
    .filter((c) => c.chunkIndex < 1 || c.chunkIndex > chunks.length)
    .map((c) => ({ ...c, verdict: "unsupported" as Verdict }));

  if (inRange.length === 0) {
    return aggregateVerdicts(outOfRange);
  }

  try {
    const citedIndices = Array.from(
      new Set(inRange.map((c) => c.chunkIndex))
    ).sort((a, b) => a - b);
    const passages = citedIndices
      .map((n) => `[${n}] ${chunks[n - 1].content.slice(0, 1200)}`)
      .join("\n\n");
    const claims = inRange
      .map((c, i) => `${i + 1}. (cites passage ${c.chunkIndex}) "${c.claim}"`)
      .join("\n");

    const result = await withModelFallback("utility", utilityModel, (modelId) =>
      generateText({
        model: anthropic(modelId),
        ...samplingParams(modelId),
        ...reasoningParams(modelId),
        maxOutputTokens: 40 + inRange.length * 20,
        prompt: `Below are numbered PASSAGES from course documents and a list of CLAIMS. Each claim cites one passage by its number. Judge whether the cited passage supports each claim.

PASSAGES:
${passages}

CLAIMS:
${claims}

For each claim, give exactly one verdict:
- "supported" if the cited passage directly supports the claim
- "partial" if it is related but does not fully support it
- "unsupported" if the cited passage does not support the claim

Return ONLY a JSON array with one object per claim, in claim order:
[{"claim":1,"verdict":"supported"},{"claim":2,"verdict":"unsupported"}]`,
      })
    );

    const parsed = new Map<number, Verdict>();
    for (const m of result.text.matchAll(BATCH_VERDICT_RE)) {
      parsed.set(parseInt(m[1], 10), m[2] as Verdict);
    }

    // Every claim must have a verdict, or the batch response is untrustworthy.
    const verdicts: CitationVerdict[] = inRange.map((c, i) => {
      const verdict = parsed.get(i + 1);
      if (!verdict) throw new Error("batch verdict missing claims");
      return { ...c, verdict };
    });

    // The batched judge runs systematically harsher than the per-claim one
    // (it under-supports later items in long claim lists), and the product's
    // trust banner was calibrated on per-claim behavior (0 failures in 39
    // production answers). Re-check only the claims the batch flagged as
    // unsupported with the per-claim judge — zero extra calls in the common
    // all-supported case, and the historical arbiter decides the flags.
    const recheck = verdicts.filter((v) => v.verdict === "unsupported");
    if (recheck.length > 0) {
      await Promise.all(
        recheck.map(async (v) => {
          v.verdict = await judgeOne(
            v.claim,
            chunks[v.chunkIndex - 1].content,
            utilityModel
          );
        })
      );
    }

    return aggregateVerdicts([...verdicts, ...outOfRange]);
  } catch {
    // Parse failure or judge error: fall back to the per-claim path, which
    // fails closed per claim.
    return verifyCitations(citations, chunks, utilityModel);
  }
}

/**
 * Regenerate the answer once, telling the model which claims were unsupported.
 * Reuses the same system prompt (which carries CONTEXT) plus the prior draft.
 */
export async function repairAnswer(
  system: string,
  question: string,
  draft: string,
  unsupportedClaims: string[],
  answerModel: string,
  maxOutputTokens: number
): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
  const bullets = unsupportedClaims.map((c) => `- ${c}`).join("\n");
  const instruction = REPAIR_INSTRUCTION.replace("{unsupported}", bullets);
  const result = await withModelFallback("answer", answerModel, (modelId) =>
    generateText({
      model: anthropic(modelId),
      system,
      messages: [
        { role: "user", content: question },
        { role: "assistant", content: draft },
        { role: "user", content: instruction },
      ],
      ...samplingParams(modelId),
      ...reasoningParams(modelId),
      maxOutputTokens,
    })
  );
  return {
    text: result.text,
    inputTokens: result.usage.inputTokens ?? 0,
    outputTokens: result.usage.outputTokens ?? 0,
  };
}
