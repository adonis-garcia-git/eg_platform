import {
  generateText,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type UIMessage,
} from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { ConvexHttpClient } from "convex/browser";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import { retrieveChunks } from "@/lib/rag/retriever";
import {
  buildSystemPrompt,
  buildReviewPrompt,
  PROMPT_VERSION,
  QUERY_REFORMULATION_PROMPT,
} from "@/lib/rag/prompt";
import {
  extractCitations,
  verifyCitations,
  repairAnswer,
} from "@/lib/rag/verifier";
import {
  MODELS,
  FALLBACK_PHRASE,
  DEFAULT_MAX_QUERIES_PER_DAY,
  DEFAULT_MAX_QUERIES_PER_MINUTE,
  DEFAULT_MONTHLY_BUDGET_USD,
} from "@/lib/constants";
import { looksProfane } from "@/lib/profanity";
import { getServerEnv } from "@/lib/env";
import { withModelFallback } from "@/lib/rag/model-fallback";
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

const FOLLOW_UP_REGEX = /\nFOLLOW_UP_SUGGESTIONS:\s*(.+)$/;

function stripFollowUpSuggestions(text: string): string {
  return text.replace(FOLLOW_UP_REGEX, "").trimEnd();
}

function parseFollowUpSuggestions(text: string): string[] {
  const match = text.match(FOLLOW_UP_REGEX);
  if (!match) return [];
  return match[1]
    .split("|")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function getTextFromUIMessage(message: z.infer<typeof uiMessageSchema>): string {
  for (const part of message.parts) {
    if (part.type === "text" && part.text) return part.text;
  }
  return "";
}

async function embedQueryEdge(query: string): Promise<number[]> {
  const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELS.embedding,
      input:
        "Instruct: Given a student question about a university course, retrieve relevant passages\nQuery: " +
        query,
      dimensions: 1536,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Embedding API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  return data.data[0].embedding;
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
        temperature: 0,
        maxOutputTokens: 200,
      })
    );
    return result.text.trim();
  } catch {
    return null;
  }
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

  // ── Per-course rate limit (falls back to default) ──────────
  const course = await client.query(api.courses.getById, {
    courseId: courseId as Id<"courses">,
  });
  const settings = course?.settings;
  const maxPerDay = settings?.maxQueriesPerDay ?? DEFAULT_MAX_QUERIES_PER_DAY;
  const maxPerMinute =
    settings?.perStudentPerMinute ?? DEFAULT_MAX_QUERIES_PER_MINUTE;
  const profanityFilter = settings?.profanityFilter ?? true;
  const hardCourseCap = settings?.hardCourseCap ?? false;
  const monthlyBudgetUsd =
    settings?.monthlyBudgetUsd ?? DEFAULT_MONTHLY_BUDGET_USD;
  const fallbackBehavior = settings?.fallbackBehavior ?? "eggbert";
  const followUpEnabled = settings?.followUpEnabled ?? true;

  // Course-configured model overrides (fall back to lib/constants defaults).
  const answerModel = settings?.answerModel ?? MODELS.answer;
  const utilityModel = settings?.utilityModel ?? MODELS.utility;

  // Hard course-wide cap (monthly spend kill-switch).
  if (hardCourseCap) {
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

  const rateLimit = await client.mutation(api.rateLimits.checkAndIncrement, {
    sessionId,
    maxPerDay,
    maxPerMinute,
  });

  if (!rateLimit.allowed) {
    const message =
      rateLimit.reason === "burst"
        ? `Slow down — you can ask up to ${maxPerMinute} questions per minute.`
        : `You've reached the daily question limit (${maxPerDay} questions per day). Please try again tomorrow!`;
    return new Response(JSON.stringify({ error: message }), {
      status: 429,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Save user message (flagged if profanity filter is on and text matches).
  const lastUserMessage = messages[messages.length - 1];
  const lastUserText = getTextFromUIMessage(lastUserMessage);
  const flagged = profanityFilter && looksProfane(lastUserText);
  await client.mutation(api.messages.send, {
    conversationId: convId,
    role: "user",
    content: lastUserText,
    flagged: flagged ? true : undefined,
  });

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
          topK: course?.settings?.topK,
          similarityThreshold: course?.settings?.similarityThreshold,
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

      const maxOut = settings?.maxOutputTokens ?? 1500;
      const verifyEnabled = settings?.verifyCitations !== false;

      const gen = await withModelFallback("answer", answerModel, (modelId) =>
        generateText({
          model: anthropic(modelId),
          system,
          prompt:
            lastUserText.trim() ||
            `Please review my ${workTypeLabel} against the rubric.`,
          temperature: 0,
          maxOutputTokens: maxOut,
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
      let cleanedText = stripFollowUpSuggestions(fullText);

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
              maxOut
            );
            fullText = repaired.text;
            inputTokens += repaired.inputTokens;
            outputTokens += repaired.outputTokens;
            cleanedText = stripFollowUpSuggestions(fullText);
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
        snippet: c.content.slice(0, 200),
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
      let docLinks: Record<
        string,
        {
          driveWebViewLink?: string;
          driveFileId?: string;
          mimeType?: string;
          storageUrl?: string;
        }
      > = {};
      if (uniqueDocIds.length > 0) {
        try {
          docLinks = await client.query(api.documents.getDriveLinksPublic, {
            documentIds: uniqueDocIds,
          });
        } catch {
          // Non-fatal.
        }
      }

      const followUps = parseFollowUpSuggestions(fullText);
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

  // ── Embed query (shared across cache check + retrieval) ────
  const queryEmbedding = await embedQueryEdge(lastUserText);

  // ── Semantic cache check ───────────────────────────────────
  const cached = await client.action(api.cache.checkCache, {
    queryEmbedding,
    courseId: courseId as Id<"courses">,
  });

  if (cached) {
    const cachedClean = stripFollowUpSuggestions(cached.responseText);
    const cachedFollowUps = parseFollowUpSuggestions(cached.responseText);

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

    // Save cached response as assistant message (clean text — follow-ups
    // travel as a structured part on the stream, not embedded in content).
    // Persist cached sources with documentId when known so reloads / panel
    // navigation still resolve to the underlying file.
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
      },
    });

    const partId = "cached-0";
    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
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

        writer.write({ type: "finish", finishReason: "stop" });
      },
    });

    return createUIMessageStreamResponse({
      stream,
      headers: {
        "X-Conversation-Id": convId,
      },
    });
  }

  // ── History-aware retrieval ────────────────────────────────
  const startTime = Date.now();
  let searchQuery = lastUserText;

  if (messages.length > 1) {
    const standaloneQuestion = await reformulateQuery(messages, utilityModel);
    if (standaloneQuestion) {
      searchQuery = standaloneQuestion;
    }
  }

  // Retrieve relevant chunks (use precomputed embedding if query unchanged)
  const precomputed =
    searchQuery === lastUserText ? queryEmbedding : undefined;
  const { chunks, confidenceScore, confidenceLevel, queryEmbedding: usedEmbedding } =
    await retrieveChunks(
      searchQuery,
      courseId as Id<"courses">,
      convexUrl,
      precomputed,
      {
        topK: course?.settings?.topK,
        similarityThreshold: course?.settings?.similarityThreshold,
        utilityModel,
      }
    );

  // Build system prompt (course-staff instructions, if any, are prepended)
  const system = buildSystemPrompt(
    chunks,
    confidenceLevel,
    course?.settings?.systemPrompt,
    { fallbackBehavior, followUpEnabled }
  );

  // Convert UIMessages to model messages for streamText
  const modelMessages = await convertToModelMessages(
    messages as unknown as UIMessage[]
  );

  // ── Generate the full answer, verify citations, then emit ──
  // We buffer the draft (like the semantic-cache path above) so the verifier
  // can cross-check every [n] citation before the student sees any text. The
  // ThinkingIndicator (driven by status === "submitted") covers the wait.
  const verifyEnabled = settings?.verifyCitations !== false;
  const maxOut = settings?.maxOutputTokens ?? 1000;

  const gen = await withModelFallback("answer", answerModel, (modelId) =>
    generateText({
      model: anthropic(modelId),
      system,
      messages: modelMessages,
      temperature: 0,
      maxOutputTokens: maxOut,
      experimental_telemetry: {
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
      },
    })
  );

  let fullText = gen.text;
  let inputTokens = gen.usage.inputTokens ?? 0;
  let outputTokens = gen.usage.outputTokens ?? 0;
  let cleanedText = stripFollowUpSuggestions(fullText);

  // Verify every [n] against its chunk; on any unsupported citation,
  // regenerate once with the offending claims, re-verify, then flag residual.
  let citationVerified = true;
  let unsupportedCount = 0;
  let perChunkVerified: Record<number, boolean> = {};
  if (verifyEnabled) {
    const citations = extractCitations(cleanedText);
    if (citations.length > 0) {
      let verification = await verifyCitations(citations, chunks, utilityModel);
      if (!verification.citationVerified) {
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
        cleanedText = stripFollowUpSuggestions(fullText);
        verification = await verifyCitations(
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

  const wasAnswered = !cleanedText.includes(FALLBACK_PHRASE);
  const latencyMs = Date.now() - startTime;

  // Sources numbered to match inline [n] markers, carrying the verified flag.
  // When the answer cited passages, show only the cited ones (numbered);
  // otherwise fall back to deduped retrieved sources (legacy display).
  type DisplaySource = {
    chunkId: Id<"chunks">;
    documentId: Id<"documents">;
    documentTitle: string;
    snippet: string;
    pageNumber?: number;
    score: number;
    index?: number;
    verified?: boolean;
    mediaType?: string;
  };
  const indexedSources: DisplaySource[] = chunks.map((chunk, i) => ({
    chunkId: chunk._id,
    documentId: chunk.documentId,
    documentTitle: chunk.documentTitle,
    snippet: chunk.content.slice(0, 200),
    pageNumber: chunk.metadata.pageNumber,
    score: chunk._score,
    index: i + 1,
    verified: perChunkVerified[i + 1],
    mediaType: chunk.metadata.mediaType,
  }));

  const citedIndexSet = new Set(
    extractCitations(cleanedText)
      .map((c) => c.chunkIndex)
      .filter((n) => n >= 1 && n <= chunks.length)
  );

  let displaySources: DisplaySource[];
  if (citedIndexSet.size > 0) {
    displaySources = indexedSources.filter((s) => citedIndexSet.has(s.index!));
  } else {
    const seen = new Set<string>();
    displaySources = indexedSources
      .filter((s) => {
        const key = s.documentId as string;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((s) => ({ ...s, index: undefined, verified: undefined }));
  }

  // ── Persist + side effects (cache only when grounded) ──────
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
      wasAnswered,
      confidenceScore,
      citationVerified,
      unsupportedCitations: unsupportedCount,
    },
  });

  // Only cache grounded answers — never serve an unverified response later.
  if (citationVerified) {
    client
      .mutation(api.cache.storeCache, {
        courseId: courseId as Id<"courses">,
        queryEmbedding: usedEmbedding,
        queryText: lastUserText,
        responseText: fullText,
        sources: displaySources.map((s) => ({
          documentTitle: s.documentTitle,
          snippet: s.snippet,
        })),
      })
      .catch(() => {});
  }

  // Per-student weak-spot tracking (Phase 4): only attach identity when the
  // course has tracking enabled (default-on). The clustering action records
  // the student's topic encounter and tags the message with its clusterId.
  const trackProfiles = course?.settings?.trackStudentProfiles !== false;
  client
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
    withModelFallback("utility", utilityModel, (modelId) =>
      generateText({
        model: anthropic(modelId),
        prompt: `Generate a concise title (3-8 words) for a conversation that starts with this question: "${lastUserText}"\n\nTitle:`,
        temperature: 0,
        maxOutputTokens: 30,
      })
    )
      .then(async (titleResult) => {
        const title = titleResult.text
          .trim()
          .replace(/^#+\s*/, "")
          .replace(/^["']|["']$/g, "")
          .replace(/^#+\s*/, "")
          .trim();
        if (title) {
          await client.mutation(api.conversations.updateTitle, {
            id: convId,
            title,
          });
        }
      })
      .catch(() => {});
  }

  // Enrich displayed sources with drive links for the side panel / drawer.
  const uniqueDocIds = Array.from(
    new Set(displaySources.map((s) => s.documentId as string))
  ) as Id<"documents">[];
  let docLinks: Record<
    string,
    {
      driveWebViewLink?: string;
      driveFileId?: string;
      mimeType?: string;
      storageUrl?: string;
    }
  > = {};
  if (uniqueDocIds.length > 0) {
    try {
      docLinks = await client.query(api.documents.getDriveLinksPublic, {
        documentIds: uniqueDocIds,
      });
    } catch {
      // Non-fatal: drawer will still render without source links.
    }
  }

  const followUps = parseFollowUpSuggestions(fullText);
  const partId = "ans-0";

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
              mediaType: s.mediaType,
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
    headers: {
      "X-Conversation-Id": convId,
    },
  });

  } catch (error) {
    Sentry.captureException(error);
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred";
    console.error("[/api/chat] error:", error);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
