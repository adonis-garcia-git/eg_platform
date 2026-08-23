import {
  generateText,
  streamText,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type UIMessage,
  type UIMessageStreamWriter,
} from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { ConvexHttpClient } from "convex/browser";
import { after } from "next/server";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import { retrieveChunks } from "@/lib/rag/retriever";
import { embedQueryHttp } from "@/lib/rag/embeddings";
import {
  buildSystemPrompt,
  buildReviewPrompt,
  PROMPT_VERSION,
  QUERY_REFORMULATION_PROMPT,
} from "@/lib/rag/prompt";
import {
  extractCitations,
  verifyCitations,
  verifyCitationsBatch,
  repairAnswer,
} from "@/lib/rag/verifier";
import {
  buildIndexedSources,
  selectDisplaySources,
  type DisplaySource,
} from "@/lib/rag/sources";
import {
  stripFollowUpSuggestions,
  parseFollowUpSuggestions,
  createFollowUpFilter,
} from "@/lib/rag/followups";
import { cleanSnippet } from "@/lib/display-hygiene";
import {
  sanitizeAnswerText,
  sanitizeInline,
  createStreamingSanitizer,
} from "@/lib/rag/sanitize";
import {
  MODELS,
  FALLBACK_PHRASE,
  DEFAULT_MAX_OUTPUT_TOKENS,
  DEFAULT_REVIEW_MAX_OUTPUT_TOKENS,
  DEFAULT_MONTHLY_BUDGET_USD,
} from "@/lib/constants";
import { samplingParams, reasoningParams } from "@/lib/model-caps";
import { looksProfane } from "@/lib/profanity";
import { getServerEnv } from "@/lib/env";
import { deriveInstantTitle } from "@/lib/utils";
import {
  withModelFallback,
  resolveFallbackChain,
  isModelNotFound,
} from "@/lib/rag/model-fallback";
import type { Id } from "@/convex/_generated/dataModel";
import * as Sentry from "@sentry/nextjs";

export const runtime = "nodejs";
export const maxDuration = 300;

// AI SDK v6 UIMessage format
const uiMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(
    z.object({
      type: z.string(),
      text: z.string().optional(),
    }).passthrough()
  ),
});

const requestSchema = z.object({
  messages: z.array(uiMessageSchema),
  courseId: z.string(),
  sessionId: z.string(),
  conversationId: z.string(),
  // Phase 5: work-review mode (present when a submission is attached).
  workId: z.string().optional(),
  rubricDocumentId: z.string().optional(),
  workType: z.enum(["draft", "lab_report", "code"]).optional(),
  // AI SDK v6 sends these extra fields
  id: z.string().optional(),
  trigger: z.string().optional(),
  messageId: z.string().optional(),
});

function getTextFromUIMessage(message: z.infer<typeof uiMessageSchema>): string {
  for (const part of message.parts) {
    if (part.type === "text" && part.text) return part.text;
  }
  return "";
}

async function reformulateQuery(
  messages: z.infer<typeof uiMessageSchema>[],
  utilityModel?: string
): Promise<string | null> {
  if (messages.length <= 1) return null;

  const lastSix = messages.slice(-6);
  const chatHistory = lastSix
    .slice(0, -1)
    .map((m) => `${m.role === "user" ? "Student" : "Assistant"}: ${getTextFromUIMessage(m)}`)
    .join("\n");
  const lastMessage = getTextFromUIMessage(lastSix[lastSix.length - 1]);

  try {
    const result = await withModelFallback("utility", utilityModel, (modelId) =>
      generateText({
        model: anthropic(modelId),
        prompt: QUERY_REFORMULATION_PROMPT.replace(
          "{chat_history}",
          chatHistory
        ).replace("{last_message}", lastMessage),
        ...samplingParams(modelId),
        ...reasoningParams(modelId),
        maxOutputTokens: 200,
      })
    );
    return result.text.trim();
  } catch {
    return null;
  }
}

type DocLinks = Record<
  string,
  {
    driveWebViewLink?: string;
    driveFileId?: string;
    mimeType?: string;
    storageUrl?: string;
  }
>;

function writeSourcesPart(
  writer: UIMessageStreamWriter,
  sources: DisplaySource[],
  docLinks: DocLinks
) {
  writer.write({
    type: "data-sources",
    id: "sources",
    data: {
      sources: sources.map((s) => ({
        documentId: s.documentId,
        documentTitle: s.documentTitle,
        page: s.pageNumber,
        snippet: s.snippet,
        index: s.index,
        verified: s.verified,
        mediaType: s.mediaType,
        driveWebViewLink: docLinks[s.documentId as string]?.driveWebViewLink,
        driveFileId: docLinks[s.documentId as string]?.driveFileId,
        mimeType: docLinks[s.documentId as string]?.mimeType,
        storageUrl: docLinks[s.documentId as string]?.storageUrl,
      })),
    },
  });
}

