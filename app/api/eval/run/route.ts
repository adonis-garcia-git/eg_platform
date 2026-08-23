import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { ConvexHttpClient } from "convex/browser";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { retrieveChunks } from "@/lib/rag/retriever";
import { buildSystemPrompt } from "@/lib/rag/prompt";
import { withModelFallback } from "@/lib/rag/model-fallback";
import { samplingParams, reasoningParams } from "@/lib/model-caps";
import {
  MODELS,
  FALLBACK_PHRASE,
  PROMPT_VERSION,
  DEFAULT_MAX_OUTPUT_TOKENS,
} from "@/lib/constants";
import { getServerEnv } from "@/lib/env";
import {
  computeRetrievalMetrics,
  judgeFaithfulness,
  decidePass,
} from "@/lib/eval/scoring";
import * as Sentry from "@sentry/nextjs";

export const runtime = "nodejs";
export const maxDuration = 300;

const bodySchema = z.object({
  courseId: z.string(),
  label: z.string().optional(),
});

async function isClerkAdmin(userId: string): Promise<boolean> {
  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    const role = (user.publicMetadata as { role?: string } | undefined)?.role;
    return role === "admin" || role === "superadmin";
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  const evalSecret = process.env.EVAL_SECRET;
  if (!evalSecret) {
    return Response.json(
      { error: "EVAL_SECRET is not configured" },
      { status: 500 }
    );
  }

  // ── Authorize: shared secret (cron) OR Clerk admin (manual) ──
  let triggeredBy = "cron";
  const provided = req.headers.get("x-eval-secret");
  if (!provided || provided !== evalSecret) {
    const { userId } = await auth();
    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!(await isClerkAdmin(userId))) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    triggeredBy = userId;
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const courseId = parsed.data.courseId as Id<"courses">;
  const label = parsed.data.label?.trim() || "manual";

  const convexUrl = getServerEnv().NEXT_PUBLIC_CONVEX_URL;
  const client = new ConvexHttpClient(convexUrl);

  const course = await client.query(api.courses.getById, { courseId });
  if (!course) {
    return Response.json({ error: "Course not found" }, { status: 404 });
  }

  const settings = course.settings;
  const answerModel = settings.answerModel ?? MODELS.answer;
  const utilityModel = settings.utilityModel ?? MODELS.utility;
  const topK = settings.topK;
  const similarityThreshold = settings.similarityThreshold;
  const fallbackBehavior = settings.fallbackBehavior ?? "eggbert";

  const goldens = await client.query(api.evalData.goldensForRun, {
    evalSecret,
    courseId,
  });

  const runId = await client.mutation(api.evalData.createRun, {
    evalSecret,
    courseId,
    label,
    promptVersion: PROMPT_VERSION,
    answerModel,
    utilityModel,
    topK,
    similarityThreshold,
    embeddingModel: settings.embeddingModel,
    questionCount: goldens.length,
    triggeredBy,
  });

  try {
    for (const golden of goldens) {
      const start = Date.now();
      try {
        // 1) Retrieve via the exact production path.
        const { chunks, confidenceScore, confidenceLevel } =
          await retrieveChunks(golden.question, courseId, convexUrl, undefined, {
            topK,
            similarityThreshold,
            utilityModel,
          });

        const actualDocumentTitles = chunks.map((c) => c.documentTitle);
        const actualChunkIds = chunks.map((c) => c._id);

        // 2) Retrieval metrics vs ground truth.
        const { recallAtK, mrr } = computeRetrievalMetrics(
          golden.expectedDocumentTitles,
          actualDocumentTitles
        );

        // 3) Generate an answer with the same system-prompt builder.
        const system = buildSystemPrompt(
          chunks,
          confidenceLevel,
          settings.systemPrompt,
          { fallbackBehavior, followUpEnabled: false }
        );
        const gen = await withModelFallback("answer", answerModel, (modelId) =>
          generateText({
            model: anthropic(modelId),
            system,
            messages: [{ role: "user", content: golden.question }],
            ...samplingParams(modelId),
            ...reasoningParams(modelId),
            maxOutputTokens: settings.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
          })
        );
        const answer = gen.text.trim();
        const wasAnswered = !answer.includes(FALLBACK_PHRASE);

        // 4) Faithfulness judge (skip when correctly declining to answer).
        let faithfulnessScore = 1;
        if (golden.shouldBeAnswered || wasAnswered) {
          const numbered = chunks
            .map((c, i) => `[${i + 1}] ${c.content.slice(0, 500)}`)
            .join("\n\n");
          faithfulnessScore = await judgeFaithfulness(
            golden.question,
            numbered,
            answer,
            utilityModel
          );
        }

        // 5) Pass/fail.
        const { passed, failReason } = decidePass({
          shouldBeAnswered: golden.shouldBeAnswered,
          wasAnswered,
          recallAtK,
          confidenceScore,
          minConfidence: golden.minConfidence,
          faithfulnessScore,
        });

        await client.mutation(api.evalData.writeResult, {
          evalSecret,
          runId,
          goldenQuestionId: golden._id,
          courseId,
          question: golden.question,
          actualChunkIds,
          actualDocumentTitles,
          actualConfidence: confidenceScore,
          wasAnswered,
          recallAtK,
          mrr,
          faithfulnessScore,
          passed,
          failReason,
          answerPreview: answer.slice(0, 300),
          latencyMs: Date.now() - start,
        });
      } catch (err) {
        await client.mutation(api.evalData.writeResult, {
          evalSecret,
          runId,
          goldenQuestionId: golden._id,
          courseId,
          question: golden.question,
          actualChunkIds: [],
          actualDocumentTitles: [],
          actualConfidence: 0,
          wasAnswered: false,
          recallAtK: -1,
          mrr: -1,
          faithfulnessScore: 0,
          passed: false,
          failReason: `error: ${err instanceof Error ? err.message : String(err)}`,
          latencyMs: Date.now() - start,
        });
      }
    }

    await client.mutation(api.evalData.finalizeRun, {
      evalSecret,
      runId,
      status: "complete",
    });
  } catch (err) {
    Sentry.captureException(err);
    await client.mutation(api.evalData.finalizeRun, {
      evalSecret,
      runId,
      status: "error",
      errorMessage: err instanceof Error ? err.message : String(err),
    });
    return Response.json(
      { error: "Eval run failed", runId },
      { status: 500 }
    );
  }

  return Response.json({ runId, questionCount: goldens.length });
}
