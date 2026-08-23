# Design Handoff: EG Platform — Complete UI Redesign

> **Superseded (Jul 2026): the Eggbert mascot graphic was removed by product decision.**
> All references to the Eggbert character / `EggbertLogo` in this document are historical.
> "Eggbert" remains the product name in copy; avatar slots now use the flat monogram
> `components/ui/assistant-badge.tsx` (see `component-stubs.tsx`).

## Overview

This package contains everything needed to implement the full EG Platform UI redesign in the existing Next.js 15 + Convex + Clerk + shadcn/ui codebase. The goal is pixel-perfect parity with the HTML mockup.

The design files in this bundle are **high-fidelity HTML prototypes** — they show the exact intended look, layout, interactions, and copy. Your job is to **recreate these designs in the Next.js codebase** using its existing patterns (shadcn/ui, Tailwind CSS v4, Radix UI, Lucide React, Convex queries/mutations, Clerk auth) — not to ship the HTML directly.

---

## Fidelity

**High-fidelity.** Implement pixel-perfect: exact colors, fonts, spacing, border radii, shadows, hover states, animations, and copy. Every design decision is intentional.

---

## Design Files (reference only — do not ship)

| File | What it contains |
|---|---|
| `EG Platform.html` | Main entry point — loads all components |
| `eg-sidebar.jsx` | Purple sidebar with logo, nav, history |
| `eg-chat.jsx` | All 4 chat layout variants + empty state + fallback |
| `eg-admin.jsx` | Dashboard, Documents, Playground, Health |
| `eg-features.jsx` | Query Review, Setup Checklist |
| `eg-login.jsx` | Login page with role toggle |
| `assets/eg-logo.png` | NYU Tandon General Engineering logo (white on transparent) |

Open `EG Platform.html` in a browser to see the full interactive prototype. Sign in as "Student" or "Faculty / Staff" to explore both views.

---

## Font Change (Critical)

The mockup uses **DM Sans** (body) and **DM Mono** (monospace/code). The current codebase uses Inter.

**Action required in `app/layout.tsx`:**
```tsx
import { DM_Sans, DM_Mono } from "next/font/google";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  axes: ["opsz"],
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500"],
});

// Apply both variables to <html>:
<html className={`${dmSans.variable} ${dmMono.variable}`}>
```

Then update `globals.css`:
```css
--font-sans: var(--font-sans), ui-sans-serif, system-ui, sans-serif;
--font-mono: var(--font-mono), ui-monospace, monospace;
```

---

## Design Tokens — `globals.css` changes

Replace the existing `:root` block with the following. The mockup is **light-mode only** — remove the `.dark` block entirely (or keep it if you want to re-add dark mode later).

```css
:root {
  --radius: 0.625rem;

  /* NYU Brand */
  --color-nyu-violet:       #57068C;
  --color-nyu-violet-mid:   #3D0463;
  --color-nyu-violet-light: #EDE9FE;
  --color-nyu-violet-pale:  #F9F7FC;
  --color-nyu-violet-muted: #C4A8E0;

  /* shadcn token overrides */
  --background:              #FFFFFF;
  --foreground:              #111827;
  --card:                    #FFFFFF;
  --card-foreground:         #111827;
  --popover:                 #FFFFFF;
  --popover-foreground:      #111827;
  --primary:                 #57068C;
  --primary-foreground:      #FFFFFF;
  --secondary:               #F4F0FA;
  --secondary-foreground:    #111827;
  --muted:                   #F9F7FC;
  --muted-foreground:        #6B7280;
  --accent:                  #EDE9FE;
  --accent-foreground:       #57068C;
  --destructive:             #DC2626;
  --destructive-foreground:  #FFFFFF;
  --border:                  #E5E7EB;
  --input:                   #FFFFFF;
  --ring:                    #57068C;

  /* Sidebar — always purple, no dark variant */
  --sidebar:                        #57068C;
  --sidebar-foreground:             #EDE9F6;
  --sidebar-primary:                #FFFFFF;
  --sidebar-primary-foreground:     #57068C;
  --sidebar-accent:                 rgba(255,255,255,0.15);
  --sidebar-accent-foreground:      #FFFFFF;
  --sidebar-border:                 rgba(255,255,255,0.12);
  --sidebar-muted:                  #C4A8E0;
  --sidebar-ring:                   #A855F7;

  /* Charts */
  --chart-1: #57068C;
  --chart-2: #1D4ED8;
  --chart-3: #15803D;
  --chart-4: #B45309;
  --chart-5: #BE123C;
}
```

