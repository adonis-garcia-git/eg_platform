# Claude Code Prompts — EG Q&A Platform

## How to Use This File

Each prompt below is designed for a specific phase of development. The workflow for each session:

1. **Start in Plan Mode** (`/plan` or Shift+Tab to toggle) — paste the PLAN prompt
2. **Review the plan** Claude generates, adjust if needed
3. **Switch to Agent Mode** — paste the BUILD prompt (or tell Claude to execute the plan)
4. **For complex phases**, use the AGENT TEAM prompt instead of the BUILD prompt

> **Key principle**: Teammates don't inherit the lead's conversation history. Every agent team prompt below includes ALL context each teammate needs.

---

## SESSION 1: Project Scaffolding + Convex + Clerk

### PLAN Prompt
```
Read CLAUDE.md, docs/PROJECT_SPEC.md, and docs/SCHEMA.md. Then create a detailed plan for setting up the project foundation:

1. Initialize a Next.js project with TypeScript, Tailwind CSS, and App Router
2. Install all dependencies listed in docs/PROJECT_SPEC.md
3. Initialize Convex and deploy the complete schema from docs/SCHEMA.md
4. Set up Clerk with Convex integration (ClerkProvider wrapping ConvexProviderWithClerk)
5. Create the route group structure: (student), (admin), (auth)
6. Create a providers.tsx wrapper component
7. Set up middleware.ts for Clerk auth protecting (admin) routes
8. Create basic layouts for student and admin route groups
9. Add the design system colors from docs/UI_SPEC.md to tailwind config
10. Load Inter font via next/font/google
11. Create a basic health check — the student page shows "EG Q&A Platform" and the admin page requires sign-in

Do NOT implement yet. Only produce the plan with file paths and implementation order.
```

### BUILD Prompt
```
Execute the plan. Read CLAUDE.md for code style rules. Key requirements:
- Use `export const runtime = 'edge'` on the chat route placeholder
- Clerk middleware should protect all /admin/* routes
- Student routes should be completely public (no auth)
- The ConvexProviderWithClerk setup must use Clerk's useAuth hook
- Install shadcn/ui CLI and initialize it with the NYU color palette from docs/UI_SPEC.md
- Create the basic shadcn components we'll need: button, input, textarea, card, badge, dialog, dropdown-menu, sheet, skeleton, tooltip, scroll-area, separator, avatar
- Verify everything works: run typecheck, lint, and start the dev server
```

---

## SESSION 2: Document Ingestion Pipeline

### PLAN Prompt
```
Read CLAUDE.md, docs/SCHEMA.md, docs/RAG_PIPELINE.md (Section 1: Document Ingestion). Plan the complete document upload and processing pipeline:

1. Admin document upload page with drag-and-drop UI
2. Convex file storage upload flow (generateUploadUrl → upload → save storageId)
3. Document parsing: PDF (pdf-parse), DOCX (mammoth), TXT (direct read)
4. Chunking with RecursiveCharacterTextSplitter (1000 chars, 150 overlap)
5. Embedding generation via Qwen3 on OpenRouter (OpenAI-compatible API, 1536 dims)
6. Storing chunks with embeddings in the chunks table
7. Document status tracking (uploading → processing → ready/error)
8. Document listing table for admin with status badges

The processing pipeline should run as a Convex action (10-min timeout) triggered after file upload.
Consider: batch embedding calls (not one per chunk), error handling at each step, progress tracking.
```