function writeStatus(
  writer: UIMessageStreamWriter,
  stage: "searching" | "generating" | "verifying" | "done",
  detail?: { passages: number; documents: number }
) {
  writer.write({
    type: "data-status",
    id: "status",
    data: { stage, ...(detail ?? {}) },
  });
}

export async function POST(req: Request) {
  try {
  // ── Env validation (surfaced as JSON instead of opaque 500) ─
  getServerEnv();

  // ── Origin check ───────────────────────────────────────────
  const expectedOrigin = process.env.APP_ORIGIN;
  if (expectedOrigin) {
    const origin = req.headers.get("origin");
    const referer = req.headers.get("referer");
    const matchesOrigin = origin === expectedOrigin;
    const matchesReferer = referer?.startsWith(expectedOrigin) ?? false;
    if (!matchesOrigin && !matchesReferer) {
      return new Response(JSON.stringify({ error: "Forbidden origin" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  const body = await req.json();
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Invalid request body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { messages, courseId, sessionId, conversationId, workId, rubricDocumentId, workType } =
    parsed.data;
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;
  const client = new ConvexHttpClient(convexUrl);
  const convId = conversationId as Id<"conversations">;
  const reviewMode = !!(workId && rubricDocumentId && workType);

  const lastUserMessage = messages[messages.length - 1];
  const lastUserText = getTextFromUIMessage(lastUserMessage);

  // ── Pre-flight: settings + rate limit + user-message persist in ONE
  // Convex round trip (was three sequential calls), with the query
  // embedding running in parallel (independent inputs; wasted only when
  // the rate limit rejects).
  const prepPromise = client.mutation(api.chat.prepare, {
    conversationId: convId,
    courseId: courseId as Id<"courses">,
    sessionId,
    content: lastUserText,
    profane: looksProfane(lastUserText),
  });
  const embedPromise = reviewMode
    ? Promise.resolve({ embedding: null as number[] | null, error: null as unknown })
    : embedQueryHttp(lastUserText).then(
        (embedding) => ({ embedding: embedding as number[] | null, error: null as unknown }),
        (error) => ({ embedding: null as number[] | null, error: error as unknown })
      );

  const prep = await prepPromise;
  const settings = prep.settings;

  const monthlyBudgetUsd =
    settings?.monthlyBudgetUsd ?? DEFAULT_MONTHLY_BUDGET_USD;
  const fallbackBehavior = settings?.fallbackBehavior ?? "eggbert";
  const followUpEnabled = settings?.followUpEnabled ?? true;
  const verifyEnabled = settings?.verifyCitations !== false;
  const streamingEnabled = settings?.streaming !== false;
  const maxOut = settings?.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;

  // Course-configured model overrides (fall back to lib/constants defaults).
  const answerModel = settings?.answerModel ?? MODELS.answer;
  const utilityModel = settings?.utilityModel ?? MODELS.utility;

  if (!prep.allowed) {
    const message =
      prep.reason === "burst"
        ? `Slow down — you can ask up to ${prep.maxPerMinute} questions per minute.`
        : `You've reached the daily question limit (${prep.maxPerDay} questions per day). Please try again tomorrow!`;
    return new Response(JSON.stringify({ error: message }), {
      status: 429,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Hard course-wide cap (monthly spend kill-switch).
  if (settings?.hardCourseCap) {
    try {
      const spend = await client.query(api.analytics.getMonthlySpend, {
        courseId: courseId as Id<"courses">,
      });
      if (spend.usd >= monthlyBudgetUsd) {
        return new Response(
          JSON.stringify({
            error:
              "Eggbert is paused for the rest of the month — the course's API budget has been reached. Contact your instructor.",
          }),
          {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }
        );
      }
    } catch {
      // If the spend query fails (e.g. transient), don't block students.
    }
  }

  // ── Phase 5: work-review mode ──────────────────────────────
  // A submission is attached. Skip the semantic cache (never cache a
  // per-submission critique), ground the critique in the chosen rubric plus
  // supporting corpus, then reuse the same verify → emit → persist pattern.
  if (reviewMode) {
    const reviewSecret = process.env.INGEST_SECRET ?? "";
    const startTime = Date.now();
    try {
      await client.mutation(api.studentWork.setReviewStatus, {
        workId: workId as Id<"studentWork">,
        secret: reviewSecret,
        status: "reviewing",
      });

      const work = await client.query(api.studentWork.getForReview, {
        workId: workId as Id<"studentWork">,
        secret: reviewSecret,
      });
      if (!work || !work.extractedText.trim()) {
        throw new Error("Submission has no readable content to review.");
      }

      const rubricChunksRaw = await client.query(
        api.studentWork.getRubricChunks,
        {
          rubricDocumentId: rubricDocumentId as Id<"documents">,
          secret: reviewSecret,
        }
      );
      const rubricTitle = rubricChunksRaw[0]?.documentTitle ?? "Rubric";
      const workTypeLabel = (workType as string).replace("_", " ");

      // Supporting corpus retrieval (rubric is read in full, not by similarity).
      const corpus = await retrieveChunks(
        `${workTypeLabel} grading requirements and criteria: ${rubricTitle}`,
        courseId as Id<"courses">,
        convexUrl,
        undefined,
        {
          topK: settings?.topK,
          similarityThreshold: settings?.similarityThreshold,
          utilityModel,
        }
      );

      type ReviewChunk = {
        _id: Id<"chunks">;
        _score: number;
        documentId: Id<"documents">;
        documentTitle: string;
        content: string;
        metadata: { pageNumber?: number; sectionHeading?: string; chunkIndex: number };
      };
      const rubricChunks: ReviewChunk[] = rubricChunksRaw
        .slice(0, 12)
        .map((c) => ({
          _id: c._id as Id<"chunks">,
          _score: 1,
          documentId: c.documentId as Id<"documents">,
          documentTitle: c.documentTitle,
          content: c.content,
          metadata: c.metadata,
        }));
      // Rubric first (so its criteria get the low [n] numbers), then corpus,
      // excluding any corpus chunk already present from the rubric document.
      const rubricIds = new Set(rubricChunks.map((c) => c._id as string));
      const corpusChunks: ReviewChunk[] = corpus.chunks
        .filter((c) => !rubricIds.has(c._id as string))
        .slice(0, 6)
        .map((c) => ({
          _id: c._id,
          _score: c._score,
          documentId: c.documentId,
          documentTitle: c.documentTitle,
          content: c.content,
          metadata: c.metadata,
        }));
      const reviewChunks: ReviewChunk[] = [...rubricChunks, ...corpusChunks];

      const system = buildReviewPrompt(
        reviewChunks,
        workType as string,
        work.extractedText
      );

      // A rubric critique is long-form (per-criterion feedback); never clamp it
      // to the short-answer Q&A cap, which truncates it mid-review. Floor at the
      // review budget; honor a course override only when it is larger.
      const reviewMaxOut = Math.max(
        settings?.maxOutputTokens ?? 0,
        DEFAULT_REVIEW_MAX_OUTPUT_TOKENS
      );

      const gen = await withModelFallback("answer", answerModel, (modelId) =>
        generateText({
          model: anthropic(modelId),
          system,
          prompt:
            lastUserText.trim() ||
            `Please review my ${workTypeLabel} against the rubric.`,
          ...samplingParams(modelId),
          ...reasoningParams(modelId),
          maxOutputTokens: reviewMaxOut,
          experimental_telemetry: {
            isEnabled: true,
            functionId: "rag-work-review",
            metadata: { courseId, sessionId, conversationId },
          },
        })
      );

      let fullText = gen.text;
      let inputTokens = gen.usage.inputTokens ?? 0;
      let outputTokens = gen.usage.outputTokens ?? 0;
      let cleanedText = sanitizeAnswerText(stripFollowUpSuggestions(fullText));

      let citationVerified = true;
      let unsupportedCount = 0;
      let perChunkVerified: Record<number, boolean> = {};
      if (verifyEnabled) {
        const citations = extractCitations(cleanedText);
        if (citations.length > 0) {
          let verification = await verifyCitations(
            citations,
            reviewChunks,
            utilityModel
          );
          if (!verification.citationVerified) {
            const repaired = await repairAnswer(
              system,
              lastUserText || `Review my ${workTypeLabel}.`,
              cleanedText,
              verification.unsupportedClaims,
              answerModel,
              reviewMaxOut
            );
            fullText = repaired.text;
            inputTokens += repaired.inputTokens;
            outputTokens += repaired.outputTokens;
            cleanedText = sanitizeAnswerText(
              stripFollowUpSuggestions(fullText)
            );
            verification = await verifyCitations(
              extractCitations(cleanedText),
              reviewChunks,
              utilityModel
            );
          }
          citationVerified = verification.citationVerified;
          unsupportedCount = verification.unsupportedCount;
          perChunkVerified = verification.perChunkVerified;
        }
      }

      // Cited-only display sources, numbered to match inline [n] markers.
      const indexedSources = reviewChunks.map((c, i) => ({
        chunkId: c._id,
        documentId: c.documentId,
        documentTitle: c.documentTitle,
        snippet: cleanSnippet(c.content, 200),
        pageNumber: c.metadata.pageNumber,
        score: c._score,
        index: i + 1,
        verified: perChunkVerified[i + 1],
      }));
      const citedIndexSet = new Set(
        extractCitations(cleanedText)
          .map((c) => c.chunkIndex)
          .filter((n) => n >= 1 && n <= reviewChunks.length)
      );
      const displaySources =
        citedIndexSet.size > 0
          ? indexedSources.filter((s) => citedIndexSet.has(s.index))
          : indexedSources.slice(0, 1);

      // Persist the critique as an assistant message.
      const reviewMessageId = await client.mutation(api.messages.send, {
        conversationId: convId,
        role: "assistant",
        content: cleanedText,
        sources: displaySources.map((s) => ({
          chunkId: s.chunkId,
          documentId: s.documentId,
          documentTitle: s.documentTitle,
          snippet: s.snippet,
          pageNumber: s.pageNumber,
          score: s.score,
          index: s.index,
          verified: s.verified,
        })),
        metadata: {
          model: answerModel,
          promptVersion: PROMPT_VERSION,
          inputTokens,
          outputTokens,
          latencyMs: Date.now() - startTime,
          wasAnswered: true,
          confidenceScore: corpus.confidenceScore,
          citationVerified,
          unsupportedCitations: unsupportedCount,
          workReviewContext: {
            workId: workId as Id<"studentWork">,
            workType: workType as string,
            rubricDocumentId: rubricDocumentId as Id<"documents">,
          },
        },
      });

      await client.mutation(api.studentWork.setReviewStatus, {
        workId: workId as Id<"studentWork">,
        secret: reviewSecret,
        status: "reviewed",
        reviewMessageId,
      });

      // Enrich sources with drive links for the drawer.
      const uniqueDocIds = Array.from(
        new Set(displaySources.map((s) => s.documentId as string))
      ) as Id<"documents">[];
      let docLinks: DocLinks = {};
      if (uniqueDocIds.length > 0) {
        try {
          docLinks = await client.query(api.documents.getDriveLinksPublic, {
            documentIds: uniqueDocIds,
          });
        } catch {
          // Non-fatal.
        }
      }

      const followUps = parseFollowUpSuggestions(fullText).map(sanitizeInline);
      const partId = "review-0";
      const stream = createUIMessageStream({
        execute: async ({ writer }) => {
          writer.write({ type: "text-start", id: partId });
          writer.write({ type: "text-delta", id: partId, delta: cleanedText });
          writer.write({ type: "text-end", id: partId });

          if (displaySources.length > 0) {
            writer.write({
              type: "data-sources",
              data: {
                sources: displaySources.map((s) => ({
                  documentId: s.documentId,
                  documentTitle: s.documentTitle,
                  page: s.pageNumber,
                  snippet: s.snippet,
                  index: s.index,
                  verified: s.verified,
                  driveWebViewLink:
                    docLinks[s.documentId as string]?.driveWebViewLink,
                  driveFileId: docLinks[s.documentId as string]?.driveFileId,
                  mimeType: docLinks[s.documentId as string]?.mimeType,
                  storageUrl: docLinks[s.documentId as string]?.storageUrl,
                })),
              },
            });
          }

          if (verifyEnabled) {
            writer.write({
              type: "data-verified",
              data: { verified: citationVerified, unsupported: unsupportedCount },
            });
          }

          if (followUps.length > 0) {
            writer.write({
              type: "data-followups",
              data: { suggestions: followUps },
            });
          }

          writer.write({ type: "finish", finishReason: "stop" });
        },
      });

      return createUIMessageStreamResponse({
        stream,
        headers: { "X-Conversation-Id": convId },
      });
    } catch (err) {
      await client
        .mutation(api.studentWork.setReviewStatus, {
          workId: workId as Id<"studentWork">,
          secret: reviewSecret,
          status: "error",
          errorMessage:
            err instanceof Error ? err.message : "Review failed",
        })
        .catch(() => {});
      return new Response(
        JSON.stringify({
          error:
            "Sorry, I couldn't review that submission. Please try again or check the file.",
        }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  // ── Main Q&A path: the stream opens NOW, before any retrieval work, so
  // the client sees real stage status within milliseconds, sources as soon
  // as retrieval lands (~2-3s), and tokens as the model generates them.
  // Citation verification runs post-stream and resolves the banner
  // asynchronously — streamed text is never rewritten.
  const embedResult = await embedPromise;
  if (embedResult.embedding === null) {
    throw embedResult.error ?? new Error("Query embedding failed");
  }
  const queryEmbedding = embedResult.embedding;

  const stream = createUIMessageStream({
    onError: (error) => {
      Sentry.captureException(error);
      console.error("[/api/chat] stream error:", error);
      // This string is rendered to the student — never leak internals.
      return "Eggbert hit a snag while answering. Please try asking again.";
    },
    execute: async ({ writer }) => {
      writeStatus(writer, "searching");
      const startTime = Date.now();

      // Cache check and retrieval both need only the embedding — run them
      // concurrently and discard the retrieval on the (cheap, rare) hit.
      // Guarded so an early cache-hit return can never surface an unhandled
      // retrieval rejection.
      const cachePromise = client.action(api.cache.checkCache, {
        queryEmbedding,
        courseId: courseId as Id<"courses">,
        // Entries generated under an older prompt (or unstamped) are misses:
        // never serve an old-style answer after a style/prompt bump.
        promptVersion: PROMPT_VERSION,
      });
      const retrievalPromise = (async () => {
        let searchQuery = lastUserText;
        if (messages.length > 1) {
          const standaloneQuestion = await reformulateQuery(
            messages,
            utilityModel
          );
          if (standaloneQuestion) searchQuery = standaloneQuestion;
        }
        const precomputed =
          searchQuery === lastUserText ? queryEmbedding : undefined;
        return retrieveChunks(
          searchQuery,
          courseId as Id<"courses">,
          convexUrl,
          precomputed,
          {
            topK: settings?.topK,
            similarityThreshold: settings?.similarityThreshold,
            utilityModel,
          }
        );
      })().then(
        (result) => ({ result, error: null as unknown }),
        (error) => ({ result: null, error })
      );

      // ── Semantic cache hit: emit the stored verified answer (~1s) ──
      // An entry that sanitizes to nothing (defensive; storeCache refuses
      // empties) is treated as a miss so generation runs instead of
      // replaying a blank bubble.
      const cached = await cachePromise;
      const cachedClean = cached
        ? sanitizeAnswerText(stripFollowUpSuggestions(cached.responseText))
        : "";
      if (cached && cachedClean.trim()) {
        const cachedFollowUps = parseFollowUpSuggestions(
          cached.responseText
        ).map(sanitizeInline);

        // Look up the cited documents by title so we can enrich the cached
        // sources with documentId + storageUrl/drive links — needed for the
        // side panel to render previews and for the persisted message to be
        // navigable later.
        let titleLookup: Record<
          string,
          {
            documentId: string;
            storageUrl?: string;
            driveFileId?: string;
            driveWebViewLink?: string;
            mimeType?: string;
          }
        > = {};
        if (cached.sources?.length) {
          try {
            titleLookup = await client.query(api.documents.findByTitles, {
              courseId: courseId as Id<"courses">,
              titles: cached.sources.map((s) => s.documentTitle),
            });
          } catch {
            // Non-fatal: panel will still render with placeholders.
          }
        }

        const partId = "cached-0";
        writer.write({ type: "text-start", id: partId });
        writer.write({ type: "text-delta", id: partId, delta: cachedClean });
        writer.write({ type: "text-end", id: partId });

        if (cached.sources?.length) {
          const seenTitles = new Set<string>();
          const cachedDeduped = cached.sources.filter((s) => {
            if (seenTitles.has(s.documentTitle)) return false;
            seenTitles.add(s.documentTitle);
            return true;
          });
          writer.write({
            type: "data-sources",
            id: "sources",
            data: {
              sources: cachedDeduped.map((s) => {
                const links = titleLookup[s.documentTitle];
                return {
                  documentTitle: s.documentTitle,
                  snippet: s.snippet,
                  documentId: links?.documentId,
                  storageUrl: links?.storageUrl,
                  driveFileId: links?.driveFileId,
                  driveWebViewLink: links?.driveWebViewLink,
                  mimeType: links?.mimeType,
                };
              }),
            },
          });
        }

        if (cachedFollowUps.length) {
          writer.write({
            type: "data-followups",
            data: { suggestions: cachedFollowUps },
          });
        }
        writeStatus(writer, "done");

        // Save cached response as assistant message (clean text — follow-ups
        // travel as a structured part on the stream, not embedded in content).
        // Persisted before `finish` so the client's post-stream resync finds it.
        await client.mutation(api.messages.send, {
          conversationId: convId,
          role: "assistant",
          content: cachedClean,
          sources:
            cached.sources && cached.sources.length > 0
              ? cached.sources.map((s) => {
                  const links = titleLookup[s.documentTitle];
                  return {
                    documentTitle: s.documentTitle,
                    snippet: s.snippet,
                    ...(links?.documentId
                      ? { documentId: links.documentId as Id<"documents"> }
                      : {}),
                  };
                })
              : undefined,
          metadata: {
            model: answerModel,
            promptVersion: PROMPT_VERSION,
            inputTokens: 0,
            outputTokens: 0,
            latencyMs: 0,
            wasAnswered: !cachedClean.includes(FALLBACK_PHRASE),
            confidenceScore: 1,
            cachedResponse: true,
            followUps: cachedFollowUps.length ? cachedFollowUps : undefined,
          },
        });

        writer.write({ type: "finish", finishReason: "stop" });
        return;
      }

      // ── Cache miss: retrieval → sources → generation → verification ──
      const retrieval = await retrievalPromise;
      if (retrieval.result === null) throw retrieval.error;
      const {
        chunks,
        confidenceScore,
        confidenceLevel,
        queryEmbedding: usedEmbedding,
      } = retrieval.result;

      // Drive links for everything retrieved — fetched once, reused for the
      // final cited-only sources update (subset of the retrieved docs).
      let docLinks: DocLinks = {};
      const retrievedDocIds = Array.from(
        new Set(chunks.map((c) => c.documentId as string))
      ) as Id<"documents">[];
      if (retrievedDocIds.length > 0) {
        try {
          docLinks = await client.query(api.documents.getDriveLinksPublic, {
            documentIds: retrievedDocIds,
          });
        } catch {
          // Non-fatal: drawer will still render without source links.
        }
      }

      // Sources appear BEFORE the answer: every retrieved passage, numbered
      // to match the [n] markers the model is about to cite. Replaced with
      // the cited-only list (same part id) once the answer is done.
      if (chunks.length > 0) {
        writeSourcesPart(writer, buildIndexedSources(chunks), docLinks);
      }
      writeStatus(writer, "generating", {
        passages: chunks.length,
        documents: retrievedDocIds.length,
      });

      // Build system prompt (course-staff instructions, if any, are prepended)
      const system = buildSystemPrompt(
        chunks,
        confidenceLevel,
        settings?.systemPrompt,
        { fallbackBehavior, followUpEnabled }
      );
      const modelMessages = await convertToModelMessages(
        messages as unknown as UIMessage[]
      );
      const telemetry = {
        isEnabled: true,
        functionId: "rag-chat",
        metadata: {
          courseId,
          sessionId,
          conversationId,
          chunksRetrieved: chunks.length,
          confidenceLevel,
          confidenceScore,
        },
      };

      const partId = "ans-0";
      let fullText = "";
      let inputTokens = 0;
      let outputTokens = 0;
      let ttftMs: number | undefined;

      if (streamingEnabled) {
        // ── True token streaming with the model-fallback chain unrolled:
        // a stale model id fails before any token arrives, so advancing to
        // the next id is safe; once text has streamed, errors propagate.
        writer.write({ type: "text-start", id: partId });
        // Two-stage filter: the follow-up filter keeps the trailing
        // FOLLOW_UP_SUGGESTIONS line out of the stream, and the sanitizer
        // enforces the style contract (emoji/dash/HR/nesting) on what flows
        // through. Its streamed output is byte-identical to
        // sanitizeAnswerText() over the full text, so what the student sees
        // is exactly what gets persisted — nothing is rewritten after the
        // fact.
        const sanitizer = createStreamingSanitizer((delta) => {
          if (ttftMs === undefined) ttftMs = Date.now() - startTime;
          writer.write({ type: "text-delta", id: partId, delta });
        });
        const filter = createFollowUpFilter((delta) => sanitizer.push(delta));

        const chain = resolveFallbackChain("answer", answerModel);
        let lastError: unknown;
        let streamed = false;
        for (const modelId of chain) {
          let emittedFromThisModel = false;
          try {
            const result = streamText({
              model: anthropic(modelId),
              system,
              messages: modelMessages,
              ...samplingParams(modelId),
              ...reasoningParams(modelId),
              maxOutputTokens: maxOut,
              experimental_telemetry: telemetry,
            });
            for await (const part of result.fullStream) {
              if (part.type === "text-delta") {
                emittedFromThisModel = true;
                filter.push(part.text);
              } else if (part.type === "finish") {
                inputTokens = part.totalUsage.inputTokens ?? 0;
                outputTokens = part.totalUsage.outputTokens ?? 0;
              } else if (part.type === "error") {
                throw part.error;
              }
            }
            streamed = true;
            break;
          } catch (err) {
            lastError = err;
            if (emittedFromThisModel || !isModelNotFound(err)) throw err;
            console.warn(
              `[model-fallback] answer model "${modelId}" not found, trying next…`
            );
          }
        }
        if (!streamed) {
          throw lastError ?? new Error("No working model in chain for role \"answer\"");
        }

        fullText = filter.finish();
        sanitizer.finish();
        writer.write({ type: "text-end", id: partId });
      } else {
        // ── Course opted out of streaming: preserve the buffered
        // verify-before-show behavior (including the one-shot repair
        // regeneration — nothing has been shown yet, so rewriting is safe).
        const gen = await withModelFallback("answer", answerModel, (modelId) =>
          generateText({
            model: anthropic(modelId),
            system,
            messages: modelMessages,
            ...samplingParams(modelId),
            ...reasoningParams(modelId),
            maxOutputTokens: maxOut,
            experimental_telemetry: telemetry,
          })
        );
        fullText = gen.text;
        inputTokens = gen.usage.inputTokens ?? 0;
        outputTokens = gen.usage.outputTokens ?? 0;
      }

      let cleanedText = sanitizeAnswerText(stripFollowUpSuggestions(fullText));

      // An empty answer must never be persisted as a normal (vacuously
      // "verified") message — surface the retry banner instead. Nothing has
      // streamed when this fires, so the client shows the error cleanly.
      if (!cleanedText.trim()) {
        throw new Error(
          `Answer model produced no text (outputTokens: ${outputTokens})`
        );
      }

      // ── Citation verification: one batched utility-model call (falls
      // back internally to per-claim). Streaming path never rewrites what
      // the student already saw — unsupported citations get amber-flagged
      // and the answer simply isn't cached. The buffered path may still
      // repair before showing anything.
      let citationVerified = true;
      let unsupportedCount = 0;
      let perChunkVerified: Record<number, boolean> = {};
      if (verifyEnabled) {
        const citations = extractCitations(cleanedText);
        if (citations.length > 0) {
          writeStatus(writer, "verifying");
          if (streamingEnabled) {
            writer.write({
              type: "data-verified",
              id: "verified",
              data: { pending: true },
            });
          }
          let verification = await verifyCitationsBatch(
            citations,
            chunks,
            utilityModel
          );
          if (!streamingEnabled && !verification.citationVerified) {
            const repaired = await repairAnswer(
              system,
              lastUserText,
              cleanedText,
              verification.unsupportedClaims,
              answerModel,
              maxOut
            );
            fullText = repaired.text;
            inputTokens += repaired.inputTokens;
            outputTokens += repaired.outputTokens;
            cleanedText = sanitizeAnswerText(
              stripFollowUpSuggestions(fullText)
            );
            verification = await verifyCitationsBatch(
              extractCitations(cleanedText),
              chunks,
              utilityModel
            );
          }
          citationVerified = verification.citationVerified;
          unsupportedCount = verification.unsupportedCount;
          perChunkVerified = verification.perChunkVerified;
        }
      }

      if (!streamingEnabled) {
        writer.write({ type: "text-start", id: partId });
        writer.write({ type: "text-delta", id: partId, delta: cleanedText });
        writer.write({ type: "text-end", id: partId });
      }

      const wasAnswered = !cleanedText.includes(FALLBACK_PHRASE);
      const latencyMs = Date.now() - startTime;

      // Final sources: cited-only (or deduped fallback), carrying verified
      // flags — replaces the retrieval-time part via the shared id.
      const displaySources = selectDisplaySources(
        chunks,
        cleanedText,
        perChunkVerified
      );
      if (displaySources.length > 0 || chunks.length > 0) {
        writeSourcesPart(writer, displaySources, docLinks);
      }

      if (verifyEnabled) {
        writer.write({
          type: "data-verified",
          id: "verified",
          data: { verified: citationVerified, unsupported: unsupportedCount },
        });
      }

      const followUps = parseFollowUpSuggestions(fullText).map(sanitizeInline);
      if (followUps.length > 0) {
        writer.write({
          type: "data-followups",
          data: { suggestions: followUps },
        });
      }
      writeStatus(writer, "done");

      // ── Persist before `finish` so the client's post-stream resync can
      // swap in the real Convex message id.
      const assistantMessageId = await client.mutation(api.messages.send, {
        conversationId: convId,
        role: "assistant",
        content: cleanedText,
        sources:
          displaySources.length > 0
            ? displaySources.map((s) => ({
                chunkId: s.chunkId,
                documentId: s.documentId,
                documentTitle: s.documentTitle,
                snippet: s.snippet,
                pageNumber: s.pageNumber,
                score: s.score,
                index: s.index,
                verified: s.verified,
              }))
            : undefined,
        metadata: {
          model: answerModel,
          promptVersion: PROMPT_VERSION,
          inputTokens,
          outputTokens,
          latencyMs,
          ttftMs,
          wasAnswered,
          confidenceScore,
          followUps: followUps.length ? followUps : undefined,
          citationVerified,
          unsupportedCitations: unsupportedCount,
        },
      });

      writer.write({ type: "finish", finishReason: "stop" });

      // ── Post-response side effects, registered with the runtime so they
      // survive serverless response freeze (Vercel waitUntil semantics) —
      // fire-and-forget promises died silently there, which is why the
      // cache never filled in production.
      const trackProfiles = settings?.trackStudentProfiles !== false;
      after(async () => {
        // Only cache grounded answers — never serve an unverified response
        // later. (Repair regeneration is reserved for the cache-fill paths;
        // a streamed-but-unverified answer just stays uncached.)
        if (citationVerified) {
          await client
            .mutation(api.cache.storeCache, {
              courseId: courseId as Id<"courses">,
              queryEmbedding: usedEmbedding,
              queryText: lastUserText,
              // Sanitized with the follow-up marker preserved, so a later
              // hit replays the same clean answer plus its suggestions.
              responseText: sanitizeAnswerText(fullText),
              sources: displaySources.map((s) => ({
                documentTitle: s.documentTitle,
                snippet: s.snippet,
              })),
              promptVersion: PROMPT_VERSION,
            })
            .catch(() => {});
        }

        // Per-student weak-spot tracking (Phase 4): only attach identity
        // when the course has tracking enabled (default-on). The clustering
        // action records the student's topic encounter and tags the message
        // with its clusterId.
        await client
          .action(api.clustering.assignToCluster, {
            queryEmbedding: usedEmbedding,
            queryText: lastUserText,
            courseId: courseId as Id<"courses">,
            wasAnswered,
            confidenceScore,
            ...(trackProfiles
              ? { conversationId: convId, assistantMessageId }
              : {}),
          })
          .catch(() => {});

        if (messages.length === 1) {
          await withModelFallback("utility", utilityModel, (modelId) =>
            generateText({
              model: anthropic(modelId),
              prompt: `Generate a concise title (3-8 words) for a conversation that starts with this question: "${lastUserText}"\n\nTitle:`,
              ...samplingParams(modelId),
              ...reasoningParams(modelId),
              maxOutputTokens: 30,
            })
          )
            .then(async (titleResult) => {
              const title = sanitizeInline(
                titleResult.text
                  .trim()
                  .replace(/^#+\s*/, "")
                  .replace(/^["']|["']$/g, "")
                  .replace(/^#+\s*/, "")
              );
              if (!title) return;
              // Manual-rename-wins: the conversation was created with an
              // instant title derived from the first message. Only replace
              // THAT instant title with the generated one — if the current
              // title differs, the student renamed it, and a manual rename
              // is never overwritten.
              const current = await client.query(api.conversations.get, {
                id: convId,
              });
              const currentTitle = (current?.title ?? "").trim();
              const instant = deriveInstantTitle(lastUserText);
              if (currentTitle && currentTitle !== instant) return;
              await client.mutation(api.conversations.updateTitle, {
                id: convId,
                title,
              });
            })
            .catch(() => {});
        }
      });
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers: {
      "X-Conversation-Id": convId,
    },
  });

  } catch (error) {
    Sentry.captureException(error);
    console.error("[/api/chat] error:", error);
    // The body's error string is rendered verbatim in the student's error
    // banner — keep it friendly and free of internals.
    return new Response(
      JSON.stringify({
        error: "Eggbert hit a snag while answering. Please try asking again.",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}