---

## Global Style Additions

Add to `globals.css`:
```css
@layer base {
  * { @apply border-border outline-ring/50; }
  body {
    @apply bg-background text-foreground;
    font-feature-settings: "rlig" 1, "calt" 1;
    text-wrap: pretty;
  }
}

@keyframes bounce-dot {
  0%, 80%, 100% { transform: translateY(0); }
  40%           { transform: translateY(-5px); }
}

@keyframes slide-in-right {
  from { transform: translateX(100%); }
  to   { transform: translateX(0); }
}

@keyframes fade-in-up {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: translateY(0); }
}

.animate-bounce-dot { animation: bounce-dot 1.2s ease-in-out infinite; }
.animate-slide-in-right { animation: slide-in-right 0.2s ease; }
.animate-fade-in-up { animation: fade-in-up 0.2s ease both; }
```

---

## Architecture Overview — What Changes vs What Stays

### STAYS (logic, data, auth — do not touch):
- All Convex queries/mutations/actions
- Clerk auth + role system
- `/api/chat/route.ts` streaming endpoint
- `chat-provider.tsx`, `chat-input.tsx`, `feedback-buttons.tsx`
- `app/admin/settings/page.tsx` (Settings page keeps its current layout, just gets the admin shell restyled)

### CHANGES (UI only — reskin these):
| File | Change |
|---|---|
| `app/(student)/layout.tsx` | New purple sidebar shell |
| `app/admin/layout.tsx` | New purple sidebar shell |
| `components/chat/conversation-sidebar.tsx` | Integrate into purple sidebar |
| `components/chat/chat-empty-state.tsx` | Eggbert welcome screen |
| `components/chat/chat-message.tsx` | Eggbert avatar, new bubble styles, source badges |
| `components/chat/thinking-indicator.tsx` | Bouncing dot animation |
| `components/admin/kpi-cards.tsx` | New StatCard design |
| `app/admin/dashboard/page.tsx` | Add hourly chart, top questions, doc citations |

### NEW FILES (add these):
| File | What it is |
|---|---|
| `components/ui/eggbert-logo.tsx` | Eggbert SVG character component |
| `components/ui/source-badge.tsx` | Source citation pill |
| `components/chat/fallback-message.tsx` | "I don't know" state |
| `components/admin/doc-type-icon.tsx` | Colored file icon per type |
| `components/admin/doc-preview-drawer.tsx` | Slide-in document preview |
| `components/admin/new-category-modal.tsx` | Create doc type modal |
| `components/admin/hourly-chart.tsx` | Bar chart by hour of day |
| `components/admin/doc-citations-chart.tsx` | Horizontal bar chart |
| `app/admin/review/page.tsx` | Query Review page (NEW route) |
| `app/admin/health/page.tsx` | System Health page (NEW route) |
| `app/admin/setup/page.tsx` | Setup Checklist page (NEW route) |

---

## Screen-by-Screen Specifications

---

### 1. SHARED PURPLE SIDEBAR

Used by both student and admin layouts. Replace the existing sidebars in `app/(student)/layout.tsx` and `app/admin/layout.tsx`.

**Dimensions:** `w-[220px]`, full viewport height, `flex-col`

**Background:** `bg-[#57068C]` (NYU violet) — NOT the CSS variable `bg-sidebar`, hardcode it so it's always purple.

**Structure (top → bottom):**
```
[Logo section]        padding: 20px 20px 16px, border-bottom: 1px solid rgba(255,255,255,0.12)
[Role toggle]         padding: 12px 12px 4px
[Nav items / history] flex-1, overflow-y-auto, padding: 8px 12px
[User info strip]     padding: 12px, border-top: 1px solid rgba(255,255,255,0.12)
```

**Logo section:**
- `<img src="/eg-logo.png">` width: 160px, height: auto, display: block, margin-bottom: 6px
  - Copy `assets/eg-logo.png` → `public/eg-logo.png`
