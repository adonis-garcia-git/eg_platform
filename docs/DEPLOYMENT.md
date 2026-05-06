# Deployment & Handoff

## ⚠️ Pre-production checklist

Items below MUST be flipped from their development values before the platform
is exposed to real students or staff.

- [ ] **Set the director email back to the real account.**
  File: `lib/access.ts` → `DIRECTOR_EMAIL`.
  Currently: `arg9555@nyu.edu` (developer account, used for local testing).
  Production value: `ijp232@nyu.edu` (Director of General Engineering,
  NYU Tandon).
  This constant gates the in-app role-management UI (`/admin/users`) and
  the `users.setRole` Convex action. Anyone whose email matches it is the
  one and only account allowed to promote or demote admins. Forgetting
  this step is a privilege-escalation bug — verify in the diff.

  After flipping the value, in production Convex:
  1. Run `npx convex run users:upsertFromClerk` for the director once she
     has signed in (or wait for the Clerk webhook to fire). The upsert
     auto-coerces her role to `superadmin` because of the email match.
  2. Confirm by visiting `/admin/users` while signed in as the director —
     the row dropdowns appear; while signed in as anyone else, they don't.

- [ ] **Wire the Clerk → Convex webhook** (so user role syncs and director
  auto-promotion happen automatically on first login). See `app/api/webhooks/clerk/route.ts`.
- [ ] **Switch Clerk to a production instance** (dev keys log a warning in
  the browser console).
- [ ] **Confirm `CLERK_JWT_ISSUER_DOMAIN` and `CLERK_SECRET_KEY` are set on
  the production Convex deployment** (`npx convex env list --prod`).

## Environment Variables

```env
# Convex
CONVEX_DEPLOYMENT=           # From `npx convex dev`
NEXT_PUBLIC_CONVEX_URL=      # Convex deployment URL

# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CLERK_WEBHOOK_SECRET=        # For Clerk → Convex user sync webhook

# Anthropic (for Claude Sonnet)
ANTHROPIC_API_KEY=

# OpenRouter (for Qwen3 Embeddings)
OPENROUTER_API_KEY=

# Resend (for email digests)
RESEND_API_KEY=

# App
NEXT_PUBLIC_APP_URL=         # https://eg-qa.vercel.app or custom domain
```

## Vercel Deployment

1. Connect GitHub repo to Vercel
2. Set all environment variables in Vercel dashboard
3. Set build command: `npm run build`
4. Set framework preset: Next.js
5. Deploy

Vercel auto-deploys on every push to `main`. Preview deployments on PRs.

### Vercel Pro Configuration
- Edge runtime on `/api/chat` route (avoids 10s hobby timeout)
- Analytics enabled for performance monitoring
- Speed Insights for Core Web Vitals

## Convex Production Deployment

```bash
npx convex deploy --prod
```

Convex provides separate dev and prod deployments. Use `CONVEX_DEPLOYMENT` env var to switch.

## Monitoring Stack

### Langfuse (LLM Observability)
- Track per-query traces: chunks retrieved, prompt assembled, response, tokens, latency
- Dashboard: P50/P95 latency, cost per query, feedback ratios
- Free tier: 50K observations/month (sufficient for course-scale)

### Sentry (Error Tracking)
- `@sentry/nextjs` for frontend + API route errors
- Alerts: error rate spikes, unhandled exceptions

### Convex Dashboard
- Built-in metrics: function call counts, execution times, storage usage
- Monitor approach to free tier limits

### Alerts to Configure
- Daily API cost exceeds $10
- Error rate > 5% in any 1-hour window
- P95 latency exceeds 10 seconds
- Convex function calls approach tier limit (80% threshold)

## Semester Transition Checklist

When a new semester starts:
1. Create new course record in admin settings
2. Upload new semester's documents
3. Archive old semester's course (set `isActive: false`)
4. Old data retained for analytics comparison
5. Semantic cache auto-clears (new courseId)

## Handoff Documentation to Create

1. **README.md** — Quick start, architecture overview, how to run locally
2. **ARCHITECTURE.md** — System diagram, data flows, tech decisions and rationale
3. **RUNBOOK.md** — Common operations with step-by-step instructions:
   - Adding/removing documents
   - Updating the system prompt
   - Checking system health
   - Diagnosing wrong answers (Langfuse trace → examine chunks → adjust prompt)
   - Emergency: disable chatbot via `isActive` flag
   - Emergency: roll back Vercel deployment
4. **ADMIN_GUIDE.md** — For non-technical users, with screenshots:
   - How to upload documents (drag-and-drop walkthrough)
   - Reading the analytics dashboard
   - Understanding unanswered questions
   - Semester transition steps
5. **ENV_VARS.md** — Every variable, what it does, where to get keys, how to rotate

## Cost Monitoring

Track monthly costs across:
- Anthropic API: ~$100-150/mo at scale (check console.anthropic.com)
- OpenRouter (embeddings): < $5/mo
- Vercel Pro: $20/mo
- Convex: $0 (free tier) or $25/mo (pro)
- Resend: $0 (free tier, 3000 emails/mo)
- Langfuse: $0 (free tier)

Total estimated: $120-200/mo during active semester, $20-45/mo during break
