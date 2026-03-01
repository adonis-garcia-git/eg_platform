# EG Course Q&A Platform — Full Project Specification

## What This Is
A RAG-powered Q&A platform for NYU Tandon's General Engineering (EG) freshman course. Students ask questions about grading, labs, homework, and course logistics. The platform returns LLM-generated answers grounded in official course documents with inline source citations. An admin dashboard enables document management and surfaces analytics about what students struggle with.

## Who Uses It
- **Students** (primary): ~200 freshmen per semester, anonymous access, no login required
- **Admins** (professor + TAs): Authenticated via Clerk, manage documents and view analytics
- **Future maintainer**: Non-technical staff who inherits the platform after the developer graduates

## Core Dependencies (package.json)

```json
{
  "dependencies": {
    "next": "^15",
    "react": "^19",
    "react-dom": "^19",
    "convex": "latest",
    "@clerk/nextjs": "latest",
    "ai": "latest",
    "@ai-sdk/anthropic": "latest",
    "@ai-sdk/react": "latest",
    "@langchain/core": "latest",
    "@langchain/textsplitters": "latest",
    "@langchain/openai": "latest",
    "pdf-parse": "^1.1.1",
    "mammoth": "^1.8",
    "react-markdown": "^9",
    "remark-gfm": "latest",
    "rehype-highlight": "latest",
    "recharts": "^2",
    "lucide-react": "latest",
    "class-variance-authority": "latest",
    "clsx": "latest",
    "tailwind-merge": "latest",
    "zod": "^3",
    "nanoid": "^5",
    "date-fns": "^4",
    "resend": "latest"
  },
  "devDependencies": {
    "typescript": "^5",
    "@types/react": "^19",
    "@types/node": "^22",
    "tailwindcss": "^4",
    "eslint": "^9",
    "eslint-config-next": "^15",
    "@tailwindcss/typography": "latest"
  }
}
```

## Feature Breakdown by Phase

### Phase 1: Foundation (Sessions 1-2)
- [x] Next.js 15 + TypeScript + Tailwind setup
- [x] Convex project initialization + schema deployment
- [x] Clerk integration (admin auth only, students anonymous)
- [x] Route group structure: `(student)`, `(admin)`, `(auth)`
- [x] Provider wrapper: ClerkProvider → ConvexProviderWithClerk → ThemeProvider
- [x] Admin document upload page (drag-and-drop, Convex file storage)
- [x] Document parsing pipeline (PDF, DOCX, TXT)
- [x] Chunking with RecursiveCharacterTextSplitter (1000 chars, 150 overlap)
- [x] Qwen3 embedding via OpenRouter
- [x] Chunk storage with vectors in Convex

### Phase 2: Core RAG Chat (Session 3)
- [x] `/api/chat` Route Handler with Vercel AI SDK + Edge runtime
- [x] Vector search retrieval in Convex action
- [x] System prompt with grounding rules and confidence-based fallback
- [x] Student chat UI: streaming messages, typing indicator
- [x] Inline citation numbers [1], [2], [3] in AI responses
- [x] Source cards below AI messages (horizontal scroll)
- [x] Conversation starters on empty state
- [x] Confidence indicator (medium/low warnings)
- [x] Persistent disclaimer below input

### Phase 3: Persistence & Feedback (Session 4)
- [x] Conversation persistence in Convex (conversations + messages tables)
- [x] Conversation history sidebar (desktop)
- [x] Session-based tracking (nanoid sessionId in localStorage)
- [x] Message metadata logging (tokens, latency, model, confidence)
- [x] Thumbs up/down feedback on every AI response
- [x] Optional comment on negative feedback
- [x] Auto-generated conversation titles

### Phase 4: Admin Dashboard (Session 5)
- [x] Overview page: 4 KPI cards + query volume chart + topic distribution
- [x] Documents page: table with status badges, drag-and-drop upload
- [x] Questions page: clustered query table with drill-down
- [x] Unanswered questions queue with action buttons
- [x] Date range picker (7d / 30d / 90d)
- [x] CSV export for analytics data
- [x] Real-time updates via Convex subscriptions

### Phase 5: Advanced RAG & Polish (Session 6)
- [x] Re-ranking with Claude (after initial vector search)
- [x] Multi-query expansion for low-confidence queries
- [x] Semantic caching (Convex vector search on cache table, threshold 0.95)
- [x] Cache invalidation on document changes
- [x] Rate limiting (50 queries/session/day)
- [x] Follow-up question suggestions after each response
- [x] History-aware retrieval (query reformulation for multi-turn)
- [x] Contextual RAG (chunk context summaries during ingestion)
- [x] Mobile-responsive design polish
- [x] Dark mode toggle
- [x] Accessibility audit (keyboard nav, screen reader, contrast)
- [x] Error boundaries and graceful error states
- [x] Loading skeletons for all async content

### Phase 6: Production & Monitoring (Session 7)
- [x] Vercel deployment configuration
- [x] Convex production deployment
- [x] Environment variable setup
- [x] Sentry error tracking integration
- [x] Langfuse LLM observability integration
- [x] Query clustering cron job (nightly)
- [x] Cluster label generation via LLM
- [x] Trending query detection
- [x] Email digests via Convex cron + Resend (daily + weekly)
- [x] Admin settings page (system prompt editor, RAG config, rate limits)
- [x] Cost monitoring alerts

### Future Enhancements (v2+)
- [ ] Brightspace LTI integration
- [ ] NYU SSO (Shibboleth/SAML) via Clerk enterprise SSO
- [ ] Multi-course support (course selector in admin, courseId routing)
- [ ] Voice input (Web Speech API)
- [ ] Source document viewer with page-level highlighting
- [ ] A/B testing prompts via Langfuse experiments
- [ ] Student satisfaction surveys (periodic in-app)
- [ ] Notification system for course updates
- [ ] API for integration with other university systems
- [ ] Collaborative features (students confirming answers)
- [ ] Socratic mode toggle (guide reasoning vs direct answers)
- [ ] PPTX parsing support
- [ ] Image/diagram extraction from documents
- [ ] Handoff documentation package