- Subtitle: "EG 1004 · Course Assistant", font-size: 11px, color: `#C4A8E0`

**Role toggle (Student/Admin):**
- Container: `flex`, `bg-black/20`, `rounded-lg`, `p-0.5`, `gap-0.5`
- Each button: `flex-1`, `py-1`, `text-xs font-semibold`, `rounded-md`, transition
- Active state: `bg-white/20 text-white`
- Inactive state: `text-[#C4A8E0]`
- Admin tab locked for student role: `cursor-not-allowed opacity-30`, show lock SVG icon inline
- Below toggle for students: `text-[10px] text-white/30 text-center mt-1` — "Admin restricted to faculty"

**Nav items (admin mode):**
```
Dashboard     → /admin/dashboard   icon: BarChart3
Documents     → /admin/documents   icon: FileText
Query Review  → /admin/review      icon: Star
Playground    → /admin/playground  icon: FlaskConical
System Health → /admin/health      icon: Activity
Setup         → /admin/setup       icon: CheckSquare
```
Each item: `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors`
- Active: `bg-white/15 text-white font-semibold` + small white dot `w-1.5 h-1.5 rounded-full bg-white ml-auto`
- Inactive: `text-[#C4A8E0]`, hover: `bg-white/8`

**History items (student mode — below the Ask question nav):**
- "New Chat" button: full width, `border border-white/20 bg-white/8 text-white font-bold text-sm rounded-lg py-2`, hover: `bg-white/14`
  - Icon: `Plus` from lucide, size 14
- Section label: "RECENT", `text-[10px] font-bold tracking-widest text-[#C4A8E0] mt-3 mb-1 px-2.5`
- Each history item (from Convex `conversations.listBySession`):
  - `w-full px-2.5 py-1.5 rounded-lg text-left transition-colors`
  - Active: `bg-white/15`; hover: `bg-white/8`
  - Title: `text-xs font-medium text-white truncate`
  - Time: `text-[10px] text-white/30`

**User strip (bottom):**
- Container: `flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-black/20`
- Avatar: `w-7 h-7 rounded-full bg-white/15 flex items-center justify-center`
  - Use Clerk `<UserButton />` here, or avatar circle with `User` icon
- Name: `text-xs font-semibold text-white truncate`
- Role: `text-[11px] text-[#C4A8E0] capitalize`
- Sign-out: `<SignOutButton>` wrapped in `ghost` icon button, `text-[#C4A8E0]`

---

### 2. STUDENT CHAT — Empty State (Eggbert Welcome)

File: `components/chat/chat-empty-state.tsx`

Replace current `GraduationCap` icon with the Eggbert character. Layout: `flex flex-col items-center justify-center flex-1 px-8 text-center`.

**Eggbert component** (`components/ui/eggbert-logo.tsx`):
```tsx
// Egg-shaped div with SVG face inside
// Shape: border-radius "50% 50% 45% 45%" — slightly egg-shaped
// Background: #57068C
// Eyes: two white circles, cx 8 and 14, cy 12, r 2
// Smile: path d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3"
// Outline: path d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z"
```
Sizes used: 72px (empty state), 28-32px (chat messages), 52px (mobile)

**Empty state layout:**
```
<EggbertLogo size={72} />                        mt-0
<h2>Hi, I'm Eggbert!</h2>                       mt-5, text-2xl font-bold tracking-tight
<p>Your AI assistant for EG 1004...</p>          mt-2, text-[15px] text-muted-foreground max-w-sm
<p>Every answer is cited from official...</p>    mt-1, text-[13px] text-violet-300
<div grid grid-cols-2 gap-2.5 max-w-lg mt-8>    suggestion cards
```

**Suggestion cards:** `rounded-[10px] border bg-white p-3 text-left cursor-pointer hover:border-primary hover:shadow-md transition-all`
- Label above: `text-[11px] font-bold text-primary block mb-1` — "Try asking"
- Question text: `text-[13px] text-foreground`

---

### 3. STUDENT CHAT — Message Thread

File: `components/chat/chat-message.tsx`

**User bubble:**
- Align right: `flex justify-end`
- Bubble: `max-w-[80%] px-4 py-2.5 rounded-[16px_16px_4px_16px] bg-primary text-white text-[15px] leading-relaxed`

