import {
  streamText,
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
  PROMPT_VERSION,
  QUERY_REFORMULATION_PROMPT,
} from "@/lib/rag/prompt";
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

  const { messages, courseId, sessionId, conversationId } = parsed.data;
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;
  const client = new ConvexHttpClient(convexUrl);
  const convId = conversationId as Id<"conversations">;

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

  // Build sources array up front so we can emit it on the stream after
  // the text finishes; the same array is persisted in onFinish.
  const sources = chunks.map((chunk) => ({
    chunkId: chunk._id,
    documentId: chunk.documentId,
    documentTitle: chunk.documentTitle,
    snippet: chunk.content.slice(0, 200),
    pageNumber: chunk.metadata.pageNumber,
    score: chunk._score,
  }));

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const result = streamText({
        model: anthropic(answerModel),
        system,
        messages: modelMessages,
        temperature: 0,
        maxOutputTokens: 1000,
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
        onFinish: async ({ text, usage }) => {
          const latencyMs = Date.now() - startTime;
          const cleanedText = stripFollowUpSuggestions(text);
          const wasAnswered = !cleanedText.includes(FALLBACK_PHRASE);

          // Persist clean text — follow-ups live as a stream-only data part.
          await client.mutation(api.messages.send, {
            conversationId: convId,
            role: "assistant",
            content: cleanedText,
            sources: sources.length > 0 ? sources : undefined,
            metadata: {
              model: answerModel,
              promptVersion: PROMPT_VERSION,
              inputTokens: usage.inputTokens ?? 0,
              outputTokens: usage.outputTokens ?? 0,
              latencyMs,
              wasAnswered,
              confidenceScore,
            },
          });

          client
            .mutation(api.cache.storeCache, {
              courseId: courseId as Id<"courses">,
              queryEmbedding: usedEmbedding,
              queryText: lastUserText,
              responseText: text,
              sources: sources.map((s) => ({
                documentTitle: s.documentTitle,
                snippet: s.snippet,
              })),
            })
            .catch(() => {});

          client
            .action(api.clustering.assignToCluster, {
              queryEmbedding: usedEmbedding,
              queryText: lastUserText,
              courseId: courseId as Id<"courses">,
              wasAnswered,
              confidenceScore,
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
        },
      });

      // Forward text deltas. Suppress the auto-finish so we can emit our
      // own data parts before closing the stream.
      writer.merge(
        result.toUIMessageStream({ sendStart: false, sendFinish: false })
      );

      // Wait for the model to finish before emitting structured parts.
      const fullText = await result.text;
      const cleanedText = stripFollowUpSuggestions(fullText);
      // Strip any embedded follow-ups from the text-rendering perspective
      // by emitting a correction part. Clients render text via `parts`, so
      // the followups portion stays in `parts[0].text` until we explicitly
      // overwrite — instead we emit follow-ups as their own data part and
      // let the renderer hide the trailing FOLLOW_UP_SUGGESTIONS line.
      void cleanedText;

      // Dedupe sources by documentId — keep the first (highest-scoring) chunk
      // per document so the response doesn't show one document N times.
      const dedupedSources: typeof sources = [];
      const seenDocIds = new Set<string>();
      for (const s of sources) {
        const key = s.documentId as string;
        if (seenDocIds.has(key)) continue;
        seenDocIds.add(key);
        dedupedSources.push(s);
      }

      if (dedupedSources.length > 0) {
        const uniqueDocIds = Array.from(seenDocIds) as Id<"documents">[];
        let docLinks: Record<
          string,
          {
            driveWebViewLink?: string;
            driveFileId?: string;
            mimeType?: string;
            storageUrl?: string;
          }
        > = {};
        try {
          docLinks = await client.query(
            api.documents.getDriveLinksPublic,
            { documentIds: uniqueDocIds }
          );
        } catch {
          // Non-fatal: drawer will still render without source links.
        }

        writer.write({
          type: "data-sources",
          data: {
            sources: dedupedSources.map((s) => ({
              documentId: s.documentId,
              documentTitle: s.documentTitle,
              page: s.pageNumber,
              snippet: s.snippet,
              driveWebViewLink: docLinks[s.documentId]?.driveWebViewLink,
              driveFileId: docLinks[s.documentId]?.driveFileId,
              mimeType: docLinks[s.documentId]?.mimeType,
              storageUrl: docLinks[s.documentId]?.storageUrl,
            })),
          },
        });
      }

      const followUps = parseFollowUpSuggestions(fullText);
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
