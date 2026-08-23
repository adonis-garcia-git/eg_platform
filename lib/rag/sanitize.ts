/**
 * Deterministic answer sanitizer — the guarantee behind the prompt's style
 * contract. Prompts steer the model toward the house voice; this module
 * enforces the hard bans on whatever comes back, before display and before
 * persistence/caching:
 *
 *   - emojis stripped (pictographs, ZWJ sequences, flags, skin tones,
 *     variation selectors — © ® ™ are kept)
 *   - em/en dashes (and lookalikes) become plain hyphens
 *   - stray horizontal-rule lines (`---`, `***`, `- - -`) are dropped
 *   - list nesting is capped at one level (deeper indents clamped back)
 *   - runs of 3+ newlines collapse to a single blank line
 *
 * Fenced code blocks pass through verbatim.
 *
 * The streaming form matters: the chat pipeline streams tokens, and text
 * already shown must never be rewritten. `createStreamingSanitizer` is a
 * push/finish state machine whose output is byte-identical for any chunking
 * of the same input: character transforms are strictly per-codepoint (a
 * delta boundary can never change the result), and the only text ever held
 * back is an ambiguous line prefix — a possible horizontal rule, code fence,
 * or list marker, i.e. a handful of characters. `sanitizeAnswerText` runs
 * the identical machine over the whole string, so persisted text always
 * equals what streamed. Both are idempotent.
 */

// Replaced with a plain hyphen: figure dash, en dash, em dash, horizontal
// bar, minus sign.
const DASH_RE = /[\u2012\u2013\u2014\u2015\u2212]/;

// Stripped outright, per-codepoint (never sequence-based, so the result
// cannot depend on where a streaming delta boundary falls): ZWJ, variation
// selectors, keycap combiner, skin-tone modifiers, regional indicators
// (flags), and tag characters. Stripping these individually decomposes any
// composed emoji sequence to nothing.
const STRIP_RE =
  /[\u200D\uFE0E\uFE0F\u20E3\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u{E0000}-\u{E007F}]/u;

// Pictographs — stripped unless in the keep list (©, ®, ™ read as text).
const PICTO_RE = /\p{Extended_Pictographic}/u;
const PICTO_KEEP = new Set(["©", "®", "™"]);

/** Per-codepoint transform for ordinary (non-code) text. */
function sanitizeChars(text: string): string {
  let out = "";
  for (const ch of text) {
    if (DASH_RE.test(ch)) out += "-";
    else if (STRIP_RE.test(ch)) continue;
    else if (PICTO_RE.test(ch) && !PICTO_KEEP.has(ch)) continue;
    else out += ch;
  }
  return out;
}

/** Convenience for short plain strings (follow-up chips, titles). */
export function sanitizeInline(text: string): string {
  return sanitizeChars(text).replace(/\s+/g, " ").trim();
}

// A markdown horizontal rule: 3+ of the same marker (-, * or _), optionally
// space-separated, and nothing else on the line.
function isHorizontalRule(line: string): boolean {
  const stripped = line.replace(/[ \t]/g, "");
  return /^(-{3,}|\*{3,}|_{3,})$/.test(stripped);
}

// Characters that keep a line prefix ambiguous (possible HR / bullet run).
const AMBIGUOUS_RE = /[ \t\-*+_]/;

const BULLET_PREFIX_RE = /^[ \t]*[-*+][ \t]+$/;
const ORDERED_PREFIX_RE = /^[ \t]*\d{1,4}[.)][ \t]$/;

// Nesting cap: a list item indented deeper than one level is pulled back to
// a single 2-space level (react-markdown nests "- " children at 2 spaces).
function clampListIndent(prefix: string): string {
  const m = prefix.match(/^([ \t]+)([^ \t][\s\S]*)$/);
  if (!m) return prefix;
  const width = m[1].replace(/\t/g, "    ").length;
  return (width > 2 ? "  " : m[1]) + m[2];
}

interface StreamingSanitizer {
  push(delta: string): void;
  /** Flush everything still held back. Call exactly once, after the last push. */
  finish(): void;
}

