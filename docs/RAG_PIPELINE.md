# RAG Pipeline Architecture

> Reconciled after Phase 5. The chat path **buffers then verifies** before
> streaming (it does not stream the raw model output live). Source of truth:
> `app/api/chat/route.ts`, `lib/rag/*`, `convex/ingest.ts`.

## Overview

```
Question
  → embed → semantic-cache check (hit: emit cached, done)
  → retrieveChunks (multi-query RRF + Haiku rerank, confidence)
  → buildSystemPrompt (numbered passages)
  → generateText (Claude Sonnet, temp 0)        [buffered, not streamed live]
  → verify citations  → repair once if needed
  → emit (text + data-sources + data-verified + data-followups)
  → persist to Convex (cache ONLY if citation-verified)
```

Runtime: `app/api/chat/route.ts` is `runtime = "nodejs"`, `maxDuration = 300`.
Streaming uses the AI SDK v6 `createUIMessageStream` with manual data parts.

## 1. Document Ingestion (`convex/ingest.ts`, `"use node"` action)

```
Upload → Convex storage → extract text → split → context summaries → embed → store chunks
```

### Parsing by file type (`extractText` + image branch)
- **PDF**: `pdf-parse`
- **DOCX**: `mammoth`
- **TXT / MD / code**: UTF-8 decode
- **Images** (`image/png|jpeg|webp|gif`, Phase 3): `describeImage()` sends the
  image to Claude vision (`MODELS.vision`, course override `settings.visionModel`)
  and uses the returned description as the chunk text. The chunk carries
  `metadata.mediaType:"diagram"` and `metadata.imageStorageId = document.storageId`.
  (Image-only PDF pages and PPTX are NOT yet handled.)

### Chunking
`RecursiveCharacterTextSplitter`, `chunkSize 1000`, `chunkOverlap 150`,
separators `["\n\n","\n",". "," ",""]`.

### Contextual RAG
For each chunk, Haiku generates a 1-2 sentence context summary; it is prepended
(`Context: ...\n\n{chunk}`) before embedding and stored in `contextSummary`.

### Embedding
Qwen3-Embedding-8B via OpenRouter, 1536 dims. Queries are prefixed with an
instruction string for asymmetric retrieval (see `lib/rag/embeddings.ts`).

## 2. Query Processing (`app/api/chat/route.ts` + `lib/rag/retriever.ts`)

### Step 0: Work-review branch (Phase 5)
If the request body carries `workId` + `rubricDocumentId` + `workType`, the route
takes the review path instead (see section 6): it skips the cache and grounds a
rubric-aligned critique.

### Step 1: Semantic cache
Embed the query, check `semanticCache` by vector similarity (high-similarity
match). On hit, the cached answer is emitted as one text block. Only
citation-verified answers are ever written to the cache.

### Step 2: Retrieval (`retrieveChunks`)
Vector search filters by `courseId` only. When the top similarity is weak
(`< multiQueryThreshold`, default 0.55), the query is expanded into 3 phrasings
and results are merged by Reciprocal Rank Fusion. Candidates are re-ranked by
Haiku and trimmed to `rerankedTopK` (5). Returns `{ chunks, confidenceScore,
confidenceLevel, queryEmbedding }`. Defaults live in `RAG_CONFIG`
(`topK 8`, `similarityThreshold 0.4`).

### Step 3: Prompt assembly
`buildSystemPrompt(chunks, confidenceLevel, settings.systemPrompt, {...})` numbers
the passages `[1] [2] ...` for inline citation. See `docs/PROMPTS.md`.

### Step 4: Generate → verify → repair → emit
```
gen = withModelFallback("answer", settings.answerModel, m =>
  generateText({ model: anthropic(m), system, messages, ...samplingParams(m), maxOutputTokens }))
```
Then, when `settings.verifyCitations !== false` (Phase 2):
1. `extractCitations(text)`: every `[n]` and the sentence it sits in.
2. `verifyCitations(citations, chunks, utilityModel)`: out-of-range `[n]` is
   unsupported for free; in-range claims are faithfulness-judged by Haiku.
3. If any unsupported, `repairAnswer(...)` regenerates once with the offending
   claims, then re-verifies; residual unsupported citations are flagged.
The verified text + `data-sources` (each with `index`/`verified`) +
`data-verified` ({verified, unsupported}) + `data-followups` are emitted, and the
message is persisted via `api.messages.send`. The answer is cached only if
`citationVerified`.

### Model fallback (`lib/rag/model-fallback.ts`)
`withModelFallback(role, requested, fn)` walks a per-role chain on a
not-found error. `isModelNotFound` checks both the error text and
`statusCode === 404` (an `AI_APICallError` puts the 404 on `.statusCode`, not the
message). `MODELS.answer = "claude-sonnet-5"`, `MODELS.utility =
"claude-haiku-4-5-20251001"`.

## 3. Confidence Scoring

`CONFIDENCE_THRESHOLDS`: high `>= 0.80`, medium `>= 0.60`, low otherwise. The
confidence note in the system prompt nudges the model to hedge (medium) or use the
fallback phrase (low). `wasAnswered` is `!text.includes(FALLBACK_PHRASE)`.

## 4. Semantic Caching

- Keyed by query embedding in `semanticCache`; hit on a high-similarity match.
- **Only citation-verified answers are stored** (never an ungrounded answer).
- TTL via `expiresAt`; invalidated when a course's documents change.

## 5. Conversation Memory

Multi-turn: the last several messages are sent as context. History-aware
retrieval reformulates a follow-up ("what about the next one?") into a standalone
question (`QUERY_REFORMULATION_PROMPT`) before vector search.

## 6. Work Review Path (Phase 5)

When a submission is attached:
1. Client uploads the file (Convex storage) and calls `studentWork.create`, which
   schedules `parseStudentWork` (reuses `extractText` / vision) to fill
   `extractedText`; the client waits until `status:"ready"`.
2. The chat route's review branch reads the submission + the chosen rubric's
   chunks **in full** (`getRubricChunks`) plus a corpus retrieval, numbers them
   rubric-first, and builds `buildReviewPrompt` (per-criterion strength / gap /
   suggestion, grounded only in the numbered material, no rewriting).
3. The **same** verify → repair → emit → persist path runs; the critique is a
   normal assistant message tagged with `metadata.workReviewContext`, and
   `studentWork` is set to `reviewed`.

## 7. Per-Student Weak Spots (Phase 4, side effect)

After a fresh answer, the fire-and-forget `clustering.assignToCluster` call (when
`settings.trackStudentProfiles !== false`) also records the student's topic
encounter into `studentProfiles` and tags the message with its `clusterId`, so a
later downvote attributes to the exact topic. Cache hits do not cluster.
