export const FOLLOW_UP_MARKER = "FOLLOW_UP_SUGGESTIONS:";
const FOLLOW_UP_REGEX = /\nFOLLOW_UP_SUGGESTIONS:\s*(.+)$/;

export function stripFollowUpSuggestions(text: string): string {
  return text.replace(FOLLOW_UP_REGEX, "").trimEnd();
}

export function parseFollowUpSuggestions(text: string): string[] {
  const match = text.match(FOLLOW_UP_REGEX);
  if (!match) return [];
  return match[1]
    .split("|")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Incremental emitter that keeps the trailing FOLLOW_UP_SUGGESTIONS line out
 * of streamed text: a small tail window is held back so the marker can never
 * be partially shown, and once it appears nothing after it is emitted.
 * finish() flushes whatever the holdback still owes and returns the full raw
 * model output (marker included) for parsing/caching.
 */
export function createFollowUpFilter(emit: (delta: string) => void) {
  const holdback = FOLLOW_UP_MARKER.length + 2;
  let full = "";
  let emitted = 0;
  let markerAt = -1;

  return {
    push(delta: string) {
      full += delta;
      if (markerAt === -1) {
        const from = Math.max(0, emitted - FOLLOW_UP_MARKER.length);
        const idx = full.indexOf(FOLLOW_UP_MARKER, from);
        if (idx !== -1) markerAt = idx;
      }
      const safeEnd = markerAt !== -1 ? markerAt : full.length - holdback;
      if (safeEnd > emitted) {
        emit(full.slice(emitted, safeEnd));
        emitted = safeEnd;
      }
    },
    finish(): string {
      const cleaned = stripFollowUpSuggestions(full);
      if (cleaned.length > emitted) {
        emit(cleaned.slice(emitted));
      }
      return full;
    },
  };
}