**Assistant bubble:**
- `flex items-start gap-2.5`
- Left: `<EggbertLogo size={28} />` — always shown
- Bubble: `flex-1 px-[18px] py-3.5 rounded-[4px_12px_12px_12px] bg-white border border-border text-[15px]`
- Markdown rendered with `react-markdown` + `remark-gfm` — same as today

**Source badges** (below answer content):
- Container: `flex flex-wrap gap-1.5 mt-3`
- Each badge: `inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold font-mono cursor-pointer transition-all`
  - Default: `border-violet-200 bg-violet-50 text-violet-700`
  - Active/expanded: `border-violet-500 bg-violet-100`
- Badge content: `<FileText size={11} /> {source.label}`
- Source badges come from the `annotations` field on the AI SDK message — parse them out of `message.parts` or from a custom annotation your `/api/chat/route.ts` attaches.

**Fallback message** (`components/chat/fallback-message.tsx`):
Shown when the answer starts with a fallback indicator. Layout:
- Same `<EggbertLogo>` but `bg-gray-400` (grayed out)
- Bubble background: `bg-gray-50 border-border`
- Body copy: "I wasn't able to find a confident answer to that in the uploaded EG 1004 course materials."
- 3 suggestion bullets: "Check the course syllabus on Brightspace", "Ask your lab instructor or TA", "Post in the course discussion board" — each `flex items-center gap-2 text-[13px] text-muted-foreground`
- Footer badge: `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-700` — "⚠ Fallback response"

**Feedback row** (below each assistant bubble):
- `flex items-center gap-2 mt-2 pl-[38px]`
- Two buttons: `flex items-center gap-1 text-[12px] border rounded-md px-2 py-1 text-muted-foreground hover:border-primary` — 👍 Yes / 👎 No
- Uses existing `<FeedbackButtons>` component — keep the Convex mutation, just restyle the buttons

**Typing indicator** (`components/chat/thinking-indicator.tsx`):
- Same layout as assistant message: `<EggbertLogo size={28} />` + bubble
- Bubble: `bg-white border border-border px-4 py-3 flex items-center gap-1.5`
- Three dots: `w-1.5 h-1.5 rounded-full bg-primary animate-bounce-dot`
  - Delays: 0ms, 200ms, 400ms via inline style

**Chat input** (keep existing logic, restyle):
- Container: `px-5 pb-5 pt-3 border-t bg-white`
- Max-width wrapper: `max-w-[720px] mx-auto`
- Suggestions row (when empty): `flex flex-wrap gap-1.5 mb-2.5`
  - Each: `px-3 py-1 rounded-full border text-[12px] text-muted-foreground hover:border-primary cursor-pointer`
- Input+send row: `flex items-end gap-2.5`
- Textarea: `flex-1 px-3.5 py-3 rounded-[10px] resize-none border-[1.5px] border-violet-200 focus:border-primary text-[14px] leading-relaxed outline-none`
- Send button: `w-11 h-11 rounded-[10px] bg-primary text-white flex items-center justify-center flex-shrink-0`
- Disclaimer: `text-[11px] text-muted-foreground text-center mt-2`

---

### 4. ADMIN DASHBOARD

File: `app/admin/dashboard/page.tsx` + component files.

Keep all existing Convex queries. The changes are purely visual — more charts, richer layout.

**Page layout:** `flex flex-col gap-5 p-8 bg-[#F4F0FA]`

**`<AdminHeader>` component** (shared across all admin pages):
```tsx
// padding: 24px 32px 20px, bg-white, border-bottom
// Left: <h1> title + <p> subtitle
// Right: actions slot
```

**KPI cards row:** `flex gap-3.5` — 5 cards:
1. Queries Today — value `#57068C`
2. Fallback Rate — value `#16A34A` (green = good when low)
3. Positive Feedback — value `#57068C`
4. Avg Response — value `#1D4ED8`
5. Docs Indexed — default foreground

Each `StatCard`: `flex-1 bg-white rounded-xl border p-[22px]`
- Label: `text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground mb-2`
- Value: `text-[28px] font-bold tracking-tight` (colored per card)
- Delta row: `flex items-center gap-1.5 text-xs mt-1.5`
  - Up delta: `text-green-600 font-semibold`, Down: `text-red-600 font-semibold`

