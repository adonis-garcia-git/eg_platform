# Nia Sources & Lookup Workflow

## Priority Sources to Index

Index these at the start of the project. Use the root documentation URL so Nia scrapes all subpages.

### Must-Index (Core Stack)
| Source | URL | Why |
|--------|-----|-----|
| Convex Docs | `docs.convex.dev` | Schema, vector search, actions, mutations, queries, file storage, crons, Clerk integration |
| Next.js Docs | `nextjs.org/docs` | App Router, route handlers, server components, middleware, Edge runtime |
| Vercel AI SDK | `ai-sdk.dev/docs` | streamText, useChat, Anthropic provider, streaming patterns |
| shadcn/ui | `ui.shadcn.com` | Component APIs, installation, theming, Tailwind integration |
| Clerk Docs | `clerk.com/docs` | Next.js integration, Convex integration, RBAC, middleware, publicMetadata |
| Anthropic API | `docs.anthropic.com` | Claude Sonnet API, citations API, structured outputs, streaming |

### Should-Index (RAG & Utilities)
| Source | URL | Why |
|--------|-----|-----|
| LangChain.js | `js.langchain.com/docs` | Text splitters, embeddings, document loaders, retrieval chains |
| OpenRouter API | `openrouter.ai/docs` | Qwen3-Embedding API, OpenAI-compatible endpoint |
| Recharts | `recharts.org/en-US/api` | Chart components for admin dashboard |
| Zod | `zod.dev` | Schema validation for API routes |
| Resend | `resend.com/docs` | Email API for digest cron jobs |

### Index-When-Needed (Specific Tasks)
| Source | URL | When |
|--------|-----|------|
| pdf-parse | `npmjs.com/package/pdf-parse` | Session 2: document parsing |
| mammoth | `npmjs.com/package/mammoth` | Session 2: DOCX parsing |
| react-markdown | `npmjs.com/package/react-markdown` | Session 3: AI message rendering |
| Langfuse | `langfuse.com/docs` | Session 7: LLM observability |
| Sentry Next.js | `docs.sentry.io/platforms/javascript/guides/nextjs` | Session 7: error tracking |
| Convex + Clerk | `docs.convex.dev/auth/clerk` | Session 1: auth setup |
| Convex Vector Search | `docs.convex.dev/search/vector-search` | Session 2-3: retrieval |
| Convex File Storage | `docs.convex.dev/file-storage` | Session 2: uploads |
| Convex Crons | `docs.convex.dev/scheduling/cron-jobs` | Session 7: scheduled jobs |

## Indexed Sources Tracking

Track what's been indexed here. Update after each indexing operation.

| Source | Nia Resource ID | Status | Indexed Date |
|--------|----------------|--------|-------------|
| — | — | — | — |

## Nia Workflow for This Project

### When implementing a Convex feature:
```
1. manage_resource(action='list', query='convex')
2. search the Convex source for the specific API (e.g., "vectorSearch", "file storage upload")
3. nia_read the relevant doc page
4. Implement based on the actual current API
```

### When adding a shadcn/ui component:
```
1. manage_resource(action='list', query='shadcn')
2. search for the component name (e.g., "dialog", "data-table")
3. nia_read the component page for props, usage, and installation command
4. Run the shadcn CLI to add: npx shadcn@latest add [component]
```

### When working with the AI SDK:
```
1. manage_resource(action='list', query='ai-sdk')
2. search for the pattern (e.g., "streamText", "useChat", "onFinish")
3. nia_read to get current API signatures and options
4. Cross-reference with Anthropic docs for provider-specific options
```

### When debugging Convex vector search:
```
1. nia_grep the Convex source for "vectorSearch" or "vectorIndex"
2. nia_read the vector search page for current limits, filter syntax, return format
3. Check if there are known issues or migration notes
```

## Pre-WebFetch Checklist

Before ANY WebFetch or WebSearch call, verify:
- [ ] Ran `manage_resource(action='list', query='...')` for relevant keywords
- [ ] Checked this file for previously indexed sources
- [ ] Confirmed no indexed source covers the information needed
- [ ] For GitHub/npm/PyPI URLs → always index via Nia, don't fetch raw
