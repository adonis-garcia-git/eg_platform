# AI Elements Migration — Done (with one caveat)

**Status:** Substantive migration complete. The renderer is now driven entirely
by the AI SDK v6 `message.parts` array; sources and follow-up suggestions
travel through the stream as structured `data-*` parts; nothing is parsed out
of the rendered text any more. The one piece deferred is the swap of
`react-markdown` for the AI Elements `<Response>` component — the
`elements.ai-sdk.dev` registry was returning 404 for that component when this
work landed, and the homegrown markdown render is functionally fine. Revisit
when the registry is reachable.

---

## What shipped

### Stream contract (`app/api/chat/route.ts`)
- The streaming path now wraps `streamText` in `createUIMessageStream` so
  custom data parts can be appended after the text deltas finish.
- After `streamText` resolves, the route writes:
  - `data-sources` — `{ sources: [{ documentTitle, page?, snippet }] }`
  - `data-followups` — `{ suggestions: string[] }` (parsed once, server-side)
  - a final `finish` part.
- Persisted assistant text now has the `FOLLOW_UP_SUGGESTIONS:` line stripped
  before going into Convex; follow-ups exist only as a stream-only data part
  (they're ephemeral by design).
- The cached-response path follows the same pattern: cleaned text + sources
  (when available) + follow-ups.

### Persistence (`components/chat/chat-interface.tsx`)
- When historical messages load from Convex, the reshape into `UIMessage`
  now appends a `data-sources` part for assistant rows whose Convex `sources`
  field is populated. Source badges render on history loads, not just live.

### Renderer (`components/chat/chat-message.tsx`)
- Iterates `message.parts`. Text parts join into the body; `data-sources`
  parts feed `<SourceBadge>` rows; `data-followups` parts feed the existing
  follow-up suggestion buttons.
- Removed `parseSuggestions` regex hack. Removed `getTextContent`; replaced
  with `joinTextParts` that follows the AI SDK part shape strictly.
- `isFallback` continues to dual-check (text prefix or `data-fallback` part /
  `metadata.fallback`); unchanged.

### New component
- `components/ui/source-badge.tsx` per the README §3 spec — pill with
  `FileText` icon + truncated `documentTitle` + optional `p.{page}` suffix.
  Active and onClick affordances are wired but not used yet; expansion of
  the cited snippet on click is a follow-up if you want it.

---

## Caveat: AI Elements `<Response>` component

The validator's `Use AI Elements for safe, streaming-aware AI message
rendering` recommendation maps to the `<Response>` component from
`https://elements.ai-sdk.dev`. As of this work, attempting
`npx ai-elements@latest add response` returns:

```
Error: The item at https://elements.ai-sdk.dev/api/registry/response.json
was not found.
```

So the component isn't currently reachable via the CLI. We kept
`react-markdown + remark-gfm` for now. When the registry is reachable, the
swap is a one-file change: replace the `<ReactMarkdown>` block in
`components/chat/chat-message.tsx` with `<Response>{text}</Response>`.

---

## Future work (still nice-to-have)

- Real "expand cited snippet" UX on `<SourceBadge>` click. The component
  already accepts `active` and `onClick` props; wire them to a popover or
  inline expansion in the bubble.
- `toolCallStreaming` / reasoning parts. Not applicable today — we don't use
  tools or reasoning models — but the renderer's part-iteration design now
  makes adding them a small follow-up rather than a refactor.
- Switch to `<Response>` from AI Elements when the registry comes back; that
  gives us streaming-aware markdown reflow correctness for free.
