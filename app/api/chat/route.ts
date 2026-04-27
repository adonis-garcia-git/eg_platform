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
} from "@/lib/constants";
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
  const maxPerDay =
    course?.settings?.maxQueriesPerDay ?? DEFAULT_MAX_QUERIES_PER_DAY;

  // Course-configured model overrides (fall back to lib/constants defaults).
  const answerModel = course?.settings?.answerModel ?? MODELS.answer;
  const utilityModel = course?.settings?.utilityModel ?? MODELS.utility;

  const rateLimit = await client.mutation(api.rateLimits.checkAndIncrement, {
    sessionId,
    maxPerDay,
  });

  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({
        error: `You've reached the daily question limit (${maxPerDay} questions per day). Please try again tomorrow!`,
      }),
      {
        status: 429,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  // Save user message
  const lastUserMessage = messages[messages.length - 1];
  const lastUserText = getTextFromUIMessage(lastUserMessage);
  await client.mutation(api.messages.send, {
    conversationId: convId,
    role: "user",
    content: lastUserText,
  });

  // ── Embed query (shared across cache check + retrieval) ────
  const queryEmbedding = await embedQueryEdge(lastUserText);

  // ── Semantic cache check ───────────────────────────────────
  const cached = await client.action(api.cache.checkCache, {
    queryEmbedding,
    courseId: courseId as Id<"courses">,
  });

  if (cached) {
    // Save cached response as assistant message
    await client.mutation(api.messages.send, {
      conversationId: convId,
      role: "assistant",
      content: cached.responseText,
      metadata: {
        model: answerModel,
        promptVersion: PROMPT_VERSION,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
        wasAnswered: !cached.responseText.includes(FALLBACK_PHRASE),
        confidenceScore: 1,
        cachedResponse: true,
      },
    });

    // Return using AI SDK v6 UIMessageStream
    const partId = "cached-0";
    const stream = createUIMessageStream({
      execute: async ({ writer }) => {
        writer.write({ type: "text-start", id: partId });
        writer.write({ type: "text-delta", id: partId, delta: cached.responseText });
        writer.write({ type: "text-end", id: partId });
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
    course?.settings?.systemPrompt
  );

  // Convert UIMessages to model messages for streamText
  const modelMessages = await convertToModelMessages(
    messages as unknown as UIMessage[]
  );

  // Stream response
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

      // Strip follow-up suggestions before saving
      const cleanedText = stripFollowUpSuggestions(text);
      const wasAnswered = !cleanedText.includes(FALLBACK_PHRASE);

      // Build sources array
      const sources = chunks.map((chunk) => ({
        chunkId: chunk._id,
        documentId: chunk.documentId,
        documentTitle: chunk.documentTitle,
        snippet: chunk.content.slice(0, 200),
        pageNumber: chunk.metadata.pageNumber,
        score: chunk._score,
      }));

      // Save assistant message with metadata
      await client.mutation(api.messages.send, {
        conversationId: convId,
        role: "assistant",
        content: text, // Save full text including follow-up suggestions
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

      // Store in semantic cache (non-blocking)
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

      // Assign to cluster (non-blocking)
      client
        .action(api.clustering.assignToCluster, {
          queryEmbedding: usedEmbedding,
          queryText: lastUserText,
          courseId: courseId as Id<"courses">,
          wasAnswered,
          confidenceScore,
        })
        .catch(() => {});

      // Generate title for new conversations (non-blocking)
      if (messages.length === 1) {
        withModelFallback("utility", utilityModel, (modelId) =>
          generateText({
            model: anthropic(modelId),
            prompt: `Generate a concise title (3-8 words) for a conversation that starts with this question: "${lastUserText}"\n\nTitle:`,
            temperature: 0,
            maxOutputTokens: 30,
          })
        )
          .then(async (result) => {
            const title = result.text.trim().replace(/^["']|["']$/g, "");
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

  return result.toUIMessageStreamResponse({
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
