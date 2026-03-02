import { streamText, generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { ConvexHttpClient } from "convex/browser";
import { z } from "zod";
import { api } from "@/convex/_generated/api";
import { retrieveChunks } from "@/lib/rag/retriever";
import { buildSystemPrompt, PROMPT_VERSION } from "@/lib/rag/prompt";
import type { Id } from "@/convex/_generated/dataModel";

export const runtime = "edge";
export const maxDuration = 60;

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

const FALLBACK_PHRASE =
  "I couldn't find this in the course materials";

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: "Invalid request body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { messages, courseId, conversationId } = parsed.data;
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;
  const client = new ConvexHttpClient(convexUrl);

  const convId = conversationId as Id<"conversations">;

  // Save user message
  const lastUserMessage = messages[messages.length - 1];
  await client.mutation(api.messages.send, {
    conversationId: convId,
    role: "user",
    content: lastUserMessage.content,
  });

  // Retrieve relevant chunks
  const startTime = Date.now();
  const { chunks, confidenceScore, confidenceLevel } = await retrieveChunks(
    lastUserMessage.content,
    courseId as Id<"courses">,
    convexUrl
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
    onFinish: async ({ text, usage }) => {
      const latencyMs = Date.now() - startTime;
      const wasAnswered = !text.includes(FALLBACK_PHRASE);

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
        content: text,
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
          .catch(() => {
            // Title generation is non-critical; silently ignore failures
          });
      }
    },
  });

  return result.toUIMessageStreamResponse({
    headers: {
      "X-Conversation-Id": convId,
    },
  });
}
