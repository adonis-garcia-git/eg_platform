# RAG Pipeline Architecture

## Overview

```
Student Question → Embed Query → Vector Search → Re-rank → Prompt Assembly → Claude Sonnet → Stream Response
                                                                                    ↓
                                                                          Log to Convex (messages table)
```

## 1. Document Ingestion (Admin Upload)

```
Admin uploads file → Convex file storage → Parse document → Split into chunks → Generate embeddings → Store in chunks table
```

### Parsing by File Type
- **PDF**: Use `pdf-parse` (npm) — extract text preserving page numbers
- **DOCX**: Use `mammoth` (npm) — convert to text, preserve headings as metadata
- **PPTX**: Use `pptx-parser` or custom unzip + XML parse — chunk per slide, slide title as section heading
- **TXT/MD**: Direct text, split on headers

### Chunking Strategy
```typescript
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,        // ~250 tokens
  chunkOverlap: 150,      // 15% overlap (NVIDIA optimal)
  separators: ["\n\n", "\n", ". ", " ", ""],
});
```

### Contextual RAG (Anthropic technique)
After splitting, for each chunk, call Claude to generate a 1-2 sentence context summary:
```
"Given this document titled '{title}', summarize in 1-2 sentences what context this chunk provides:
{chunk_text}"
```
Store in `contextSummary` field. Prepend to chunk content during embedding for richer vector representation.

### Embedding
```typescript
import { OpenAIEmbeddings } from "@langchain/openai";

const embeddings = new OpenAIEmbeddings({
  modelName: "qwen/qwen3-embedding-8b",
  openAIApiKey: process.env.OPENROUTER_API_KEY,
  configuration: { baseURL: "https://openrouter.ai/api/v1" },
  dimensions: 1536,
});

// For queries, prepend instruction for better retrieval:
const queryEmbedding = await embeddings.embedQuery(
  `Instruct: Given a student question about a university course, retrieve relevant passages\nQuery: ${question}`
);
```

## 2. Query Processing (Student Chat)

### Step 1: Semantic Cache Check
```
Embed query → Vector search semanticCache table (threshold ≥ 0.95) → If hit, return cached response
```

### Step 2: Vector Search
```typescript
// In a Convex action:
const results = await ctx.vectorSearch("chunks", "by_embedding", {
  vector: queryEmbedding,
  limit: 10,
  filter: (q) => q.eq("courseId", courseId),
});
```

### Step 3: Re-ranking
After initial retrieval of top 10, re-rank to top 5 using Claude itself:
```
Given this student question: "{question}"
Rank these passages from most to least relevant. Return only the indices in order.
Passages:
[1] {chunk_1}
[2] {chunk_2}
...
```
This is free (uses the same API call budget) and significantly improves precision.

### Step 4: Multi-Query Expansion (for ambiguous queries)
If top similarity score < 0.75, generate 3 query variations:
```
Generate 3 alternative phrasings of this student question: "{question}"
```
Run vector search for each, merge results by RRF (Reciprocal Rank Fusion):
```
RRF_score(doc) = Σ 1/(60 + rank_in_list_i)
```

### Step 5: Prompt Assembly
See `docs/PROMPTS.md` for full templates.

### Step 6: Stream Response
```typescript
// app/api/chat/route.ts
import { streamText } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';

export const runtime = 'edge';
export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages, courseId, conversationId } = await req.json();
  
  // 1. Get the last user message
  const userMessage = messages[messages.length - 1].content;
  
  // 2. Run RAG retrieval (call Convex action)
  const { chunks, confidenceScore } = await retrieveChunks(userMessage, courseId);
  
  // 3. Stream response
  const result = streamText({
    model: anthropic('claude-sonnet-4-5-20250414'),
    system: buildSystemPrompt(chunks, confidenceScore),
    messages,
    temperature: 0,
    maxTokens: 1000,
    onFinish: async ({ text, usage }) => {
      // 4. Save to Convex (persistence)
      await saveMessage({
        conversationId,
        content: text,
        role: 'assistant',
        sources: chunks.map(formatSource),
        metadata: {
          model: 'claude-sonnet-4-5-20250414',
          promptVersion: 'v1.0',
          inputTokens: usage.promptTokens,
          outputTokens: usage.completionTokens,
          latencyMs: Date.now() - startTime,
          wasAnswered: !text.includes("couldn't find this"),
          confidenceScore,
        },
      });
    },
  });
  
  return result.toDataStreamResponse();
}
```

## 3. Confidence Scoring

| Level | Threshold | Behavior |
|-------|-----------|----------|
| HIGH | avgSimilarity > 0.80 | Return answer with citations |
| MEDIUM | 0.65–0.80 | Return answer + "Please verify with your instructor" |
| LOW | < 0.65 | Fallback: "I couldn't find this in course materials" |

The `wasAnswered` boolean is determined by checking if the LLM response contains the fallback phrase.

## 4. Semantic Caching

- Cache key: query embedding in `semanticCache` table
- Cache hit threshold: cosine similarity ≥ 0.95
- TTL: 48 hours by default
- **Invalidation**: When ANY document in a course is updated/deleted, delete ALL cache entries for that course
- Expected hit rate: 20-30% (many students ask similar questions)

## 5. Conversation Memory

For multi-turn conversations, include last 6 messages as context in the system prompt.
Use the AI SDK's built-in message history — the `messages` array from `useChat` handles this automatically.

For history-aware retrieval (when student says "what about the next one?"):
- Send chat history to Claude with prompt: "Rewrite this as a standalone question: {last_message}"
- Use the standalone question for vector search
