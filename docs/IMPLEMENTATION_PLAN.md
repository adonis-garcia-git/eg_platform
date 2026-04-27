# EG Platform — Full Implementation Plan (Fix-Everything Edition)

## Context

The NYU Tandon EG 1003 Q&A platform has a working RAG core (upload → chunk → contextual summary → Qwen3 embed → Convex vector search → multi-query expansion + RRF + Haiku rerank → Sonnet streaming with citations). The deadline is close. This plan converts every BROKEN / RISKY / MISSING item from the audit into concrete, sequenced implementation steps, ending with the generation of a separate user-facing runbook (`USER_SETUP_GUIDE.md`) covering every action the admin must perform outside the code.

The intent is: after this plan is executed, the application is fully functional, locked down, and self-serve from the admin's perspective — no developer is required to operate it.

---

## Critical files (touched by this plan)

- `app/api/chat/route.ts` — runtime, auth, configurable rate limit, env validation
- `app/api/health/route.ts` — **new** (health check)
- `convex/documents.ts` — admin auth checks, `retryProcessing` mutation
- `convex/ingest.ts` — model IDs from constants, store extracted text preview
- `convex/chunks.ts` — confirm internal mutations are not publicly callable
- `convex/messages.ts` — confirm `send` cannot be abused without auth/rate-limit
- `convex/courses.ts` — `ensureDefaultCourse` mutation for in-app initialization; settings updaters
- `convex/seed.ts` — keep as fallback; no longer the only path
- `convex/schema.ts` — add `extractedTextPreview` on `documents`
- `lib/constants.ts` — central model IDs, thresholds, fallback phrase
- `lib/rag/retriever.ts` — read thresholds from constants
- `lib/env.ts` — **new** (typed env validation, used at boot)
- `app/admin/layout.tsx` — health dot, "no course" empty state with init button
- `app/admin/documents/page.tsx` — Retry button, extracted-text preview drawer
- `app/admin/settings/page.tsx` — wire to course settings (or scaffold if stub)
- `app/admin/test-retrieval/page.tsx` — **new** (retrieval playground)
- `app/admin/dashboard/page.tsx` — analytics widgets
- `convex/analytics.ts` — top queries, fallback rate, doc-usage queries
- `middleware.ts` — confirm coverage; add origin check for `/api/chat`
- `RUNBOOK.md` — operational notes (developer-facing)
- `USER_SETUP_GUIDE.md` — **new, generated last** (admin-facing, no code)

---

## Phase 0 — Pre-flight (10 min, no code)

0.1 Confirm the user has populated Convex + Vercel env vars listed in `.env.example`. If not, postpone; nothing else can be tested.
0.2 Run `npm run typecheck && npm run lint` to capture baseline state before edits.
0.3 Create a working branch: `git checkout -b fix/production-hardening`.

---

## Phase 1 — Centralize configuration (30 min)

Goal: kill all hard-coded model IDs and magic numbers so future model retirements don't silently break prod.

1.1 Create `lib/constants.ts` (or extend if it exists) with:
- `EMBEDDING_MODEL = "qwen/qwen3-embedding-8b"`
- `EMBEDDING_DIMENSIONS = 1536`
- `LLM_ANSWER_MODEL = "claude-sonnet-4-5-20250414"`
- `LLM_UTILITY_MODEL = "claude-haiku-4-5-20251001"` (used by reformulation, rerank, context summary)
- `RETRIEVAL_TOP_K = 8`
- `RERANK_TOP_K = 4`
- `LOW_SCORE_THRESHOLD = 0.75`
- `DEFAULT_MAX_QUERIES_PER_DAY = 50`
- `FALLBACK_PHRASE = "I couldn't find this in the course materials"`

1.2 Replace inlined constants in:
- `app/api/chat/route.ts:25, 50, 104, 240, 319`
- `convex/ingest.ts:11–15, 115`
- `lib/rag/retriever.ts` (thresholds + model IDs in expansion + rerank calls)
- `lib/rag/prompt.ts` (re-export `FALLBACK_PHRASE` from constants)