**Trend charts row:** `flex gap-3.5` — 3 sparkline cards (use existing `QueryVolumeChart` pattern with Recharts `AreaChart`):
- Query Volume (purple)
- Fallback Rate % (amber)
- Positive Feedback % (green)

**NEW: Hourly activity chart** (`components/admin/hourly-chart.tsx`):
- Full-width card: `bg-white rounded-xl border p-5`
- Title: "Queries by Hour of Day", subtitle: "Average over last 7 days · Peak hours in purple"
- Use Recharts `BarChart` — 24 bars (midnight→11pm)
- Active hours (8am–5pm): `fill="#57068C" opacity={0.85}`
- Other hours: `fill="#DDD6FE" opacity={0.55}`
- X-axis labels: 12a, 2a, 4a... every 2 hours

**NEW: Two-column row:**
- Left: Top Questions (`TrendingQuestions` component, add rank numbers + horizontal progress bars)
- Right: Most-Cited Documents (`components/admin/doc-citations-chart.tsx`) — horizontal bars per doc, colored by type

**Recent Queries table:** keep `UnansweredQueue` but rename to recent queries, add Status + Feedback columns.

---

### 5. ADMIN DOCUMENTS

File: `app/admin/documents/page.tsx`

**State additions:**
```tsx
const [selected, setSelected] = useState<Set<string>>(new Set());
const [customTypes, setCustomTypes] = useState<Record<string, {bg: string; text: string; accent: string}>>({});
const [previewDoc, setPreviewDoc] = useState<Doc | null>(null);
const [showNewCategory, setShowNewCategory] = useState(false);
```

**Table changes:**
- Add checkbox column (leftmost): `<input type="checkbox">` with `accent-primary`
- Replace the row icon: use `<DocTypeIcon>` instead of a generic file icon
- Remove the thumbnail column entirely

**`<DocTypeIcon>` component** (`components/admin/doc-type-icon.tsx`):
```tsx
// Colored rounded square (36x36, rounded-lg)
// Background: typeColor.light (e.g. #EDE9FE for Syllabus)
// Border: 1px solid typeColor.accent + "22" (22% opacity)
// Inside: SVG file icon with typeColor.accent fill + first letter of type as text
// cursor-pointer — clicking opens preview drawer
```

Type color map:
```ts
const TYPE_COLORS = {
  Syllabus:     { bg: "#EDE9FE", text: "#5B21B6", accent: "#57068C", light: "#EDE9FE" },
  "Lab Manual": { bg: "#DBEAFE", text: "#1D4ED8", accent: "#1D4ED8", light: "#DBEAFE" },
  Lecture:      { bg: "#F0FDF4", text: "#15803D", accent: "#15803D", light: "#F0FDF4" },
  Lab:          { bg: "#FEF3C7", text: "#B45309", accent: "#B45309", light: "#FEF3C7" },
  Rubric:       { bg: "#FFF1F2", text: "#BE123C", accent: "#BE123C", light: "#FFF1F2" },
};
```

**Bulk action bar** (appears when `selected.size > 0`):
```
flex items-center gap-2.5 px-4 py-3 rounded-[10px] bg-violet-100 border border-violet-200
```
- "{N} selected" label — `text-sm font-bold text-primary`
- Divider: `w-px h-4 bg-violet-200`
- "Re-index all" button: `bg-primary text-white text-xs font-bold px-3 py-1.5 rounded-lg`
- "Change type…" select: `border border-violet-200 bg-white text-xs text-primary font-bold rounded-lg px-3 py-1.5`
- "Delete" button: `border border-red-200 bg-red-50 text-red-600 text-xs font-bold px-3 py-1.5 rounded-lg`
- "✕ Clear" right-aligned: `text-xs text-muted-foreground ml-auto`

**`<DocPreviewDrawer>` component** (`components/admin/doc-preview-drawer.tsx`):
- Fixed overlay: `fixed inset-0 z-50 flex`
- Backdrop: `flex-1 bg-black/30` — click to close
- Drawer: `w-[460px] bg-white border-l flex flex-col animate-slide-in-right`
- Header: document name + type/status badges + close button
- Body (scrollable):
  - Full-size doc preview (SVG mockup of a page, portrait or landscape depending on doc type)
  - 2x2 metadata grid cards: File Size, Uploaded, Chunks Indexed, Format
  - Sample indexed chunk with left border accent
