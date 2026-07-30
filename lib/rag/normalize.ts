/**
 * Canonical form for query embedding and cache-entry comparison: trimmed,
 * whitespace-collapsed, lowercased. Every query is normalized before
 * embedding so semantically identical phrasings ("What's the attendance
 * policy?" vs "what's the attendance policy ") produce identical vectors —
 * which is what lets the semantic cache catch close paraphrases and the
 * pre-warm entries match real student clicks.
 *
 * Pure module (no imports) so Convex functions can share it with the
 * Next.js RAG pipeline.
 */
export function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, " ").toLowerCase();
}
