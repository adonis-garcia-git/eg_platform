import { extractCitations } from "@/lib/rag/verifier";
import { cleanSnippet } from "@/lib/display-hygiene";
import type { RetrievedChunk } from "@/lib/rag/retriever";
import type { Id } from "@/convex/_generated/dataModel";

export interface DisplaySource {
  chunkId: Id<"chunks">;
  documentId: Id<"documents">;
  documentTitle: string;
  snippet: string;
  pageNumber?: number;
  score: number;
  index?: number;
  verified?: boolean;
  mediaType?: string;
}

/** Every retrieved chunk, numbered to match the [n] markers in the prompt. */
export function buildIndexedSources(
  chunks: RetrievedChunk[],
  perChunkVerified: Record<number, boolean> = {}
): DisplaySource[] {
  return chunks.map((chunk, i) => ({
    chunkId: chunk._id,
    documentId: chunk.documentId,
    documentTitle: chunk.documentTitle,
    snippet: cleanSnippet(chunk.content, 200),
    pageNumber: chunk.metadata.pageNumber,
    score: chunk._score,
    index: i + 1,
    verified: perChunkVerified[i + 1],
    mediaType: chunk.metadata.mediaType,
  }));
}

/**
 * Sources to display for a finished answer. When the answer cited passages,
 * show only the cited ones (numbered, carrying the verified flag); otherwise
 * fall back to deduped retrieved sources (legacy display).
 */
export function selectDisplaySources(
  chunks: RetrievedChunk[],
  cleanedText: string,
  perChunkVerified: Record<number, boolean>
): DisplaySource[] {
  const indexedSources = buildIndexedSources(chunks, perChunkVerified);

  const citedIndexSet = new Set(
    extractCitations(cleanedText)
      .map((c) => c.chunkIndex)
      .filter((n) => n >= 1 && n <= chunks.length)
  );

  if (citedIndexSet.size > 0) {
    return indexedSources.filter((s) => citedIndexSet.has(s.index!));
  }

  const seen = new Set<string>();
  return indexedSources
    .filter((s) => {
      const key = s.documentId as string;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((s) => ({ ...s, index: undefined, verified: undefined }));
}