### AGENT TEAM Prompt
```
Create an agent team with 3 teammates to build the document ingestion pipeline.

Context for all teammates — this is a Next.js 15 + Convex + Clerk project. Read CLAUDE.md for code style and project structure. Read docs/SCHEMA.md for the database schema. Read docs/RAG_PIPELINE.md for the RAG pipeline architecture.

Teammate "backend" — Own all Convex functions:
- convex/documents.ts: mutations for createDocument, updateDocumentStatus, deleteDocument; queries for listDocuments, getDocument
- convex/chunks.ts: mutations for storeChunks, deleteChunksByDocument; a test query for verifying storage
- convex/ingest.ts: the main processing action — accepts a documentId, downloads the file from Convex storage, parses it based on file type, chunks it, generates embeddings via OpenRouter API, stores chunks, updates document status. Handle errors gracefully and set status to "error" with errorMessage on failure.
- Use batch embedding (send up to 20 chunks per API call to OpenRouter)
- The embeddings integration should use the OpenAI-compatible API at https://openrouter.ai/api/v1 with model "qwen/qwen3-embedding-8b" and 1536 dimensions

Teammate "frontend" — Own the admin documents page:
- app/(admin)/documents/page.tsx: the document management interface
- components/admin/DocumentUpload.tsx: drag-and-drop upload zone using Convex's upload flow
- components/admin/DocumentTable.tsx: table listing all documents with columns [Title, Category, Status, Chunks, Uploaded By, Date, Actions]
- Status should show as colored badges (green Ready, yellow Processing, red Error)
- Delete button with confirmation dialog
- Category selector dropdown on each document (syllabus, lab, homework, policy, other)
- Use shadcn/ui components: Card, Table, Badge, Button, Dialog, DropdownMenu, Input

Teammate "integration" — Own the glue and verification:
- Create lib/rag/embeddings.ts: reusable embedding utility wrapping OpenRouter/Qwen3
- Create lib/rag/chunker.ts: document parsing + chunking utility
- Write a test script that uploads a sample PDF, triggers processing, and verifies chunks are stored with correct embeddings
- Ensure the Convex action properly chains: parse → chunk → embed → store → update status
- Verify error handling: what happens if OpenRouter is down? If parsing fails?

Coordinate: backend teammate should share the Convex function signatures with frontend teammate so the upload UI can call the right mutations.
```

---

## SESSION 3: Core RAG Chat Interface

### PLAN Prompt
```
Read CLAUDE.md, docs/RAG_PIPELINE.md (Sections 2-5), docs/PROMPTS.md, and docs/UI_SPEC.md (Student Chat Interface section). Plan the complete RAG chat system:

1. Convex action for RAG retrieval: embed query → vector search → return top chunks with scores
2. /api/chat Route Handler using Vercel AI SDK streamText with Anthropic provider
3. System prompt assembly using templates from docs/PROMPTS.md with confidence-based notes
4. Student chat page with useChat hook
5. Message rendering: markdown, inline citations [1][2][3], source cards
6. Streaming UX: thinking indicator, typing cursor, smooth token appearance
7. Empty state with conversation starters
8. Confidence indicator display (medium/low warnings)
9. Input bar with auto-grow, send button, disclaimer text

Key decisions:
- Use Edge runtime on the route handler to avoid Vercel timeout
- The route handler calls a Convex action for retrieval, then streams from Claude
- Citations should be structured: Claude returns them in a parseable format, the frontend renders them as interactive elements
```

### AGENT TEAM Prompt
```
Create an agent team with 3 teammates to build the RAG chat system.

Context for all teammates — Read CLAUDE.md for project structure and code style.

Teammate "rag-backend" — Own the retrieval pipeline and API route:
- convex/chunks.ts: add a retrieveChunks action that takes a query string and courseId, embeds the query via lib/rag/embeddings.ts, runs vector search with limit 10, loads full chunk documents, returns them sorted by score with document metadata
- lib/rag/retriever.ts: orchestrates retrieval — calls Convex action, formats results
- lib/rag/prompt.ts: system prompt builder using templates from docs/PROMPTS.md — takes chunks array and confidence score, returns assembled system prompt string
- app/api/chat/route.ts: POST handler using Vercel AI SDK streamText with @ai-sdk/anthropic. Must: use Edge runtime, accept {messages, courseId, conversationId} in body, call retrieval, build system prompt, stream response, save completed message to Convex in onFinish callback. Read docs/RAG_PIPELINE.md Section 6 for the exact pattern.
- Temperature must be 0. MaxTokens 1000.

Teammate "chat-ui" — Own the student chat interface:
- Read docs/UI_SPEC.md Student Chat Interface section for full design spec
- app/(student)/page.tsx: the main chat page
- components/chat/ChatMessages.tsx: message list with scroll, user messages right-aligned (violet), AI messages left-aligned
- components/chat/ChatInput.tsx: auto-growing textarea with send button, Enter to send, Shift+Enter newline, disabled when streaming
- components/chat/AIMessage.tsx: renders markdown via react-markdown + remark-gfm, parses citation numbers [1][2][3] and renders them as teal superscript spans
- components/chat/SourceCards.tsx: horizontal scrollable row of source cards below AI messages showing document title + page + score
- components/chat/ConversationStarters.tsx: 4-6 pill buttons with sample questions
- components/chat/ConfidenceIndicator.tsx: shows warning banner for medium/low confidence
- components/chat/StreamingIndicator.tsx: thinking dots animation, typing cursor
- Use the useChat hook from @ai-sdk/react. Pass courseId and conversationId as body params.
- Add the disclaimer text below the input bar
- NYU Violet (#57068C) for user bubbles, #F8F7FA for AI bubbles, #00B8A2 for citations

Teammate "chat-integration" — Own the glue between UI and backend:
- Wire up the useChat hook to /api/chat with proper body params
- Implement citation parsing: detect [1], [2] patterns in AI response text and map them to source chunks
- Create a SourceViewerModal component that opens when clicking a citation — shows the full chunk text with the relevant passage highlighted
- Handle error states: network errors, rate limiting, streaming failures
- Handle empty state → starters → first message flow
- Verify end-to-end: type a question → see streaming response with citations → click citation → see source
```

