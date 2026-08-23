/**
 * Display hygiene for data the UI wears: document titles that arrive as
 * filenames, source snippets that arrive as raw PDF-extraction text, and
 * cluster labels that arrive as raw student queries.
 *
 * Dependency-free on purpose — imported by React components, API routes,
 * and Convex functions alike. All functions are pure and idempotent, so
 * they are safe to apply both at ingest time and at render time (which
 * also covers legacy rows written before they existed).
 */

const EXTENSION_RE =
  /\.(pdf|docx?|pptx?|xlsx?|csv|txt|md|markdown|html?|png|jpe?g|gif|zip)$/i;

/**
 * Turn a filename-shaped title into a display title: strip extension
 * remnants, convert sanitized-colon underscores ("Lecture 10_ Foo") back
 * to colons, replace remaining underscores with spaces, and trim stray
 * separators ("Safety Guidelines_" → "Safety Guidelines").
 */
export function cleanDocumentTitle(raw: string): string {
  let title = raw.trim().replace(EXTENSION_RE, "");
  // Trailing separators left behind by filename sanitization.
  title = title.replace(/[\s_\-–—.:|]+$/g, "");
  // An underscore before whitespace is almost always a sanitized colon
  // ("Lecture 10_ Engineering Exploration" was "Lecture 10: …").
  title = title.replace(/_(?=\s)/g, ":");
  // Remaining underscores are word separators.
  title = title.replace(/_+/g, " ");
  title = title.replace(/\s+/g, " ").trim();
  return title || raw.trim();
}

/**
 * Clean a raw extraction snippet for display: strip bullet glyphs,
 * restore spaces lost at case boundaries ("Grade ScaleGrade" →
 * "Grade Scale Grade"), collapse whitespace, and truncate at a word
 * boundary with an ellipsis.
 */
export function cleanSnippet(raw: string, maxLength = 200): string {
  let text = raw
    .replace(/[●•▪◦‣]/g, " ")
    // Space lost at a lowercase→uppercase boundary during extraction.
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    // Space lost between a closing paren/bracket and the next word.
    .replace(/([)\]])([A-Za-z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length > maxLength) {
    const cut = text.slice(0, maxLength);
    const lastSpace = cut.lastIndexOf(" ");
    text =
      (lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).replace(
        /[\s,.;:!?-]+$/,
        ""
      ) + "…";
  }
  return text;
}

const TITLECASE_MINOR_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "vs",
  "with",
]);

/**
 * Humanize a cluster label for dashboard display: collapse whitespace,
 * drop trailing punctuation, and titlecase (minor words stay lowercase,
 * existing acronyms like "EG" are preserved).
 */
export function humanizeClusterLabel(raw: string): string {
  const text = raw
    .replace(/^[\s#>*\-•]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.?!,;:]+$/, "");
  if (!text) return raw;
  return text
    .split(" ")
    .map((word, i) => {
      // Preserve acronyms and mixed-case tokens ("EG", "PDF", "topK").
      if (/[A-Z]/.test(word.slice(1))) return word;
      const lower = word.toLowerCase();
      if (i !== 0 && TITLECASE_MINOR_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}