- Footer: Re-index + Download + Delete buttons

**`<NewCategoryModal>` component** (`components/admin/new-category-modal.tsx`):
- Fixed centered overlay
- Modal: `w-[360px] bg-white rounded-2xl p-7 shadow-2xl`
- Name input, color preset swatches (8 colors) + `<input type="color">`
- Live preview badge
- Cancel + Create buttons

**"Add type" filter button:**
`text-[13px] text-primary border border-dashed border-violet-200 rounded-full px-3 py-1 flex items-center gap-1 cursor-pointer`

---

### 6. ADMIN QUERY REVIEW (NEW ROUTE)

**Route:** `app/admin/review/page.tsx`

Add to admin nav in `app/admin/layout.tsx`:
```tsx
{ href: "/admin/review", label: "Query Review", icon: Star }
```

**Layout:** `flex flex-1 overflow-hidden` (no scroll on outer — split pane)

**Left pane** (360px wide, `border-r bg-white flex flex-col`):
- Filter tabs row: "Needs Review {N}" | "Corrected {N}" | "All {N}" — pill buttons
- List of queries (scrollable): each item `px-[18px] py-3.5 border-b cursor-pointer border-l-[3px]`
  - Selected: `border-l-primary bg-violet-50`
  - Unselected: `border-l-transparent hover:bg-gray-50`
  - Content: question text (font-semibold), badges (Fallback, 👎), timestamp
  - Status badge: "Review" (red) or "Fixed" (green)

**Right pane** (flex-1, scrollable):
- When nothing selected: centered empty state with file icon
- When selected:
  - Question text header in gray bg strip
  - "Eggbert's Answer" section with red-tinted box (if needs review) or green (if corrected)
  - "Write Correction" textarea with `border-violet-200 focus:border-primary`
  - "Pin Sources" section — pill buttons for each doc, toggle selected state
  - Info callout: `bg-blue-50 border-blue-200 text-blue-800` explaining corrections feed back into retrieval
  - "Save Correction" button (turns green with checkmark on save) + "Dismiss" button

**Data source:** Use `api.analytics.getUnansweredQueue` for flagged queries. Add new Convex mutations:
- `api.corrections.save({ queryId, correctedAnswer, sources })` — saves correction
- `api.corrections.dismiss({ queryId })` — marks dismissed

---

### 7. ADMIN PLAYGROUND

**Route:** `app/admin/playground/page.tsx` (rename/extend `app/admin/settings/page.tsx` RAG section)

Add to admin nav:
```tsx
{ href: "/admin/playground", label: "Playground", icon: FlaskConical }
```

**Layout:** `flex flex-1 overflow-hidden`

**Left config panel** (280px, `bg-gray-50 border-r p-5 flex flex-col gap-5 overflow-y-auto`):
- Query textarea
- Top-K slider (1–20)
- MQ Expansions slider (1–8)
- LLM Rerank toggle (custom pill toggle: `w-10 h-[22px] rounded-full bg-primary` with white circle)
- "Run Query" button: `w-full bg-primary text-white font-bold rounded-lg py-2.5`
  - Loading state: spinner icon + "Running…"

**Right results pane** (flex-1, scrollable, `p-6 flex flex-col gap-5`):
- "Multi-Query Expansion" card: each expanded query in a `bg-violet-50 border rounded-lg` row with `Q1`, `Q2`... prefix in monospace
- "Retrieved Chunks" card: each chunk has rank circle, doc name + page, vec score + rrf score (monospace), preview text
  - Rank 1: `bg-primary text-white rounded-lg`; others: `bg-violet-100 text-primary`

**Data source:** Create `api.playground.testQuery` Convex action that runs the full retrieval pipeline and returns expanded queries + chunks with scores.

---

### 8. ADMIN SYSTEM HEALTH (NEW ROUTE)

**Route:** `app/admin/health/page.tsx`

Add to admin nav:
```tsx
{ href: "/admin/health", label: "System Health", icon: Activity }
```

**Layout:** `flex flex-col gap-6 p-8`

