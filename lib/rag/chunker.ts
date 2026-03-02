// Convex ingest.ts reimplements parsing directly (can't import from lib/).
// This is the reference implementation for the Next.js query-time path.

import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import pdfParse from "pdf-parse";
import * as mammoth from "mammoth";
import { RAG_CONFIG } from "@/lib/constants";

export interface DocumentChunk {
  content: string;
  chunkIndex: number;
  pageNumber?: number;
  sectionHeading?: string;
}

export class DocumentParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocumentParseError";
  }
}

interface ParseResult {
  text: string;
  pageCount: number | null;
  fileType: string;
}

export async function parsePDF(buffer: Buffer): Promise<ParseResult> {
  const data = await pdfParse(buffer);
  return { text: data.text, pageCount: data.numpages, fileType: "pdf" };
}

export async function parseDOCX(buffer: Buffer): Promise<ParseResult> {
  const result = await mammoth.extractRawText({ buffer });
  return { text: result.value, pageCount: null, fileType: "docx" };
}

export function parseTXT(buffer: Buffer): ParseResult {
  return { text: buffer.toString("utf-8"), pageCount: null, fileType: "txt" };
}

export async function parseDocument(
  buffer: Buffer,
  fileType: string,
  fileName: string,
): Promise<ParseResult> {
  switch (fileType) {
    case "application/pdf":
      return parsePDF(buffer);
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return parseDOCX(buffer);
    case "text/plain":
    case "text/markdown":
      return parseTXT(buffer);
    default:
      throw new DocumentParseError(
        `Unsupported file type "${fileType}" for file "${fileName}"`,
      );
  }
}

export async function chunkText(
  text: string,
  options?: { chunkSize?: number; chunkOverlap?: number },
): Promise<DocumentChunk[]> {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: options?.chunkSize ?? RAG_CONFIG.chunkSize,
    chunkOverlap: options?.chunkOverlap ?? RAG_CONFIG.chunkOverlap,
    separators: ["\n\n", "\n", ". ", " ", ""],
  });

  const docs = await splitter.createDocuments([text]);

  return docs.map((doc, index) => ({
    content: doc.pageContent,
    chunkIndex: index,
  }));
}

export function enrichChunksWithPageNumbers(
  chunks: DocumentChunk[],
  fullText: string,
  pageCount: number,
): DocumentChunk[] {
  return chunks.map((chunk) => {
    const offset = fullText.indexOf(chunk.content);
    if (offset === -1) {
      return chunk;
    }
    const pageNumber = Math.floor((offset / fullText.length) * pageCount) + 1;
    return { ...chunk, pageNumber };
  });
}