export function createStreamingSanitizer(
  emit: (delta: string) => void
): StreamingSanitizer {
  // Where we are in the raw input:
  //   line-start     accumulating an ambiguous prefix in `held`
  //   ordered-marker prefix was whitespace+digits; deciding "12. " vs "12kg"
  //   inline         mid-line ordinary text (per-codepoint sanitized)
  //   fence-line     on a line that starts with backticks (deciding/marker)
  //   fence-body     inside a fenced code block (verbatim)
  type Mode = "line-start" | "ordered-marker" | "inline" | "fence-line" | "fence-body";
  let mode: Mode = "line-start";
  let held = "";
  let backticks = ""; // leading backtick run on a fence-line
  let pendingHigh = ""; // trailing lone high surrogate awaiting its pair
  let inFence = false;
  let trailingNewlines = 0; // consecutive newlines at the end of emitted text
  let emittedAny = false;
  let outBuf = ""; // batched per push()/finish() so SSE deltas stay chunky

  function out(text: string) {
    for (const ch of text) {
      if (ch === "\n") {
        // Collapse 3+ newlines to one blank line; swallow leading newlines
        // (an HR dropped at the very top must not leave a blank first line).
        if (trailingNewlines >= 2 || !emittedAny) continue;
        trailingNewlines++;
      } else {
        trailingNewlines = 0;
        emittedAny = true;
      }
      outBuf += ch;
    }
  }

  /** Line ended while `held` contains the entire line: drop HRs, else emit. */
  function flushCompleteLine() {
    if (held && isHorizontalRule(held)) {
      held = "";
      return;
    }
    out(sanitizeChars(clampListIndent(held)));
    held = "";
  }

  /** Prefix disambiguated mid-line: clamp list indents, emit, go inline. */
  function flushPrefix() {
    if (BULLET_PREFIX_RE.test(held)) {
      out(sanitizeChars(clampListIndent(held)));
    } else {
      out(sanitizeChars(held));
    }
    held = "";
    mode = "inline";
  }

  /** Resolve a backtick run: >=3 toggles the fence, shorter is ordinary text. */
  function resolveBackticks(): "fence" | "text" {
    if (backticks.length >= 3) {
      inFence = !inFence;
      out(backticks);
      backticks = "";
      return "fence";
    }
    // Not a fence marker. Inside a fence it's just code; outside it's
    // ordinary inline text (e.g. a line starting with `code`).
    if (inFence) out(backticks);
    else out(sanitizeChars(backticks));
    backticks = "";
    return "text";
  }

  function handleNewline() {
    switch (mode) {
      case "line-start":
        flushCompleteLine();
        break;
      case "ordered-marker":
        out(sanitizeChars(held));
        held = "";
        break;
      case "fence-line":
        if (backticks) resolveBackticks();
        break;
      // inline / fence-body: nothing held.
    }
    out("\n");
    mode = inFence ? "fence-body" : "line-start";
  }

  function processChar(ch: string) {
    if (ch === "\n") {
      handleNewline();
      return;
    }

    switch (mode) {
      case "line-start": {
        if (held === "" && ch === "`") {
          backticks = ch;
          mode = "fence-line";
          return;
        }
        if (AMBIGUOUS_RE.test(ch)) {
          held += ch;
          return;
        }
        if (/[0-9]/.test(ch) && /^[ \t]*$/.test(held)) {
          held += ch;
          mode = "ordered-marker";
          return;
        }
        flushPrefix();
        out(sanitizeChars(ch));
        return;
      }
      case "ordered-marker": {
        held += ch;
        if (/[0-9]/.test(ch)) {
          // Guard against unbounded digit runs (not a list marker anyway).
          if (held.length > 24) {
            out(sanitizeChars(held));
            held = "";
            mode = "inline";
          }
          return;
        }
        if (/^[ \t]*\d{1,4}[.)]$/.test(held)) return; // await the space
        if (ORDERED_PREFIX_RE.test(held)) {
          out(sanitizeChars(clampListIndent(held)));
        } else {
          out(sanitizeChars(held));
        }
        held = "";
        mode = "inline";
        return;
      }
      case "fence-line": {
        if (backticks) {
          if (ch === "`") {
            backticks += ch;
            return;
          }
          const kind = resolveBackticks();
          if (kind === "fence") {
            out(ch); // rest of marker line (language tag) — verbatim
            return; // stay in fence-line until EOL
          }
          mode = inFence ? "fence-body" : "inline";
          out(inFence ? ch : sanitizeChars(ch));
          return;
        }
        out(ch); // language tag characters — verbatim
        return;
      }
      case "fence-body": {
        // A backtick right after a newline may open the closing fence.
        if (ch === "`" && trailingNewlines > 0) {
          backticks = ch;
          mode = "fence-line";
          return;
        }
        out(ch);
        return;
      }
      case "inline": {
        out(sanitizeChars(ch));
        return;
      }
    }
  }

  function flushOut() {
    if (outBuf) {
      emit(outBuf);
      outBuf = "";
    }
  }

  return {
    push(delta: string) {
      let text = pendingHigh + delta;
      pendingHigh = "";
      // Never process a trailing lone high surrogate — wait for its pair so
      // per-codepoint transforms see whole codepoints.
      const last = text.length ? text.charCodeAt(text.length - 1) : 0;
      if (last >= 0xd800 && last <= 0xdbff) {
        pendingHigh = text[text.length - 1];
        text = text.slice(0, -1);
      }
      for (const ch of text) processChar(ch);
      flushOut();
    },
    finish() {
      pendingHigh = ""; // lone surrogate at EOF is invalid text — drop it
      switch (mode) {
        case "line-start":
          flushCompleteLine();
          break;
        case "ordered-marker":
          out(sanitizeChars(held));
          held = "";
          break;
        case "fence-line":
          if (backticks) resolveBackticks();
          break;
      }
      flushOut();
    },
  };
}

/**
 * Full-text sanitizer: runs the identical state machine in one push, so its
 * output always matches what the streaming form emitted for the same text.
 */
export function sanitizeAnswerText(text: string): string {
  let out = "";
  const machine = createStreamingSanitizer((d) => {
    out += d;
  });
  machine.push(text);
  machine.finish();
  return out;
}