---

## SESSION 4: Conversation Persistence + Feedback

### PLAN Prompt
```
Read CLAUDE.md and docs/SCHEMA.md (conversations, messages, feedback tables). Plan:

1. Session ID generation (nanoid) stored in browser — no login required for students
2. Conversation CRUD: create on first message, update title, list by session
3. Message persistence: save user messages before streaming, save AI messages in onFinish
4. Conversation history sidebar on desktop (collapsible)
5. Chat URL routing: /chat/[conversationId] for specific conversations
6. Thumbs up/down feedback component on every AI message
7. Optional comment field on thumbs down
8. Auto-generated conversation titles (first user message → Claude generates title)
9. "New Chat" button that creates fresh conversation
```

### BUILD Prompt
```
Execute the plan. Key implementation details:

- convex/messages.ts: mutations for saveUserMessage, saveAssistantMessage; query for getMessagesByConversation (sorted by createdAt)
- convex/conversations.ts: mutations for createConversation, updateTitle; queries for getConversation, listBySession (newest first)
- convex/feedback.ts: mutation for submitFeedback; query for getFeedbackByMessage
- The session ID should be generated once with nanoid(21) and stored in localStorage. Check for existing session on mount.
- Update /api/chat route to: create conversation if new, save user message before streaming, save AI message with full metadata in onFinish
- Conversation sidebar: components/chat/ConversationSidebar.tsx — shows list of past conversations for this session, clicking one navigates to /chat/[id]
- Feedback component: components/chat/FeedbackButtons.tsx — thumbs up/down below each AI message, animated fill on click, optional comment textarea appears on thumbs down
- Title generation: after first AI response, call Claude with the title generation prompt from docs/PROMPTS.md
- Ensure the useChat hook properly loads existing messages when navigating to /chat/[id]
- Run typecheck and lint after all changes
```

---

## SESSION 5: Admin Dashboard

### PLAN Prompt
```
Read CLAUDE.md, docs/ADMIN_DASHBOARD.md, and docs/UI_SPEC.md (Admin Dashboard section). Plan the complete admin analytics dashboard:

1. Overview page with 4 KPI cards, query volume chart, topic distribution
2. Documents page (already built in Session 2 — verify and polish)
3. Questions page with clustered query table and drill-down
4. Unanswered questions queue
5. Date range filtering
6. CSV export
7. Real-time updates via Convex subscriptions

All charts use Recharts. All data comes from Convex queries that aggregate from messages, feedback, and queryClusters tables.
```

