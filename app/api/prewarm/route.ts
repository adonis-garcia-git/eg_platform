import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { ConvexHttpClient } from "convex/browser";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { retrieveChunks } from "@/lib/rag/retriever";
import { buildSystemPrompt, PROMPT_VERSION } from "@/lib/rag/prompt";
import { sanitizeAnswerText } from "@/lib/rag/sanitize";
import { embedQueryHttp, normalizeQuery } from "@/lib/rag/embeddings";
import {
  extractCitations,
  verifyCitationsBatch,
  repairAnswer,
} from "@/lib/rag/verifier";
import { selectDisplaySources } from "@/lib/rag/sources";
import { stripFollowUpSuggestions } from "@/lib/rag/followups";
import { withModelFallback } from "@/lib/rag/model-fallback";
import { samplingParams, reasoningParams } from "@/lib/model-caps";
import {
  MODELS,
  FALLBACK_PHRASE,
  SUGGESTED_QUESTIONS,
  DEFAULT_MAX_OUTPUT_TOKENS,
  CACHE_REFRESH_WINDOW_MS,
} from "@/lib/constants";
import { getServerEnv } from "@/lib/env";
import * as Sentry from "@sentry/nextjs";

export const runtime = "nodejs";
export const maxDuration = 300;

const bodySchema = z.object({
  courseId: z.string(),
  // Extra questions to warm beyond the suggestion cards + top clusters.
  questions: z.array(z.string()).optional(),
});

const MAX_QUESTIONS_PER_RUN = 12;

/**
 * Semantic-cache pre-warm: generate + cache answers for the empty-state
 * suggestion cards and the course's most-asked cluster questions, so the
 * exact first-touch questions students click resolve from cache (~1s)
 * instead of the cold path (8-30s).
 *
 * Kicked off by the Convex cron (convex/prewarm.ts) with the shared
 * EVAL_SECRET — same headless-caller pattern as /api/eval/run. Only
 * citation-verified, non-fallback answers are cached (repair regeneration
 * is allowed here: this path is offline, so a second generation costs no
 * user-visible latency).
 */
export async function POST(req: Request) {
  const evalSecret = process.env.EVAL_SECRET;
  if (!evalSecret) {
    return Response.json(
      { error: "EVAL_SECRET is not configured" },
      { status: 500 }
    );
  }
  const provided = req.headers.get("x-eval-secret");
  if (!provided || provided !== evalSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const courseId = parsed.data.courseId as Id<"courses">;

  const convexUrl = getServerEnv().NEXT_PUBLIC_CONVEX_URL;
  const client = new ConvexHttpClient(convexUrl);

  const course = await client.query(api.courses.getById, { courseId });
  if (!course || !course.isActive) {
    return Response.json(
      { error: "Course not found or inactive" },
      { status: 404 }
    );
  }
  const settings = course.settings;
  const answerModel = settings.answerModel ?? MODELS.answer;
  const utilityModel = settings.utilityModel ?? MODELS.utility;
  const maxOut = settings.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
  const fallbackBehavior = settings.fallbackBehavior ?? "eggbert";
  const followUpEnabled = settings.followUpEnabled ?? true;

  let clusterQuestions: string[] = [];
  try {
    clusterQuestions = await client.query(api.prewarm.topClusterQuestions, {
      evalSecret,
      courseId,
      limit: 6,
    });
  } catch {
    // Non-fatal: warm the static suggestions regardless.
  }

  // Dedupe by normalized form; suggestion cards first so they always fit
  // within the per-run cap.
  const seen = new Set<string>();
  const questions = [
    ...SUGGESTED_QUESTIONS,
    ...clusterQuestions,
    ...(parsed.data.questions ?? []),
  ]
    .filter((q) => {
      const key = normalizeQuery(q);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_QUESTIONS_PER_RUN);

  let warmed = 0;
  let fresh = 0;
  let skipped = 0;
  const failures: string[] = [];

  // Sequential on purpose: bounds token spend and API pressure; this path
  // is a background cron, not a user wait.
  for (const question of questions) {
    try {
      const queryEmbedding = await embedQueryHttp(question);

      const cached = await client.action(api.cache.checkCache, {
        queryEmbedding,
        courseId,
        minRemainingTtlMs: CACHE_REFRESH_WINDOW_MS,
        // Old-prompt entries read as misses so the pre-warm regenerates
        // them under the current style rules.
        promptVersion: PROMPT_VERSION,
      });
      if (cached) {
        fresh++;
        continue;
      }

      const { chunks, confidenceLevel } = await retrieveChunks(
        question,
        courseId,
        convexUrl,
        queryEmbedding,
        {
          topK: settings.topK,
          similarityThreshold: settings.similarityThreshold,
          utilityModel,
        }
      );

      const system = buildSystemPrompt(
        chunks,
        confidenceLevel,
        settings.systemPrompt,
        { fallbackBehavior, followUpEnabled }
      );

      const gen = await withModelFallback("answer", answerModel, (modelId) =>
        generateText({
          model: anthropic(modelId),
          system,
          messages: [{ role: "user", content: question }],
          ...samplingParams(modelId),
          ...reasoningParams(modelId),
          maxOutputTokens: maxOut,
          experimental_telemetry: {
            isEnabled: true,
            functionId: "rag-prewarm",
            metadata: { courseId },
          },
        })
      );

      let fullText = gen.text;
      let cleanedText = sanitizeAnswerText(stripFollowUpSuggestions(fullText));

      // Never pin a "couldn't find it" answer for the TTL — leave the
      // question cold and let a real ask (or the next run, after documents
      // land) try again.
      if (cleanedText.includes(FALLBACK_PHRASE)) {
        skipped++;
        continue;
      }

      let citations = extractCitations(cleanedText);
      let verification = await verifyCitationsBatch(
        citations,
        chunks,
        utilityModel
      );
      if (citations.length > 0 && !verification.citationVerified) {
        const repaired = await repairAnswer(
          system,
          question,
          cleanedText,
          verification.unsupportedClaims,
          answerModel,
          maxOut
        );
        fullText = repaired.text;
        cleanedText = sanitizeAnswerText(stripFollowUpSuggestions(fullText));
        citations = extractCitations(cleanedText);
        verification = await verifyCitationsBatch(
          citations,
          chunks,
          utilityModel
        );
      }
      if (
        !verification.citationVerified ||
        cleanedText.includes(FALLBACK_PHRASE)
      ) {
        skipped++;
        continue;
      }

      const displaySources = selectDisplaySources(
        chunks,
        cleanedText,
        verification.perChunkVerified
      );

      await client.mutation(api.cache.storeCache, {
        courseId,
        queryEmbedding,
        queryText: question,
        // Sanitized with the follow-up marker preserved, matching what the
        // live pipeline stores.
        responseText: sanitizeAnswerText(fullText),
        sources: displaySources.map((s) => ({
          documentTitle: s.documentTitle,
          snippet: s.snippet,
        })),
        promptVersion: PROMPT_VERSION,
      });
      warmed++;
    } catch (err) {
      Sentry.captureException(err);
      failures.push(
        `${question}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  return Response.json({
    courseId,
    considered: questions.length,
    warmed,
    fresh,
    skipped,
    failures,
  });
}
