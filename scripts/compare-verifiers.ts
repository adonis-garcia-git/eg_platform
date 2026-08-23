/**
 * One-off diagnostic: generate the answer for a question and run BOTH
 * citation verifiers (per-claim parallel vs single batched call) on the same
 * claims, printing verdict disagreements.
 *
 * Usage: npx tsx --env-file=.env.local scripts/compare-verifiers.ts "question"
 */
import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { retrieveChunks } from "../lib/rag/retriever";
import { buildSystemPrompt } from "../lib/rag/prompt";
import {
  extractCitations,
  verifyCitations,
  verifyCitationsBatch,
} from "../lib/rag/verifier";
import { stripFollowUpSuggestions } from "../lib/rag/followups";
import type { Id } from "../convex/_generated/dataModel";

const COURSE_ID = "jd78xqq9kg7svf1d6pdsxn7f8d84ewms" as Id<"courses">;
const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL!;

async function main() {
  const question = process.argv[2] ?? "How are labs graded?";
  console.log("Q:", question);

  const { chunks, confidenceLevel } = await retrieveChunks(
    question,
    COURSE_ID,
    CONVEX_URL,
    undefined,
    { topK: 8, similarityThreshold: 0.4 }
  );
  console.log("chunks:", chunks.length);

  const system = buildSystemPrompt(chunks, confidenceLevel, "", {
    fallbackBehavior: "eggbert",
    followUpEnabled: true,
  });
  const gen = await generateText({
    model: anthropic("claude-sonnet-4-6"),
    system,
    messages: [{ role: "user", content: question }],
    temperature: 0,
    maxOutputTokens: 600,
  });
  const cleaned = stripFollowUpSuggestions(gen.text);
  const citations = extractCitations(cleaned);
  console.log("citations:", citations.length);

  const [perClaim, batch] = await Promise.all([
    verifyCitations(citations, chunks),
    verifyCitationsBatch(citations, chunks),
  ]);

  console.log("\nper-claim: verified =", perClaim.citationVerified, "unsupported =", perClaim.unsupportedCount);
  console.log("batch:     verified =", batch.citationVerified, "unsupported =", batch.unsupportedCount);

  for (let i = 0; i < citations.length; i++) {
    const a = perClaim.verdicts[i];
    const b = batch.verdicts.find(
      (v) => v.chunkIndex === a.chunkIndex && v.claim === a.claim
    );
    const mark = a.verdict === b?.verdict ? "  " : "!!";
    console.log(
      `${mark} [${a.chunkIndex}] per=${a.verdict} batch=${b?.verdict} :: ${a.claim.slice(0, 90)}`
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