### AGENT TEAM Prompt
```
Create an agent team with 3 teammates to build the admin dashboard.

Context for all teammates — Read CLAUDE.md, docs/ADMIN_DASHBOARD.md, and docs/UI_SPEC.md (Admin Dashboard section).

Teammate "analytics-backend" — Own all Convex analytics queries:
- convex/analytics.ts: queries for:
  - getOverviewStats(courseId, dateRange): returns totalQueries, uniqueSessions, answerRate, avgConfidence, with % change from prior period
  - getQueryVolume(courseId, dateRange, granularity): returns time-series data [{date, answered, unanswered}] for the area chart
  - getTopClusters(courseId, limit): returns top N query clusters by count
  - getUnansweredQuestions(courseId, limit): returns clusters sorted by unansweredCount desc
  - getTopicDistribution(courseId): returns [{label, count}] for donut chart
  - getClusterDetail(clusterId): returns cluster info + sample queries + sample responses + feedback stats
- All queries should accept a dateRange object {start: number, end: number} and filter accordingly
- Use Convex indexes efficiently — never scan full tables

Teammate "dashboard-ui" — Own all admin page components:
- app/(admin)/layout.tsx: sidebar navigation with icons (📊 Overview, 📁 Documents, ❓ Questions, ⚙️ Settings)
- app/(admin)/dashboard/page.tsx: overview page layout
- components/admin/KPICard.tsx: stat card with title, value, trend indicator (↑↓ with color)
- components/admin/QueryVolumeChart.tsx: Recharts AreaChart with answered (teal) vs unanswered (magenta) areas
- components/admin/TopicDistribution.tsx: Recharts PieChart/donut with labels
- components/admin/TrendingQuestions.tsx: list with spark bars showing relative frequency
- components/admin/UnansweredQueue.tsx: table [Question, Times Asked, Avg Confidence, Last Asked, Action buttons]
- components/admin/DateRangePicker.tsx: preset buttons (7d, 30d, 90d) + custom date picker
- app/(admin)/questions/page.tsx: filterable cluster table with expandable rows
- components/admin/ClusterTable.tsx: table with columns [Topic, Queries, Answered %, Confidence, Trend]
- components/admin/ClusterDetail.tsx: expanded view showing sample queries and responses
- components/admin/CSVExport.tsx: button that generates and downloads CSV
- All components use shadcn/ui + Recharts. Follow the color system from docs/UI_SPEC.md.

Teammate "dashboard-integration" — Wire everything together:
- Connect all dashboard components to Convex queries using useQuery hooks
- Implement date range state management (React state, passed to all queries)
- Build the CSV export logic (convert query results to CSV blob, trigger download)
- Add loading skeletons for every async component using shadcn Skeleton
- Add empty states for when there's no data yet ("No queries yet — students haven't started using the platform")
- Verify real-time updates: open dashboard in one tab, submit a query in another, confirm dashboard updates
- Ensure admin layout is responsive (sidebar collapses to hamburger on mobile)
```

---

## SESSION 6: Advanced RAG + Polish

### PLAN Prompt
```
Read CLAUDE.md, docs/RAG_PIPELINE.md (all sections), and docs/UI_SPEC.md. Plan advanced RAG features and UI polish:

1. Re-ranking: after vector search returns top 10, use Claude to re-rank to top 5
2. Multi-query expansion: when top similarity < 0.75, generate 3 query variations, search each, merge via RRF
3. Semantic caching: check cache before retrieval, store responses after generation, invalidate on doc changes
4. Cache invalidation trigger when documents are uploaded/deleted
5. Rate limiting: 50 queries per session per day (tracked in Convex)
6. Follow-up question suggestions: Claude generates 2-3 after each response
7. History-aware retrieval: reformulate queries using chat context for multi-turn
8. Contextual RAG: generate context summaries for chunks during ingestion
9. Dark mode with prefers-color-scheme + manual toggle
10. Mobile responsive polish
11. Accessibility audit: keyboard nav, aria labels, contrast, screen reader
12. Error boundaries, loading skeletons everywhere, graceful degradation
```