1.3 Create `lib/env.ts` exporting a typed, validated env object (Zod). Required at module load: `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`. On missing var: throw with the exact var name.

1.4 Import `lib/env.ts` from `app/layout.tsx` and from `app/api/chat/route.ts` so misconfiguration fails fast and loud.

---

## Phase 2 — Lock down auth on server endpoints (45 min)

2.1 `convex/documents.ts` — every public mutation (`create`, `remove`, `update`, `generateUploadUrl`, future `retryProcessing`) must:
- Call `await ctx.auth.getUserIdentity()`.
- Look up the user in `users` table by `tokenIdentifier`/`clerkId`.
- Reject with `ConvexError("Forbidden")` unless `user.role === "admin"`.

2.2 `convex/chunks.ts` — confirm all mutations are `internalMutation`. Any public ones must be made internal or admin-gated.

2.3 `convex/messages.ts` — `send` should accept a server-trusted shape only; ensure rate-limit logic also runs server-side (don't trust client `sessionId` alone — bind to IP via `request.headers` if possible, or sign sessionId in a cookie).

2.4 `app/api/chat/route.ts`:
- Add an Origin/Referer check: reject if not from configured `APP_ORIGIN`.
- Read `MAX_QUERIES_PER_DAY` from the course record (`courses.maxQueriesPerDay`), falling back to `DEFAULT_MAX_QUERIES_PER_DAY`.
- If a Clerk session is present, attach `userId` to the message metadata for analytics.

2.5 `middleware.ts` — confirm `/api/chat` is not bypassed; add it to the matcher only for the origin guard, not for hard auth (chat must remain public to students).

---

## Phase 3 — Move `/api/chat` off Edge runtime (20 min)

3.1 Remove `export const runtime = "edge"` from `app/api/chat/route.ts:22`. Default Node + Fluid Compute is faster for this workload and avoids Edge's quirks with `ConvexHttpClient`, Sentry, and long streams.
3.2 Set `export const maxDuration = 300`.
3.3 Verify `npm run build` still succeeds, no Edge-only APIs are used.

---

## Phase 4 — Document pipeline robustness (1.5 hrs)

4.1 `convex/schema.ts` — add to `documents`:
- `extractedTextPreview: v.optional(v.string())` (first 2000 chars)
- `extractedCharCount: v.optional(v.number())`

4.2 `convex/ingest.ts:processDocument` — after `extractText`, call a new internal mutation `documents.setExtractionPreview` with the first 2000 chars + total length. This lets admins verify extraction succeeded.

4.3 `convex/documents.ts` — add `retryProcessing` mutation (admin-gated):
- Accepts `documentId`.
- Resets status to `processing`, clears `errorMessage`.
- Schedules `internal.ingest.processDocument`.

4.4 Add `convex/chunks.ts:deleteByDocument` call inside `retryProcessing` before re-scheduling, so we never double-store chunks.

4.5 `app/admin/documents/page.tsx`:
- Show status pill, error message inline.
- "Retry" button on rows with `status === "error"`.
- "Preview text" drawer/dialog showing `extractedTextPreview` + `extractedCharCount` + `chunkCount`.
- Delete button (admin-gated) calls `documents.remove` which also calls `chunks.deleteByDocument`.

---

## Phase 5 — In-app course initialization (45 min)

5.1 `convex/courses.ts` — add `ensureDefaultCourse` admin mutation that, if no course exists, creates EG 1003 with the same defaults as `convex/seed.ts`. Idempotent.

5.2 `app/admin/layout.tsx` — query `courses.list`. If empty, render an "Initialize platform" gate (button → calls `ensureDefaultCourse`). Block all other admin pages until a course exists.

5.3 Keep `convex/seed.ts` as a developer fallback but remove the requirement that someone run it.

---

## Phase 6 — Settings UI (1 hr)

6.1 Inspect `app/admin/settings/page.tsx`. If stub, scaffold with shadcn `Form` components.

6.2 Editable per-course fields:
- `maxQueriesPerDay`
- `topK` (RETRIEVAL_TOP_K override)
- `similarityThreshold`
- `systemPromptOverride` (optional textarea)
- `isActive` toggle

6.3 `convex/courses.ts:updateSettings` mutation — admin-gated, validates ranges (e.g., topK 1–20).

6.4 `app/api/chat/route.ts` and `lib/rag/retriever.ts` — read these from the course record on each request (cached in-memory if needed).

---

## Phase 7 — Retrieval test playground (1.5 hrs) — highest-leverage debug tool

7.1 Create `app/admin/test-retrieval/page.tsx`.

7.2 New Convex action `chunks.testSearch` (admin-gated): accepts `{query, courseId}`, returns top-K with score, chunk content, document title, contextSummary. **Does not call the LLM.**

7.3 UI: textarea for query → results table with score, doc title, chunk text, expand for full content. Show retrieval latency and which expansion path fired (single-query vs RRF).

7.4 Optional: a "Run full pipeline" toggle that also returns the rerank results and the final answer — useful for end-to-end debugging without using the public chat endpoint.

---

## Phase 8 — Health endpoint + admin status indicator (30 min)

8.1 `app/api/health/route.ts` — checks:
- Convex reachable (`new ConvexHttpClient(...).query(api.courses.list, {})`)
- Anthropic reachable (`HEAD /v1/messages` or a tiny `messages` ping)
- OpenRouter reachable (small embeddings call with 1 token)
Return `{convex, anthropic, openrouter, ok}` as JSON. Cache 30s.

8.2 `app/admin/layout.tsx` — small green/red dot in header, polls `/api/health` every 60s. Tooltip shows which dependency is red.

---

## Phase 9 — Analytics dashboard (2 hrs)

9.1 `convex/analytics.ts` — queries (admin-gated):
- `topQueries` — group `messages.role==="user"` by normalized text, count, last asked.
- `fallbackRate` — % of assistant messages whose `metadata.usedFallback === true` (set this flag in `route.ts` when fallback phrase is detected).
- `documentUsage` — count of message `sources` referencing each document.
- `feedbackSummary` — thumbs up vs down counts, recent thumbs-down with the question.
- `dailyVolume` — message count by day (last 30).

9.2 `app/admin/dashboard/page.tsx` — Recharts cards: daily volume, fallback rate trend, top queries list, doc-usage bar chart, recent thumbs-down feedback. Use shadcn `Card` + Recharts (already in stack).

9.3 `app/api/chat/route.ts` — set `metadata.usedFallback = true` whenever the assistant text contains `FALLBACK_PHRASE`.

---

## Phase 10 — Final QA pass (45 min)

10.1 `npm run typecheck && npm run lint` — must be clean.
10.2 `npx convex dev --once` — schema migrates without manual intervention.
10.3 Manual end-to-end smoke (in browser, no terminal):
- Sign in → set admin role in Clerk → click "Initialize platform" → upload a real PDF → verify `ready` + non-zero chunkCount → preview extracted text → ask question on `/` → confirm citations + sources → thumbs-down → verify dashboard shows the feedback → break the OpenRouter key on purpose → confirm health dot turns red and chat returns a graceful error.
10.4 Push branch, open PR, deploy to Vercel preview, repeat smoke against the preview URL.

---

## Phase 11 — Generate `USER_SETUP_GUIDE.md` (30 min)

**This is the last step and is mandatory.** After all code work is complete, create `USER_SETUP_GUIDE.md` at the project root containing every action the admin must perform **outside the code** to make the platform fully operational. Audience: a non-technical course owner. The file must include, in order:

11.1 **Account creation**
- Sign up for Clerk (https://dashboard.clerk.com), Convex (https://dashboard.convex.dev), Anthropic (https://console.anthropic.com), OpenRouter (https://openrouter.ai/keys), Vercel (https://vercel.com), and (optional) Resend, Sentry, Langfuse.

11.2 **Provisioning each key, with exact click paths**
- Clerk: where to find publishable + secret keys; how to configure sign-in URL; how to add the JWT template "convex" (required for Convex auth).
- Convex: how to create a deployment, get `NEXT_PUBLIC_CONVEX_URL` and deploy key.
- Anthropic: create API key, set spend limit.
- OpenRouter: create API key, top up credits, confirm Qwen3-Embedding-8B is enabled on the account.
- (Optional) Resend, Sentry, Langfuse equivalents.

11.3 **Setting env vars in two places**
- Local `.env.local` (for `npm run dev`).
- Vercel Project Settings → Environment Variables (production + preview).
- Convex deployment env (`npx convex env set ANTHROPIC_API_KEY …`, `OPENROUTER_API_KEY …`) — **required**, since ingestion runs in Convex, not in Next.js.

11.4 **First-time deployment**
- `vercel link` and `vercel --prod` (or git-push deploy).
- `npx convex deploy` for production Convex functions.

11.5 **Granting yourself admin**
- Sign up at `/sign-in` on the deployed URL.
- In Clerk dashboard → Users → your user → Edit `publicMetadata` → set `{"role": "admin"}` → save.
- Sign out + back in (forces a fresh JWT).

11.6 **Initializing the course**
- Visit `/admin`. Click "Initialize platform". Confirm course is created.

11.7 **Uploading documents**
- Visit `/admin/documents`. Click Upload. Drag a PDF/DOCX/TXT/MD (≤25 MB). Add title + category. Submit.
- Watch status flip to `ready`. If `error`, click Preview to see what was extracted; click Retry.

11.8 **Testing retrieval before letting students in**
- Visit `/admin/test-retrieval`. Try 5–10 representative student questions. Confirm scores > 0.75 and the right document is the top hit.

11.9 **Tuning settings**
- Visit `/admin/settings`. Adjust `topK`, `similarityThreshold`, `maxQueriesPerDay`, optional system prompt override.

11.10 **Going live**
- Share the root URL with students.
- Bookmark `/admin/dashboard` to monitor volume, fallback rate, thumbs-down.
- Bookmark `/api/health` (or watch the green dot in admin header).

11.11 **Day-2 operations**
- Adding more admins: Clerk dashboard → set their `publicMetadata.role` to `"admin"`.
- Removing/replacing a doc: `/admin/documents` → delete or upload new version.
- After replacing many docs: optionally trigger "Reprocess all documents" from settings (admin-only).
- Monitoring spend: check Anthropic + OpenRouter dashboards weekly. Each maintains its own usage page.
- Rotating keys: update the secret in Convex (`npx convex env set …`) and Vercel env, redeploy.

11.12 **What to do when something breaks**
- Health dot red → click it, see which dependency is down → check the corresponding provider's status page.
- Document stuck in `processing` > 5 minutes → click Retry.
- Students report "I couldn't find this" answers too often → check fallback rate on dashboard, then re-test the failing query in `/admin/test-retrieval`, then either upload missing material or lower `similarityThreshold` slightly.

11.13 **Hand-off section**
- Where the code lives (Vercel project, Convex deployment, GitHub repo).
- How to grant a future developer access (Vercel team invite, Convex team invite, GitHub collaborator).

---

## Verification (end-to-end, after Phase 11)

A non-technical user, given only `USER_SETUP_GUIDE.md`, should be able to:
1. Stand up a fresh deployment from scratch.
2. Become admin.
3. Initialize the course in the browser.
4. Upload documents.
5. Verify retrieval quality.
6. Open chat to students.
7. Diagnose a broken dependency without reading code.

If any step in the guide requires opening a code file or running a command not listed in the guide, the guide is incomplete and Phase 11 must be revised.

---

## Out of scope (explicit non-goals for this push)

- Migrating to a different vector DB or LLM provider.
- Multi-course UI (schema already supports it; UI stays single-course for now).
- Email digests (Resend code exists; not on critical path for the deadline).
- Mobile app, SSO beyond Clerk, fine-grained RBAC beyond admin/student.