**Overall status banner:**
- Green: `border-green-400 bg-green-50` — "All systems operational"
- Amber: `border-amber-400 bg-amber-50` — "{N} service degraded"
- Status circle icon (36px), description

**Service cards grid:** `grid grid-cols-2 gap-4`

Each service card: `bg-white border rounded-xl p-5`
- Header: service name + role text + status badge (pill with colored dot)
- Metrics row: Latency + Uptime in monospace

Services to show:
```ts
[
  { name: "Claude Sonnet 4.5",    role: "Answer generation",    status: "healthy"  },
  { name: "Claude Haiku 4.5",     role: "Query expansion · Reranking", status: "healthy" },
  { name: "Qwen3-Embedding-8B",   role: "Vector embeddings (OpenRouter)", status: "healthy" },
  { name: "Convex Database",      role: "Document store + vector search", status: "healthy" },
  { name: "Clerk Auth",           role: "Admin authentication", status: "healthy"  },
  { name: "OpenRouter API",       role: "Model routing",        status: "degraded" },
]
```

**Data source:** Create `api.health.checkServices` Convex action that pings each service and returns status + latency.

**Event log:** `bg-white border rounded-xl overflow-hidden`
- Table rows: `level` badge (INFO/WARN/ERROR in monospace) + message + timestamp

---

### 9. ADMIN SETUP CHECKLIST (NEW ROUTE)

**Route:** `app/admin/setup/page.tsx`

Add to admin nav:
```tsx
{ href: "/admin/setup", label: "Setup", icon: CheckSquare }
```

**Layout:** `flex flex-col gap-6 p-8`

**Hero progress banner:** `bg-white border rounded-2xl p-7 flex items-center gap-8`
- Left: SVG circular progress ring (90px). Use a `<circle>` with `stroke-dashoffset` calculated from `2 * Math.PI * 38 * (1 - pct / 100)`. Transform: `rotate(-90 45 45)`.
  - Ring fill: `#57068C` (or `#16A34A` when 100%)
  - Track: `#F3F4F6`
- Center: title + subtitle + horizontal progress bar `h-2 rounded-full bg-gray-100`
- Right: "Next up" card showing next incomplete step title

**Two-column layout** (steps + sidebar):
```
flex gap-6 items-start
├── flex-1          (steps list)
└── w-[280px]       (right cards)
```

**Steps list:** each step `bg-white border rounded-xl p-[18px] flex gap-3.5`
- Checkbox: `w-6 h-6 rounded-md border-2` — checked: `bg-green-500 border-green-500`; unchecked: `border-violet-300`
- Step number: `text-[11px] font-bold text-gray-400 font-mono`
- Title: `text-[14px] font-bold` — done: `line-through text-gray-400`; active: `text-foreground`
- "Done" badge when complete: `bg-green-50 text-green-700 text-[10px] font-bold px-1.5 py-0.5 rounded-full`
- Description: `text-[13px] text-muted-foreground leading-relaxed`
- Stat: monospace, muted
- Action link: `text-[12px] text-primary font-bold cursor-pointer` → navigates to relevant page

**Right sidebar cards:**
1. "Platform at a glance" — 4 stat rows (label + value in large monospace)
2. "Tips for better answers" — 4 tip blocks with title + description
3. "Share with students" — URL display + Copy Link button in `bg-primary text-white`

---

## Eggbert Character — `components/ui/eggbert-logo.tsx`

```tsx
interface EggbertLogoProps {
  size?: number;
  bg?: string;
}

export function EggbertLogo({ size = 32, bg = "#57068C" }: EggbertLogoProps) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50% 50% 45% 45%",
        background: bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg
        width={size * 0.6}
        height={size * 0.6}
        viewBox="0 0 22 22"
        fill="none"
      >
        <circle cx="8" cy="12" r="2" fill="white" opacity="0.9" />
        <circle cx="14" cy="12" r="2" fill="white" opacity="0.9" />
        <path
          d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3"
          stroke="white"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z"
          stroke="white"
          strokeWidth="1.4"
          fill="none"
        />
      </svg>
    </div>
  );
}
```

---

## Admin Nav Updates — `app/admin/layout.tsx`

