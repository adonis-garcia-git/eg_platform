# Runbook

Operational procedures for the EG Course Q&A Platform.

## Common Operations

### Adding a Document

1. Navigate to `/admin/documents`
2. Click "Upload Document"
3. Select file (PDF, DOCX, or TXT), enter title and optional category
4. Document will show "Processing" status while being ingested
5. Once "Ready", the document's chunks are available for RAG retrieval
6. Verify by asking a question related to the document content

### Updating the System Prompt

1. Navigate to `/admin/settings`
2. Edit the "System Prompt" textarea
3. Click "Save Settings"
4. Changes take effect immediately for new queries
5. Consider clearing the semantic cache if prompt changes significantly affect response quality

### Clearing the Semantic Cache

1. Navigate to `/admin/settings`
2. Scroll to "Danger Zone"
3. Click "Clear Cache" and confirm the dialog
4. All cached responses are deleted immediately
5. New queries will be processed fresh by the LLM

**When to clear cache:**
- After updating the system prompt
- After uploading/removing documents that change answer quality
- After changing RAG configuration (topK, similarity threshold)

### Re-embedding All Documents

1. Navigate to `/admin/settings`
2. Scroll to "Danger Zone"
3. Click "Re-embed" and confirm the dialog
4. Progress will be shown inline (percentage)
5. The chatbot may give degraded responses during processing

**When to re-embed:**
- After changing the embedding model
- If embeddings appear corrupted or search quality degrades

## Health Checks

### Convex
- Dashboard: [dashboard.convex.dev](https://dashboard.convex.dev)
- Check function logs for errors
- Monitor cron job execution (should run on schedule)
- Check database tables for expected data growth

### Sentry
- Dashboard: Check your Sentry project
- Monitor error rates, especially in the chat route
- Set up alerts for new error types
- Review session replays for client-side errors

### Langfuse
- Dashboard: Check your Langfuse project
- Monitor LLM latency and token usage
- Review traces for unexpected behavior
- Check that `rag-chat` function traces are appearing

## Troubleshooting

### Diagnosing Wrong Answers

1. **Check the query in Langfuse** — review the full trace to see:
   - What chunks were retrieved
   - What the confidence score was
   - What the reformulated query was (for multi-turn)
2. **Test retrieval directly**:
   ```bash
   npx convex run chunks:testSearch --args '{"query": "the student question", "courseId": "<course-id>"}'
   ```
3. **Check document coverage** — does a relevant document exist?
4. **Check chunk quality** — is the relevant content in a single chunk or split across multiple?
5. **Review cluster analytics** — is this question in a low-confidence cluster?

### Common Error Codes

| Error | Cause | Fix |
|---|---|---|
| 429 (Rate Limited) | Student exceeded daily limit | Wait until next day, or increase `maxQueriesPerDay` in settings |
| 500 (Server Error) | Unexpected error in chat route | Check Sentry for details, review Convex function logs |
| Embedding API error | OpenRouter rate limit or outage | Check OpenRouter status, retry after a few minutes |
| Document stuck in "Processing" | Ingestion pipeline error | Check Convex function logs, try re-uploading |

## Emergency Procedures

### Disable Chatbot

**Quick disable** — set the course's `isActive` to `false` in the Convex dashboard:
1. Go to Convex dashboard → Data → `courses` table
2. Find the active course and set `isActive: false`
3. The student chat will show "No Active Course"

### Rollback Deployment

**Vercel:**
1. Go to Vercel dashboard → Deployments
2. Find the last known good deployment
3. Click the three-dot menu → "Promote to Production"

**Convex:**
1. Convex automatically maintains deployment history
2. If a schema migration broke things, push the previous schema version
3. Run `npx convex deploy` with the corrected code

### Semester Transition

1. **Archive current course**: Set `isActive: false` on the current course
2. **Create new course**: Insert a new row in the `courses` table with:
   - New semester value
   - `isActive: true`
   - Copy settings from previous course (adjust system prompt as needed)
3. **Upload new documents**: Upload the new semester's course materials
4. **Verify**: Test with representative questions
5. **Clear old data** (optional): Delete old semantic cache entries, rate limit records

## Configuration Reference

### Course Settings (via Admin UI)

| Setting | Description | Default |
|---|---|---|
| `systemPrompt` | Base LLM instructions | (see `lib/rag/prompt.ts`) |
| `topK` | Number of chunks retrieved | 8 |
| `similarityThreshold` | Minimum similarity for chunk inclusion | 0.7 |
| `maxQueriesPerDay` | Rate limit per student session | 50 |
| `embeddingModel` | Embedding model identifier | qwen3-embedding-8b |
| `embeddingDimensions` | Embedding vector dimensions | 1536 |

### Environment Variables

See `.env.example` for the full list. All Convex environment variables must also be set in the Convex dashboard under Settings → Environment Variables.
