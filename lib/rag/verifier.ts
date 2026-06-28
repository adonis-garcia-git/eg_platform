import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { withModelFallback } from "@/lib/rag/model-fallback";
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

/** Find the sentence (by simple terminator boundaries) containing offset `pos`. */
function sentenceAround(text: string, pos: number): string {
  const before = text.slice(0, pos);
  const startMatch = before.search(/[.!?\n][^.!?\n]*$/);
  const start = startMatch === -1 ? 0 : startMatch + 1;
  const afterIdx = text.slice(pos).search(/[.!?\n]/);
  const end = afterIdx === -1 ? text.length : pos + afterIdx + 1;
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
        temperature: 0,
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
      temperature: 0,
      maxOutputTokens,
    })
  );
  return {
    text: result.text,
    inputTokens: result.usage.inputTokens ?? 0,
    outputTokens: result.usage.outputTokens ?? 0,
  };
}
