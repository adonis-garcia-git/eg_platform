import { streamText, generateText } from "ai";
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
import type { Id } from "@/convex/_generated/dataModel";
import * as Sentry from "@sentry/nextjs";

export const runtime = "edge";
export const maxDuration = 60;

const MAX_QUERIES_PER_DAY = 50;

const requestSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string(),
    })
  ),
  courseId: z.string(),
  sessionId: z.string(),
  conversationId: z.string(),
});

const FALLBACK_PHRASE = "I couldn't find this in the course materials";

const FOLLOW_UP_REGEX = /\nFOLLOW_UP_SUGGESTIONS:\s*(.+)$/;

function stripFollowUpSuggestions(text: string): string {
  return text.replace(FOLLOW_UP_REGEX, "").trimEnd();
}

async function embedQueryEdge(query: string): Promise<number[]> {
  const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "qwen/qwen3-embedding-8b",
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
  messages: { role: string; content: string }[]
): Promise<string | null> {
  if (messages.length <= 1) return null;

  const lastSix = messages.slice(-6);
  const chatHistory = lastSix
    .slice(0, -1)
    .map((m) => `${m.role === "user" ? "Student" : "Assistant"}: ${m.content}`)
    .join("\n");
  const lastMessage = lastSix[lastSix.length - 1].content;

  try {
    const result = await generateText({
      model: anthropic("claude-haiku-4-5-20251001"),
      prompt: QUERY_REFORMULATION_PROMPT.replace(
        "{chat_history}",
        chatHistory
      ).replace("{last_message}", lastMessage),
      temperature: 0,
      maxOutputTokens: 200,
    });
    return result.text.trim();
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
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

  // ── Rate limiting ──────────────────────────────────────────
  const rateLimit = await client.mutation(api.rateLimits.checkAndIncrement, {
    sessionId,
    maxPerDay: MAX_QUERIES_PER_DAY,
  });

  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({
        error:
          "You've reached the daily question limit (50 questions per day). Please try again tomorrow!",
      }),
      {
        status: 429,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  // Save user message
  const lastUserMessage = messages[messages.length - 1];
  await client.mutation(api.messages.send, {
    conversationId: convId,
    role: "user",
    content: lastUserMessage.content,
  });

  // ── Embed query (shared across cache check + retrieval) ────
  const queryEmbedding = await embedQueryEdge(lastUserMessage.content);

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
        model: "claude-sonnet-4-5-20250414",
        promptVersion: PROMPT_VERSION,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
        wasAnswered: !cached.responseText.includes(FALLBACK_PHRASE),
        confidenceScore: 1,
        cachedResponse: true,
      },
    });

    // Return synthetic AI stream response
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        // AI Data Stream protocol: text parts
        controller.enqueue(
          encoder.encode(`0:${JSON.stringify(cached.responseText)}\n`)
        );
        // Finish message
        controller.enqueue(
          encoder.encode(
            `d:${JSON.stringify({ finishReason: "stop", usage: { promptTokens: 0, completionTokens: 0 } })}\n`
          )
        );
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Conversation-Id": convId,
        "X-Vercel-AI-Data-Stream": "v1",
      },
    });
  }

  // ── History-aware retrieval ────────────────────────────────
  const startTime = Date.now();
  let searchQuery = lastUserMessage.content;

  if (messages.length > 1) {
    const standaloneQuestion = await reformulateQuery(messages);
    if (standaloneQuestion) {
      searchQuery = standaloneQuestion;
    }
  }

  // Retrieve relevant chunks (use precomputed embedding if query unchanged)
  const precomputed =
    searchQuery === lastUserMessage.content ? queryEmbedding : undefined;
  const { chunks, confidenceScore, confidenceLevel, queryEmbedding: usedEmbedding } =
    await retrieveChunks(
      searchQuery,
      courseId as Id<"courses">,
      convexUrl,
      precomputed
    );

  // Build system prompt
  const system = buildSystemPrompt(chunks, confidenceLevel);

  // Stream response
  const result = streamText({
    model: anthropic("claude-sonnet-4-5-20250414"),
    system,
    messages,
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
          model: "claude-sonnet-4-5-20250414",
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
          queryText: lastUserMessage.content,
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
          queryText: lastUserMessage.content,
          courseId: courseId as Id<"courses">,
          wasAnswered,
          confidenceScore,
        })
        .catch(() => {});

      // Generate title for new conversations (non-blocking)
      if (messages.length === 1) {
        generateText({
          model: anthropic("claude-haiku-4-5-20251001"),
          prompt: `Generate a concise title (3-8 words) for a conversation that starts with this question: "${lastUserMessage.content}"\n\nTitle:`,
          temperature: 0,
          maxOutputTokens: 30,
        })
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
    return new Response(
      JSON.stringify({ error: "An unexpected error occurred" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
