import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function sanitizeChatTitle(title: string | null | undefined): string {
  return (title ?? "")
    .replace(/^#+\s*/, "")
    .replace(/^["']|["']$/g, "")
    .replace(/^#+\s*/, "")
    .trim();
}

/**
 * Immediate, deterministic title derived from the first user message so a
 * conversation is never shown as "Untitled" while its LLM-generated title
 * is still pending (or never arrives, e.g. a cache hit). Collapses
 * whitespace, strips a trailing question mark, and truncates on a word
 * boundary. The generated 3-8 word title replaces this later; a manual
 * rename replaces either and is never overwritten.
 */
export function deriveInstantTitle(text: string, maxLen = 60): string {
  const normalized = text.replace(/\s+/g, " ").trim().replace(/\?+$/, "").trim();
  if (normalized.length <= maxLen) return normalized;
  const clipped = normalized.slice(0, maxLen);
  const lastSpace = clipped.lastIndexOf(" ");
  const base = lastSpace > 20 ? clipped.slice(0, lastSpace) : clipped;
  return `${base.trimEnd()}…`;
}
