# Architecture

## System Components

```mermaid
graph TB
    subgraph "Client"
        SB[Student Browser]
        AB[Admin Browser]
    end

    subgraph "Next.js (Vercel)"
        SR[Server Components]
        CR[Client Components]
        API["/api/chat (Edge)"]
        INST[Instrumentation / OTel]
    end

    subgraph "Convex"
        Q[Queries]
        M[Mutations]
        A[Actions]
        CRON[Cron Jobs]
        VS[(Vector Index)]
        DB[(Database)]
        FS[(File Storage)]
    end

    subgraph "External Services"
        Claude[Claude Sonnet 4.5]
        Haiku[Claude Haiku 4.5]
        OR[OpenRouter / Qwen3]
        Clerk[Clerk Auth]
        Resend[Resend Email]
        Langfuse[Langfuse]
        Sentry[Sentry]
    end

    SB --> CR
    AB --> CR
    CR -->|Convex React| Q & M
    CR -->|fetch| API
    API -->|streamText| Claude
    API -->|embeddings| OR
    API -->|ConvexHttpClient| Q & M & A
    A -->|vector search| VS
    A -->|fetch| Claude & Haiku & OR
    CRON -->|scheduled| A
    A -->|send| Resend
    INST -->|traces| Langfuse
    API -->|errors| Sentry
    CR -->|auth| Clerk
    Q & M --> DB
    A --> FS
```

## Data Flow: Student Query

1. **Student sends message** → `POST /api/chat`
2. **Rate limit check** → `rateLimits.checkAndIncrement` mutation
3. **Save user message** → `messages.send` mutation
4. **Embed query** → OpenRouter Qwen3-Embedding-8B (1536 dims)
5. **Semantic cache check** → `cache.checkCache` action (vector search, threshold 0.95)
   - If cache hit: return cached response immediately
6. **History-aware reformulation** → Claude Haiku reformulates multi-turn queries
7. **Vector search** → `chunks.by_embedding` index, filtered by courseId
8. **Re-ranking** → Claude Haiku scores top chunks for relevance
9. **Build system prompt** → inject top chunks with citations
10. **Stream response** → Claude Sonnet 4.5, temperature 0
11. **onFinish**: save assistant message, store in cache, assign to cluster, generate title

## Data Flow: Document Ingestion

1. **Admin uploads file** → `documents.create` mutation → schedules `ingest.processDocument`
2. **Extract text** → pdf-parse / mammoth / raw text
3. **Split into chunks** → RecursiveCharacterTextSplitter (1000 chars, 150 overlap)
4. **Generate context summaries** → Claude Haiku summarizes each chunk
5. **Generate embeddings** → OpenRouter Qwen3 (batched, 20 at a time)
6. **Store chunks** → `chunks.storeChunks` mutation (batched, 50 at a time)
7. **Update document status** → `documents.updateStatus` to "ready"

## Data Flow: Analytics / Clustering

1. **Query arrives** → `clustering.assignToCluster` action (non-blocking from chat)
2. **Vector search** → find nearest cluster centroid (threshold 0.85)
3. **Increment or create** → update counts, rolling avg confidence, weighted centroid
4. **Nightly cron** (`runClustering`):
   - Merge clusters with cosine similarity > 0.92
   - Archive stale clusters (>60 days inactive or count=0)
   - Reset `last24hCount` to 0
5. **Nightly cron** (`labelUnlabeledClusters`):
   - Claude Haiku generates 3-6 word labels for new clusters
6. **Trending detection** — computed at read time in `getTrendingClusters`:
   - `isTrending = last24hCount >= 3 AND last24hCount > 2 * (count / 7)`
7. **Email digests** — daily (1pm UTC) and weekly (Monday 1pm UTC) via Resend

## Tech Decisions

| Decision | Rationale |
|---|---|
| **Convex for backend** | Real-time reactivity, built-in vector search, serverless — eliminates need for separate DB + search + functions |
| **Edge runtime for chat** | Lower latency for streaming, global distribution |
| **Semantic cache** | Reduces LLM costs and latency for repeated questions (common in course Q&A) |
| **Query clustering** | Groups similar questions for analytics without manual categorization |
| **Qwen3 embeddings via OpenRouter** | High quality, cost-effective, 1536 dimensions matches Convex vector index |
| **Temperature 0** | Deterministic, factual responses critical for course content |
| **No auth for students** | Zero-friction access — students shouldn't need accounts to ask questions |
| **Clerk for admin** | Simple role-based access, good Next.js integration |

## Monitoring Setup

### Sentry (Error Monitoring)
- **Client**: `sentry.client.config.ts` — 10% traces, 100% replay on error
- **Server**: `sentry.server.config.ts` — 10% traces
- **Edge**: `sentry.edge.config.ts` — 10% traces
- **ErrorBoundary**: captures React component errors
- **Chat route**: wraps POST handler in try/catch

### Langfuse (LLM Observability)
- **Instrumentation**: `instrumentation.ts` — registers OTel with LangfuseExporter
- **AI SDK telemetry**: `experimental_telemetry` on `streamText` calls
- **Metadata**: courseId, sessionId, conversationId, chunks retrieved, confidence

### Convex Cron Jobs
| Job | Schedule | Function |
|---|---|---|
| Clean expired cache | Every 6 hours | `cache.cleanExpired` |
| Clean old rate limits | Every 24 hours | `rateLimits.cleanOldEntries` |
| Nightly clustering | 2:00 AM UTC | `clustering.runClustering` |
| Label clusters | 3:00 AM UTC | `clustering.labelUnlabeledClusters` |
| Daily digest | 1:00 PM UTC | `email.sendDailyDigest` |
| Weekly digest | Monday 1:00 PM UTC | `email.sendWeeklyDigest` |