### BUILD Prompt
```
Execute the plan in this priority order:

FIRST — Re-ranking and multi-query (biggest quality impact):
- Update the retrieval action to: vector search top 10 → call Claude with re-ranking prompt from docs/PROMPTS.md → return top 5
- Add multi-query logic: if best score < 0.75, generate 3 variations, search each, merge by RRF, then re-rank
- These changes are in convex/chunks.ts retrieval action and lib/rag/retriever.ts

SECOND — Semantic caching:
- convex/cache.ts: action to check cache (vector search semanticCache, threshold 0.95), mutations to store and invalidate
- Update /api/chat to check cache first, skip LLM call if hit
- Update document upload/delete to call cache invalidation for the course
- Add 48-hour TTL, clean expired entries via cron

THIRD — Follow-up suggestions and history-aware retrieval:
- Modify the system prompt to ask Claude to include 2-3 follow-up questions in a parseable format at the end of responses
- Parse follow-up suggestions in the frontend and render as clickable chips
- For multi-turn: before retrieval, send chat history to Claude with reformulation prompt, use standalone question for search

FOURTH — Rate limiting:
- Track query count per sessionId per day in a Convex table or in-memory
- Return 429-style error when limit hit, show friendly message in UI

FIFTH — Dark mode + responsive + accessibility:
- Add dark mode CSS variables and toggle button in header
- Test and fix all components at mobile, tablet, desktop breakpoints
- Add aria attributes, keyboard handlers, focus management per docs/UI_SPEC.md accessibility section

Run typecheck and lint after ALL changes.
```

---

## SESSION 7: Production & Monitoring

### PLAN Prompt
```
Read CLAUDE.md, docs/DEPLOYMENT.md, and docs/ADMIN_DASHBOARD.md (Email Digest and Clustering sections). Plan production readiness:

1. Query clustering cron job (nightly via Convex crons)
2. Cluster label generation (LLM-based, batch)
3. Trending detection cron (every 4 hours)
4. Email digests via Resend (daily + weekly cron schedules)
5. Admin settings page (system prompt editor, RAG config sliders, rate limit config)
6. Langfuse integration for LLM observability
7. Sentry integration for error tracking
8. Vercel deployment configuration
9. Final environment variable audit
10. Handoff documentation generation
```

### BUILD Prompt
```
Execute the plan:

1. convex/crons.ts: Set up Convex cron jobs:
   - "cluster_queries" — runs daily at 2am UTC, calls analytics.runClustering action
   - "label_clusters" — runs daily at 3am UTC, calls analytics.labelClusters action (sends top 5 questions per unlabeled cluster to Claude)
   - "detect_trending" — runs every 4 hours, calls analytics.detectTrending action
   - "daily_digest" — runs daily at 1pm UTC (8am EST), calls email.sendDailyDigest action
   - "weekly_digest" — runs Mondays at 1pm UTC, calls email.sendWeeklyDigest action
   - "clean_expired_cache" — runs daily at 4am UTC

2. convex/analytics.ts: Add actions for runClustering, labelClusters, detectTrending per docs/ADMIN_DASHBOARD.md

3. convex/email.ts: Email digest actions using Resend API. Use simple HTML templates (no React Email dependency needed). Include the metrics from docs/ADMIN_DASHBOARD.md digest specs.

4. app/(admin)/settings/page.tsx: Settings page with:
   - System prompt textarea (saves to course settings)
   - TopK slider (1-20, default 8)
   - Similarity threshold slider (0.5-1.0, default 0.7)
   - Rate limit number input
   - "Clear Cache" button with confirmation
   - "Re-embed All Documents" button with confirmation and progress

5. Monitoring setup:
   - Install @sentry/nextjs, configure for frontend + API routes
   - Add Langfuse callback to the LLM calls in /api/chat (langfuse npm package, wrap streamText call)

6. Create these handoff docs in the repo root:
   - README.md with project overview, quick start, architecture diagram (mermaid)
   - ARCHITECTURE.md with system diagram and data flow
   - RUNBOOK.md with common operations

7. Verify everything compiles, runs locally, and is ready for Vercel deployment.
```

---

## FUTURE ENHANCEMENT PROMPTS

### Multi-Course Support
```
Read CLAUDE.md and docs/SCHEMA.md. The schema already has courseId on every table. Implement multi-course support:

1. Course selector in admin sidebar (dropdown of courses they have access to)
2. Course creation page in admin settings (create new course, set name/code/semester)
3. Student landing page shows a course selector if multiple courses exist
4. All queries, documents, and analytics are scoped to the selected course
5. The URL should include courseId: /course/[courseId]/chat, /admin/course/[courseId]/dashboard
6. Ensure all Convex queries filter by courseId
7. Each course can have its own system prompt and RAG config
```

