# EG Course Q&A Platform — NYU Tandon

RAG-powered Q&A platform for NYU Tandon's General Engineering freshman course. Students ask course-related questions and receive LLM-generated answers grounded in official course documents. TA-style work review critiques student submissions against course rubrics. Admin dashboard for document management and query analytics.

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
├── (student)/           # Student-facing routes (sign-in required; see auth rules)
│   ├── layout.tsx
│   ├── page.tsx         # Landing/new chat
│   ├── me/              # Student profile / progress
│   └── chat/[id]/page.tsx
├── admin/               # Admin routes (Clerk auth + admin role required)
│   ├── layout.tsx
│   ├── dashboard/page.tsx
│   ├── documents/page.tsx
│   ├── questions/page.tsx
│   └── settings/page.tsx
├── (auth)/sign-in/[[...sign-in]]/page.tsx
├── api/chat/route.ts    # Streaming endpoint (Edge runtime)
├── api/prewarm/route.ts # Secret-guarded semantic-cache pre-warm
├── api/eval/run/route.ts # Secret-guarded retrieval eval harness
├── api/webhooks/clerk/route.ts  # Clerk -> Convex user sync
└── layout.tsx           # Root layout with providers
convex/
├── schema.ts            # Database schema (see docs/SCHEMA.md)
├── documents.ts         # Document CRUD + upload flow
├── chunks.ts            # Chunk storage
├── search.ts            # Vector search actions
├── chat.ts              # Pre-flight (settings + rate limit + persist in one round trip)
├── conversations.ts     # Conversation CRUD
├── messages.ts          # Chat messages + conversation history
├── feedback.ts          # Thumbs up/down
├── analytics.ts         # Query analytics
├── clustering.ts        # Query clustering + labeling
├── cache.ts             # Semantic response cache (promptVersion-stamped)
├── prewarm.ts           # Cache pre-warm bookkeeping
├── driveSync.ts         # Continuous Google Drive sync engine (+ driveSyncState.ts, driveSyncDocs.ts)
├── studentWork.ts       # Work-review submissions (TA-style critique)
├── corrections.ts       # Admin answer corrections + pinned sources
├── rateLimits.ts        # Per-session rate limits (daily + burst)
├── users.ts             # User records synced from Clerk
├── courses.ts           # Course records
├── migrations.ts        # One-shot data fixes (idempotent)
├── email.ts             # Digest emails via Resend
└── crons.ts             # Scheduled jobs (clustering, digests, pre-warm, drive sync)
lib/
├── rag/                 # RAG pipeline utilities
│   ├── chunker.ts       # Document splitting with RecursiveCharacterTextSplitter
│   ├── embeddings.ts    # Qwen3 via OpenRouter
│   ├── retriever.ts     # Vector search + re-ranking
│   ├── model-fallback.ts # Per-role model fallback chains
│   ├── sanitize.ts      # Deterministic answer-style sanitizer (streaming-safe)
│   └── prompt.ts        # System prompt templates
├── drive-sync/          # Drive delta engine + client interface (+ mock)
├── model-caps.ts        # Per-model sampling-params support (samplingParams)
├── chat-errors.ts       # Student-facing chat error copy (client banner)
├── utils.ts
└── constants.ts
components/
├── chat/                # Chat UI components (chat-markdown.tsx is the answer renderer)
├── admin/               # Admin dashboard components
├── ui/                  # shadcn/ui components
└── providers.tsx        # Clerk + Convex + Theme providers
```

## Key Commands

```bash
npm run dev              # Start Next.js + Convex dev servers
npx next dev --turbopack -p <port>  # Next alone; MUST pass --turbopack: webpack dev breaks pdfjs-dist v5 ("Object.defineProperty called on non-object"), which error-boundaries every chat page
npx convex dev           # Convex dev server (runs alongside Next.js)
npx convex deploy        # Deploy Convex to production
npm run build            # Production build
npm run lint             # ESLint
npm run typecheck        # TypeScript strict check
npm test                 # Vitest unit tests (chat markdown/XSS, chat errors, model caps, drive sync)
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

