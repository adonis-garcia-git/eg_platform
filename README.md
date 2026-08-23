# EG Course Q&A Platform

RAG-powered Q&A platform for NYU Tandon's General Engineering freshman course. Students ask course-related questions and receive LLM-generated answers grounded in official course documents.

## Architecture

```mermaid
graph TB
    Student[Student Browser] -->|Chat| NextJS[Next.js App Router]
    Admin[Admin Browser] -->|Dashboard| NextJS
    NextJS -->|Stream| AI[Claude Sonnet via AI SDK]
    NextJS -->|Queries/Mutations| Convex[Convex Backend]
    Convex -->|Vector Search| VS[(Vector Index)]
    Convex -->|Storage| FS[(File Storage)]
    NextJS -->|Auth| Clerk[Clerk Auth]
    AI -->|Embeddings| OR[OpenRouter / Qwen3]
    Convex -->|Crons| Email[Resend Email]
    NextJS -->|Traces| Langfuse[Langfuse]
    NextJS -->|Errors| Sentry[Sentry]
```

**Key components:**
- **Chat Pipeline**: Student query → embedding → semantic cache check → vector search → re-ranking → Claude streaming response
- **Document Ingestion**: Upload → text extraction → chunking → context summaries → embedding → vector storage
- **Analytics**: Query clustering → trending detection → email digests → admin dashboard
- **Monitoring**: Langfuse for LLM traces, Sentry for errors

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Set up environment variables
cp .env.example .env.local
# Fill in all required values

# 3. Start Convex dev server
npx convex dev

# 4. Start Next.js dev server (separate terminal)
npm run dev

# 5. Open http://localhost:3000
```

## Project Structure

```
app/                    # Next.js App Router pages
├── (student)/          # Student chat (no auth required)
├── (admin)/            # Admin dashboard (Clerk auth + admin role)
│   ├── dashboard/      # Analytics overview
│   ├── documents/      # Document management
│   ├── questions/      # Question clusters
│   └── settings/       # Course settings & danger zone
├── api/chat/           # Streaming chat endpoint (Edge)
└── layout.tsx          # Root layout

convex/                 # Convex serverless functions
├── schema.ts           # Database schema
├── clustering.ts       # Query clustering pipeline
├── email.ts            # Email digest actions
├── ingest.ts           # Document processing pipeline
├── analytics.ts        # Analytics queries
├── cache.ts            # Semantic cache
└── crons.ts            # Scheduled jobs

lib/rag/                # RAG pipeline utilities
components/             # React components
```

## Key Commands

```bash
npm run dev              # Start Next.js dev server
npx convex dev           # Start Convex dev server
npx convex deploy        # Deploy Convex to production
npm run build            # Production build
npm run lint             # ESLint
npm run typecheck        # TypeScript strict check
```

## Documentation

- [Architecture](./ARCHITECTURE.md) — system design and data flows
- [Runbook](./RUNBOOK.md) — operational procedures
- [Schema](./docs/SCHEMA.md) — database schema details
- [RAG Pipeline](./docs/RAG_PIPELINE.md) — retrieval pipeline architecture
- [Project Spec](./docs/PROJECT_SPEC.md) — full project specification
- [Admin Dashboard](./docs/ADMIN_DASHBOARD.md) — dashboard specification
- [Deployment](./docs/DEPLOYMENT.md) — deployment and handoff guide

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router, TypeScript, Tailwind CSS) |
| Backend/DB | Convex (real-time database, serverless functions, vector search) |
| Auth | Clerk (student vs admin roles) |
| LLM | Claude Sonnet 4.5 (`claude-sonnet-4-5-20250414`) via Anthropic API |
| Streaming | Vercel AI SDK |
| Embeddings | Qwen3-Embedding-8B via OpenRouter (1536 dimensions) |
| UI | shadcn/ui + Radix UI |
| Charts | Recharts |
| Email | Resend |
| Monitoring | Sentry (errors) + Langfuse (LLM traces) |
| Deployment | Vercel Pro |
