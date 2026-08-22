# EG Course Q&A Platform — NYU Tandon

RAG-powered Q&A platform for NYU Tandon's General Engineering freshman course. Students ask course-related questions and receive LLM-generated answers grounded in official course documents. Admin dashboard for document management and query analytics.

## Tech Stack

- **Framework**: Next.js 15 (App Router, TypeScript, Tailwind CSS)
- **Backend/DB**: Convex (real-time database, serverless functions, vector search, file storage)
- **Auth**: Clerk (student vs admin roles via publicMetadata)
- **LLM**: Claude Sonnet 5 (`claude-sonnet-5`) via Anthropic API (`@ai-sdk/anthropic`); Claude Haiku 4.5 (`claude-haiku-4-5-20251001`) for query reformulation, re-ranking, and summaries
- **Streaming**: Vercel AI SDK (`ai`, `@ai-sdk/react`)
- **Embeddings**: Qwen3-Embedding-8B via OpenRouter (OpenAI-compatible API, 1536 dimensions)
- **RAG**: LangChain.js (`@langchain/core`, `@langchain/textsplitters`, `@langchain/openai`)
- **UI Components**: shadcn/ui + Radix UI + Tailwind
- **Charts**: Recharts (admin dashboard)
- **Deployment**: Vercel Pro

## Project Structure

```
app/
├── (student)/           # Student-facing routes (no auth required for chat)
│   ├── layout.tsx
│   ├── page.tsx         # Landing/new chat
│   └── chat/[id]/page.tsx
├── admin/               # Admin routes (Clerk auth + admin role required)
│   ├── layout.tsx
│   ├── dashboard/page.tsx
│   ├── documents/page.tsx
│   ├── questions/page.tsx
│   └── settings/page.tsx
├── (auth)/sign-in/[[...sign-in]]/page.tsx
├── api/chat/route.ts    # Streaming endpoint (Edge runtime)
├── api/webhooks/clerk/route.ts  # Clerk -> Convex user sync
└── layout.tsx           # Root layout with providers
convex/
├── schema.ts            # Database schema (see docs/SCHEMA.md)
├── documents.ts         # Document CRUD + upload flow
├── chunks.ts            # Chunk storage
├── search.ts            # Vector search action
├── conversations.ts     # Conversation CRUD
├── messages.ts          # Chat messages + conversation history
├── feedback.ts          # Thumbs up/down
├── analytics.ts         # Query analytics
├── clustering.ts        # Query clustering + labeling
├── cache.ts             # Semantic response cache
├── rateLimits.ts        # Per-session daily rate limits
├── users.ts             # User records synced from Clerk
├── courses.ts           # Course records
├── email.ts             # Digest emails via Resend
└── crons.ts             # Scheduled jobs (clustering, digests)
lib/
├── rag/                 # RAG pipeline utilities
│   ├── chunker.ts       # Document splitting with RecursiveCharacterTextSplitter
│   ├── embeddings.ts    # Qwen3 via OpenRouter
│   ├── retriever.ts     # Vector search + re-ranking
│   └── prompt.ts        # System prompt templates
├── utils.ts
└── constants.ts
components/
├── chat/                # Chat UI components
├── admin/               # Admin dashboard components
├── ui/                  # shadcn/ui components
└── providers.tsx        # Clerk + Convex + Theme providers
```

## Key Commands

```bash
npm run dev              # Start Next.js + Convex dev servers
npx convex dev           # Convex dev server (runs alongside Next.js)
npx convex deploy        # Deploy Convex to production
npm run build            # Production build
npm run lint             # ESLint
npm run typecheck        # TypeScript strict check
npm test                 # Vitest unit tests (chat markdown rendering + XSS sanitization)
```

## Code Style

- Use ES modules (import/export), never CommonJS
- Functional components with hooks, no class components
- Use `"use client"` only when necessary (interactive components)
- Default to React Server Components for non-interactive pages
- Convex functions: queries for reads, mutations for writes, actions for external API calls
- All Convex functions must validate inputs with `v.` validators
- Use Zod for API route validation
- Prefer named exports; default export only for page components

## Architecture Rules

- Student chat interface requires NO authentication — zero friction
- Admin routes require Clerk auth + `role: "admin"` in publicMetadata
- Streaming uses Vercel AI SDK Route Handlers (`/api/chat`), NOT Server Actions
- Chat history persistence via Convex, streaming via AI SDK (hybrid pattern)
- Every chunk stores `courseId` for future multi-course support
- Every message stores `metadata` (model, promptVersion, tokens, latency)
- Vector search happens in Convex actions (not queries/mutations)
- No temperature parameter on claude-sonnet-5 calls (the API rejects non-default sampling params); older models (Haiku 4.5) still use temperature 0
- Assistant messages render via Streamdown (`components/chat/chat-markdown.tsx`): GFM + KaTeX math + shiki highlighting + mermaid diagrams, sanitized by default (rehype-sanitize + rehype-harden)
- All dates stored as Unix timestamps (number), not Date objects

## Design System

- Primary: NYU Violet `#57068C`
- Primary light: `#EEE6F3`
- Accent: Teal `#00B8A2` (citations)
- Error: Magenta `#FB0F78`
- Font: Inter (system fallback: sans-serif), 16px min, 1.6 line-height
- Dark mode support from launch via `prefers-color-scheme`
- Mobile-first responsive design

## External Docs Lookup — Use Nia First

**Always use Nia tools BEFORE WebFetch/WebSearch for external documentation and package APIs.**

1. Check if source is already indexed: `manage_resource(action='list', query='convex')`
2. If indexed → use `search`, `nia_grep`, `nia_read`, `nia_explore`
3. If not indexed but URL known → `index` the source, wait 1-5 min, then search
4. If URL unknown → `nia_research(mode='quick')` to discover, then index
5. GitHub/npm/PyPI URLs should ALWAYS be indexed via Nia, never fetched raw

See `docs/NIA_SOURCES.md` for project-specific sources to index and tracking.

## Progressive Disclosure — Read These When Needed

- Schema details: `docs/SCHEMA.md`
- RAG pipeline architecture: `docs/RAG_PIPELINE.md`
- Full project spec: `docs/PROJECT_SPEC.md`
- Prompt templates: `docs/PROMPTS.md`
- Admin dashboard spec: `docs/ADMIN_DASHBOARD.md`
- UI/UX design spec: `docs/UI_SPEC.md`
- Deployment & handoff: `docs/DEPLOYMENT.md`
- Nia sources & lookup workflow: `docs/NIA_SOURCES.md`

## Testing & Verification

- After making changes, always run `npm run typecheck && npm run lint`
- Test RAG pipeline changes end-to-end through the chat UI (`npm run dev`); vector search lives in the `search:vectorSearch` Convex action, which takes a precomputed embedding, so there is no simple CLI query command
- Verify Convex schema changes compile: `npx convex dev --once`

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