- All routes require Clerk auth — students and admins alike must sign in
- Sign-in is Google SSO only (no email/password) — simplifies the flow and matches NYU SSO
- Sign-in is restricted to `@nyu.edu` emails. Enforced in `middleware.ts` (revokes the session and redirects to `/sign-in?error=email_domain` if the primary email's domain doesn't match) and should also be configured in Clerk Dashboard → Restrictions → Allowlist as the primary gate
- Public routes that bypass auth: `/sign-in(.*)`, `/sso-callback(.*)`, `/api/health`
- Admin routes (`/admin/*`) additionally require `publicMetadata.role === "admin"` (or `"superadmin"`)
- Streaming uses Vercel AI SDK Route Handlers (`/api/chat`), NOT Server Actions
- Chat history persistence via Convex, streaming via AI SDK (hybrid pattern)
- Every chunk stores `courseId` for future multi-course support
- Every message stores `metadata` (model, promptVersion, tokens, latency)
- Vector search happens in Convex actions (not queries/mutations)
- Temperature 0 for all RAG responses on models that still accept it - newer Anthropic models (Sonnet 5, Opus 4.7+, Opus 5, Fable) reject sampling params with a 400, so generateText/streamText calls must spread `samplingParams(modelId)` from `lib/model-caps.ts` instead of hardcoding `temperature`
- Those same models reason adaptively BY DEFAULT and can spend the entire `maxOutputTokens` budget on a thinking block, emitting zero answer text - every generateText/streamText call also spreads `reasoningParams(modelId)` (same file) to disable thinking; the answer path's trust mechanism is citation verification, not reasoning
- `/api/chat` error bodies are student-facing: always `{ error: "<friendly copy>" }` - the client renders that string verbatim in the chat error banner (`lib/chat-errors.ts`); never leak internal error messages into it
- Assistant messages render via Streamdown (`components/chat/chat-markdown.tsx`): GFM + KaTeX math + shiki highlighting + mermaid diagrams, sanitized by default (rehype-sanitize + rehype-harden); typography rhythm comes from the `.answer-md` block in `app/globals.css`
- Answer style is enforced twice: the voice/format contract in `lib/rag/prompt.ts` steers the model, and the deterministic sanitizer in `lib/rag/sanitize.ts` guarantees the hard bans on every path (streaming, buffered, cached, review, pre-warm). Its streaming form is chunk-independent - never emit answer text around it.
- When changing answer style or prompts, bump `PROMPT_VERSION` in `lib/constants.ts`: semanticCache entries are stamped with it and a mismatch reads as a miss, so old-style cached answers retire organically without a cache wipe.
- All dates stored as Unix timestamps (number), not Date objects

## Design System

- Primary: NYU Violet `#57068C`
- Primary light: `#EDE9FE`
- Neutrals are violet-tinted (border `#E5E1EA`, text `#1A1523`/`#6B6478`)
- Font: DM Sans (mono: DM Mono), 16px base, 1.6 line-height
- Tokens live in `app/globals.css`; components use tokens/Tailwind palette utilities, never raw hex
- Dark mode is real: `.dark` token block in `app/globals.css` (violet-tinted dark neutrals), toggle in the TopBar, `color-scheme` set per theme. Semantic tokens flip; the purple shell (`bg-sidebar`, `bg-nyu-violet`) stays violet in both themes. Pair `bg-primary` with `text-primary-foreground` (primary is a light violet in dark). Inline style color maps use CSS `light-dark()`.
- Chart styling comes only from `components/admin/chart-theme.tsx` (violet categorical ramp + shared axis/tooltip). Numerals render in `foreground`; color is reserved for semantic deltas/status.
- Mobile-first responsive design; below `lg` navigation is the sheet drawer in the top bar, below `md` sources render as a bottom sheet
- Mascot: none, by product decision (Jul 2026) after two rejected candidate rounds. "Eggbert" stays in copy only; avatar slots use the flat monogram `components/ui/assistant-badge.tsx`. Do not reintroduce a character graphic without an explicit decision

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
- Continuous Drive folder sync (cron delta polling, atomic chunk swap, mass-deletion rail, drive-managed docs): `docs/DRIVE_SYNC.md`. Pure delta engine + mock live in `lib/drive-sync/` with `npm test` (vitest) coverage; the sync action is `convex/driveSync.ts`. Needs `GOOGLE_SERVICE_ACCOUNT_JSON` on the Convex deployment.

## Testing & Verification

- After making changes, always run `npm run typecheck && npm run lint`
- Test RAG pipeline changes end-to-end through the chat UI (`npm run dev`); `search:testSearch` embeds a query server-side for a quick retrieval spot-check (`npx convex run search:testSearch --args '{"query": "lab deadline", "courseId": "<id>"}'`)
- Verify Convex schema changes compile: `npx convex dev --once`
- Retrieval-quality changes are gated by the eval harness: POST `/api/eval/run` with header `x-eval-secret: $EVAL_SECRET` (goldens + runs live in Convex; results at `/admin/eval`). Run before AND after, compare recall/MRR/faithfulness.
- Headless server-to-server routes (`/api/eval/run`, `/api/prewarm`) authenticate with `EVAL_SECRET`; the Convex crons that call them need `APP_ORIGIN` and `EVAL_SECRET` set on the Convex deployment (`npx convex env`).
- Latency evidence lives on each assistant message: `metadata.latencyMs` (retrieval→generation→verification) and `metadata.ttftMs` (first streamed token, streaming path only).

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
