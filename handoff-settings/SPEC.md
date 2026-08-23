# EG Platform — Settings Page Implementation Spec

This document specifies the **Admin Settings page** for the EG Platform (NYU Tandon EG 1004 RAG-powered Q&A app, assistant nicknamed **Eggbert**).

The visual design is in `source/eg-settings.jsx` (React/JSX with inline styles) and `settings-reference.png` (rendered screenshot). Your job is to translate this design into your real codebase using whatever stack the rest of your app uses (Tailwind / shadcn / styled-components / CSS modules — match what's already there).

---

## Page identity

- **Route:** `/admin/settings` (or wherever your admin nav points)
- **Role gate:** admin only (professor, TA, dean). Students never see this page.
- **Page title:** "Settings"
- **Subtitle:** "Course-wide configuration for EG 1004"
- **Header actions:** a single primary button — `Save Settings` (changes to `✓ Saved` for ~2s after a successful save)

---

## Layout

The page body is a **2-column grid** with `gap: 16px`, full-width (no `max-width` cap), padded `24px 32px` to match the other admin pages.

Cards stretch to equal height per row (`alignItems: stretch`, `height: 100%` on cards). Some cards are **full-width** and span both columns (`gridColumn: 1 / -1`).

Card order, top to bottom:

1. **Course Info** — full width
2. **System Prompt** — full width
3. **RAG Configuration** (left) + **Models** (right) — paired row
4. **Rate Limiting & Abuse** (left) + **Chat Behavior** (right) — paired row
5. **Save bar** — full width, right-aligned (Discard changes, Save Settings)
6. **Danger Zone** — full width, red border

---

## Card-by-card spec

### 1. Course Info
Header: `Course Info` — "Read-only course details"

6-column inner grid (`grid-template-columns: repeat(6, 1fr)`, `gap: 16px`).
Each cell is a `FieldRow` (label + value).

| Field | Type | Default |
|---|---|---|
| Name | read-only | "Introduction to Engineering & Design" |
| Code | read-only | "EG 1004" |
| Semester | **editable text input** | "Spring 2026" |
| Active students | read-only, mono | 412 |
| Documents indexed | read-only | 12 |
| Chunks in vector store | read-only | 312 |

> Active students, documents indexed, and chunks should come from live counts in your DB. Semester is the only editable field here.

---

### 2. System Prompt
Header: `System Prompt` — "The base instructions sent to the LLM with every query"

- A multiline `<textarea>` (8 rows, monospace, vertical-resize)
- Below: a small footer row with two pieces of meta:
  - Left: `<character count> characters`
  - Right: `Last edited <timestamp> by <user>`

Default value:
```
You are Eggbert, a helpful and concise assistant for NYU Tandon's EG 1004 (Introduction to Engineering & Design). Answer questions strictly using the provided course materials. Always cite the document and section. If the answer is not in the materials, say so honestly and suggest where the student might look.
```

---

### 3. RAG Configuration
Header: `RAG Configuration` — "Tuning parameters for retrieval-augmented generation"

Inner layout: vertical flex, `gap: 22px`.

| Control | Type | Range | Default | Hint |
|---|---|---|---|---|
| Top K (chunks retrieved) | slider | 1–20, step 1 | 8 | "Higher = more context but slower & more $. Default: 8" |
| Similarity threshold | slider | 0–1, step 0.01 | 0.40 | "Below this score, chunks are dropped. Lower = more lenient retrieval." |
| Multi-query expansions | slider | 1–8, step 1 | 3 | "How many paraphrased queries Haiku generates before retrieval." |
| LLM rerank | toggle | — | on | "Use Haiku to rerank top-K candidates for relevance." |
| Semantic answer cache | toggle | — | on | "Cache similar questions for 24h. Saves cost and latency." |

Each slider shows its current value top-right in the brand purple, monospace.
Each toggle row sits in a `#F9F7FC` rounded pill with title + description on the left, toggle on the right.

---

### 4. Models
Header: `Models` — "Override the default Anthropic model IDs used for this course. Leave blank to use platform defaults."

Inner layout: vertical flex, `gap: 16px`.

| Control | Type | Default / placeholder |
|---|---|---|
| Answer model | text input, mono | placeholder `claude-sonnet-4-6` |
| Rerank / expansion model | text input, mono | placeholder `claude-haiku-4-5-20251001` |
| Temperature | slider 0–1, step 0.05 | 0.20 — "Lower = more deterministic" |
| Max output tokens | number input | 800 — "Cap on answer length" (suffix: "tokens") |
| Stream responses | toggle | on — "Show tokens as they generate. Faster perceived latency." |

Below the model fields, a read-only info pill (lavender `#F9F7FC`):

> **Embedding model (read-only):** `qwen3-embedding-8b @ 1536d`

Then an amber callout (`#FEF3C7` bg, `#FCD34D` border, `#92400E` text) with a small `System Health →` button on the right that navigates to `/admin/health`:

> "If a model retires, the platform automatically falls back to a previous Claude version."

---

### 5. Rate Limiting & Abuse
Header: `Rate Limiting & Abuse` — "Protect the API budget from runaway usage"

Top: 2-column inner grid for the rate-limit numbers.

| Field | Type | Default | Hint |
|---|---|---|---|
| Per student / day | number input + "queries" suffix | 50 | "Resets at midnight ET" |
| Per student / minute | number input + "queries" suffix | 5 | "Burst limit, prevents scripted abuse" |

Below the grid, two stacked toggle rows (lavender pills, `marginTop: 16` between grid and first toggle, `gap: 10` between toggles):

| Toggle | Default | Description |
|---|---|---|
| Profanity & abuse filter | on | "Flags inappropriate content for admin review." |
| Hard course-wide cap | on | "Pause Eggbert if monthly API spend exceeds budget." |

---

### 6. Chat Behavior
Header: `Chat Behavior` — "How Eggbert responds to students"

Vertical flex, `gap: 16px`.

**Fallback behavior** — segmented control (3 options, brand purple selected state):
- `eggbert` — "Friendly fallback" (default)
- `strict` — "Strict — refuse"
- `general` — "Allow general knowledge"

Hint: "What Eggbert does when no relevant chunk is found"

Then two toggle rows:
| Toggle | Default | Description |
|---|---|---|
| Suggest follow-up questions | on | "Show 3 suggested follow-ups after every answer." |
| Require feedback on every answer | off | "Force students to thumbs-up or thumbs-down before next message." |

---

### 7. Save bar (full width)
Right-aligned row with two buttons:
- `Discard changes` (secondary)
- `Save Settings` (primary, brand purple)

After save: button text becomes `✓ Saved` for 2s, then reverts.

---

### 8. Danger Zone (full width)
Red-bordered card. Header: `Danger Zone` — "Irreversible actions that affect production data"

Three rows, each with title + description + status + button:

| Title | Description | Status | Button |
|---|---|---|---|
| Re-embed all documents | Re-runs the full embedding pipeline. Takes ~8 minutes. | "Last run: 3 days ago" | `Re-embed` (danger outline) |
| Clear semantic cache | Drop all cached answers. Next queries hit the LLM fresh. | "12,403 entries cached · 84 MB" | `Clear cache` (danger outline) |
| Wipe all chat history | Deletes every student message and feedback record. **Permanent.** | "412 students affected" | `Wipe history` (danger solid red) |

Each `Wipe history` click should open a confirmation modal that requires typing the course code (`EG 1004`) before enabling the destructive action.

---

## Design tokens

- **Brand purple:** `#57068C` (NYU)
- **Backgrounds:** page `#F4F0FA` (lavender wash), card `#FFFFFF`, inset `#F9F7FC`
- **Borders:** `#E5E7EB` (default), `#FCA5A5` (danger), `#FCD34D` (warning)
- **Text:** `#111827` (primary), `#374151` (label), `#6B7280` (secondary), `#9CA3AF` (hint)
- **Font:** DM Sans (UI), DM Mono (model IDs, numeric values)
- **Border radius:** 12 (cards), 8 (inputs/pills/buttons), 999 (toggles, sliders)
- **Card header:** 14px / 700 / `-0.01em` letter-spacing
- **Field label:** 12px / 700 / `0.02em` letter-spacing / `#374151`
- **Hint:** 11px / `#9CA3AF`

---

## State & API contracts

All editable settings should round-trip through a single `GET /api/admin/settings` and `PATCH /api/admin/settings` endpoint. Suggested shape:

```ts
type CourseSettings = {
  semester: string;              // "Spring 2026"
  systemPrompt: string;
  rag: {
    topK: number;                // 1–20
    similarityThreshold: number; // 0–1
    mqExpansions: number;        // 1–8
    llmRerank: boolean;
    semanticCache: boolean;
  };
  models: {
    answerModel: string;         // "" = use default
    rerankModel: string;
    temperature: number;         // 0–1
    maxOutputTokens: number;
    streaming: boolean;
  };
  rateLimit: {
    perStudentPerDay: number;
    perStudentPerMinute: number;
    profanityFilter: boolean;
    hardCourseCap: boolean;
  };
  chat: {
    fallbackBehavior: 'eggbert' | 'strict' | 'general';
    followUpEnabled: boolean;
    requireFeedback: boolean;
  };
};
```

Read-only fields (`name`, `code`, `activeStudents`, `docsIndexed`, `chunks`, embedding model name + dim) come from a separate read-only `GET /api/admin/course` endpoint or are derived from the DB at request time.

Danger Zone actions are individual mutations:
- `POST /api/admin/reembed` — kick off async job, returns job id
- `POST /api/admin/cache/clear`
- `POST /api/admin/history/wipe` — body must include `confirm: "EG 1004"` or 400

---

## Behavioral details

- **Save bar shows a "dirty" state** — disable `Save Settings` until at least one field changes; enable `Discard changes` only when dirty.
- **Form-wide validation** before save:
  - Semester non-empty
  - Top K ≥ 1
  - Max output tokens ≥ 100
  - System prompt non-empty
  - Temperature 0–1
- On successful save, show the `✓ Saved` confirmation for 2s and clear the dirty state.
- All sliders should debounce their `onChange` if they're hitting the API live; otherwise just update local state and rely on the Save button.
- Settings should be **role-gated server-side** — never trust the client. Admin-only.

---

## What to keep verbatim from the JSX

- **Colors, spacing, typography, radii, layout proportions**
- **Copy** (all labels, hints, descriptions, button text, default system prompt)
- **Defaults** (all the values in the tables above)
- **Card structure & ordering**
- **Toggle / slider visual style** (brand purple track, white thumb)

## What you can swap

- The styling system (replace inline styles with whatever the rest of your codebase uses)
- The form library (react-hook-form, formik, native — whatever fits)
- Number/text input components — use your design system's
- Icon set — match what your app already uses

If you don't have an equivalent of any control (segmented control, slider with value badge, lavender info pill), build a small reusable component for it — these patterns repeat across the page.