### Brightspace LTI Integration
```
Research and implement Brightspace LTI 1.3 integration so the platform can be embedded directly in the NYU Brightspace course shell. Steps:

1. Implement LTI 1.3 launch endpoint (/api/lti/launch) that validates the JWT from Brightspace
2. Extract user role (student vs instructor) from LTI claims
3. Auto-create or match user based on LTI email claim
4. Embed the chat interface in an iframe-friendly layout (no external nav, clean embedding)
5. Provide documentation for the Brightspace admin to add as an External Learning Tool
```

### Voice Input
```
Add voice input to the student chat interface using the Web Speech API:

1. Add a microphone button next to the send button in ChatInput
2. On click: start speech recognition (webkitSpeechRecognition / SpeechRecognition)
3. Show recording indicator (pulsing red dot) while listening
4. On speech end: populate the textarea with the transcript
5. Student can edit before sending or send immediately
6. Handle browser compatibility: show mic button only if API is available
7. Add appropriate aria labels and keyboard shortcuts (Ctrl+M to toggle mic)
```

### Source Document Viewer
```
Build a full document viewer component that shows the original source document with the cited passage highlighted:

1. When a student clicks a citation or source card, open a modal/drawer
2. Load the original document content (stored in Convex file storage)
3. For PDFs: use react-pdf to render the actual page, highlight the cited text range
4. For text documents: show the full document with the relevant chunk highlighted in yellow
5. Include document metadata: title, upload date, category
6. Add a "View Full Document" option that opens/downloads the original file
7. Navigation: previous/next citation buttons if multiple citations in the response
```

### A/B Testing Prompts
```
Implement A/B testing for system prompts using Langfuse experiments:

1. Define 2-3 prompt variants in the admin settings (each with a name and full prompt text)
2. On each query, randomly assign a variant (store in message metadata as promptVersion)
3. Track per-variant metrics: answer rate, confidence scores, positive feedback rate
4. Display comparison charts in admin dashboard: variant A vs B performance over time
5. Allow admin to "promote" a winning variant as the default
6. Use Langfuse's experiment tracking to log each variant's traces
```

### Socratic Mode
```
Add a "Socratic Mode" toggle that changes how the AI responds:

Instead of directly answering, Socratic mode guides students to find the answer themselves:
1. Add a toggle in admin course settings: "Enable Socratic Mode for conceptual questions"
2. Create a separate system prompt for Socratic mode that instructs Claude to:
   - Ask guiding questions instead of giving direct answers
   - Provide hints that point toward the relevant course material
   - Only reveal the full answer after 2-3 exchanges or if the student explicitly asks
3. Classify queries: factual/logistical questions ("when is the deadline?") always get direct answers; conceptual questions ("how does thermodynamics work?") use Socratic mode when enabled
4. The student should see a subtle indicator when Socratic mode is active
5. They should be able to click "Just tell me the answer" to override
```

### Email Notifications for Students
```
Allow students to optionally subscribe to notifications:

1. Add an optional email field in the chat interface (not required)
2. When a student submits a question that can't be answered, offer: "Want to be notified when we add information about this?"
3. Store notification preferences in a new notifications table
4. When an admin uploads a document that matches unanswered question clusters, trigger an email to subscribed students: "We've added new materials that might answer your question about [topic]"
5. Include an unsubscribe link in every email
6. Use Resend for delivery
```

---

## TIPS FOR EFFECTIVE CLAUDE CODE SESSIONS

1. **Always start in Plan Mode** for anything touching more than 2-3 files
2. **Use agent teams when work is parallelizable** (frontend + backend + integration)
3. **Don't use agent teams for sequential work** — single session is more efficient
4. **Clear context between sessions** (`/clear`) to avoid degradation
5. **Keep the CLAUDE.md concise** — it's loaded every session, every line competes for attention
6. **Use progressive disclosure** — docs/ files are read only when referenced
7. **Run typecheck + lint after every session** — catch issues immediately
8. **Commit after each session** — clean git history, easy rollback
9. **If Claude gets confused**, point it to the specific docs/ file with the relevant spec
10. **For debugging**, have Claude read the Convex dashboard logs or Langfuse traces