```tsx
import {
  BarChart3, FileText, Star, FlaskConical,
  Activity, CheckSquare, Settings
} from "lucide-react";

const navItems = [
  { href: "/admin/dashboard",  label: "Dashboard",     icon: BarChart3     },
  { href: "/admin/documents",  label: "Documents",     icon: FileText      },
  { href: "/admin/review",     label: "Query Review",  icon: Star          },
  { href: "/admin/playground", label: "Playground",    icon: FlaskConical  },
  { href: "/admin/health",     label: "System Health", icon: Activity      },
  { href: "/admin/setup",      label: "Setup",         icon: CheckSquare   },
  { href: "/admin/settings",   label: "Settings",      icon: Settings      },
];
```

---

## Auth / Login Page

The current Clerk-hosted sign-in at `app/(auth)/sign-in/[[...sign-in]]/page.tsx` shows the default Clerk modal. Replace with a custom two-panel page:

**Left panel** (420px, `bg-[#57068C]`, full height):
- NYU logo (`/eg-logo.png`, width 170px)
- Eggbert intro: `<EggbertLogo size={52} bg="rgba(255,255,255,0.15)" />` + "Meet Eggbert" heading
- Feature list (4 bullet points with white circles)
- Bottom label: "NYU TANDON SCHOOL OF ENGINEERING · EG 1004"

**Right panel** (flex-1, centered):
- "Sign in to Eggbert" heading
- Role toggle: Student / Faculty+Staff (drives which Clerk redirect happens)
- "Continue with NYU SSO" button (Google SSO style, `w-full border rounded-lg`)
- Divider + email/password form
- Note: Students → redirect to `/`, Faculty → redirect to `/admin/dashboard`

Use Clerk's `<SignIn>` component with `appearance` prop to style, or use `useSignIn()` hook with a fully custom form.

---

## Assets

| Asset | Source | Destination |
|---|---|---|
| `assets/eg-logo.png` | This handoff package | `public/eg-logo.png` |

The logo is a white-on-transparent PNG. It renders correctly on the purple sidebar background.

---

## Implementation Order (suggested)

1. **Tokens** — update `globals.css` + font in `layout.tsx`
2. **EggbertLogo** — create `components/ui/eggbert-logo.tsx`
3. **Shared sidebar** — restyle both layout files
4. **Chat empty state** — `chat-empty-state.tsx`
5. **Chat messages** — `chat-message.tsx` + `thinking-indicator.tsx`
6. **Fallback message** — `components/chat/fallback-message.tsx`
7. **Admin shell** — `app/admin/layout.tsx` nav additions
8. **Dashboard** — new chart components + KPI restyle
9. **Documents** — DocTypeIcon + bulk ops + drawer + new category modal
10. **Query Review** — new route + Convex mutations
11. **Playground** — new route + Convex action
12. **Health** — new route + Convex action
13. **Setup Checklist** — new route
14. **Login page** — custom Clerk sign-in

---

## Color Quick Reference

| Token | Value | Usage |
|---|---|---|
| NYU Violet | `#57068C` | Primary, sidebar bg, buttons, active states |
| Violet Light | `#EDE9FE` | Hover backgrounds, source badges |
| Violet Pale | `#F9F7FC` | Page background (chat) |
| Page BG | `#F4F0FA` | Admin page background |
| Muted Violet | `#C4A8E0` | Sidebar secondary text |
| Border | `#E5E7EB` | Card/input borders |
| Muted | `#6B7280` | Secondary text |
| Green | `#16A34A` | Success, positive feedback |
| Amber | `#F59E0B` | Warnings, fallback |
| Red | `#DC2626` | Errors, destructive |
| Blue | `#1D4ED8` | Lectures, response time |

---

## Typography Quick Reference

| Element | Size | Weight | Family |
|---|---|---|---|
| Page title (h1) | 22px | 700 | DM Sans |
| Section heading | 15–16px | 700 | DM Sans |
| Body text | 14–15px | 400 | DM Sans |
| Small labels | 11–13px | 400–600 | DM Sans |
| CAPS labels | 11px | 700 | DM Sans, letter-spacing 0.06em |
| Monospace values | 13–16px | 400–700 | DM Mono |
| Chat messages | 15px | 400 | DM Sans, line-height 1.65 |
| Sidebar text | 12–14px | 400–700 | DM Sans |
| Sidebar small | 10–11px | 400 | DM Sans |
