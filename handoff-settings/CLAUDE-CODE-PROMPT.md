# Claude Code Prompt — Settings Page

Paste the following into Claude Code (in your project root) to implement the EG Platform Settings page.

---

## Prompt

> I'm building the **Admin Settings page** for my EG Platform app (NYU Tandon EG 1004 — RAG-powered Q&A, assistant named Eggbert). I have a finished design that I want you to translate into this codebase.
>
> **Reference files:**
> - `handoff-settings/SPEC.md` — full specification (layout, fields, defaults, copy, API shape, design tokens, behavior)
> - `handoff-settings/source/eg-settings.jsx` — the design as React/JSX with inline styles. **This is reference only** — do not copy it verbatim, do not import it. Use it to read exact colors, spacing, copy, and component composition.
> - `handoff-settings/settings-reference.png` — rendered screenshot of the finished design
>
> **What I want you to do, in order:**
>
> 1. **Survey the codebase first.** Look at how other admin pages are structured. Identify:
>    - The styling system (Tailwind / shadcn / CSS modules / styled-components / etc.)
>    - The component library (what's already built — Card, Button, Input, Slider, Toggle/Switch, etc.)
>    - The routing setup and where admin pages live
>    - The data-fetching pattern (React Query / SWR / server components / loaders)
>    - The form pattern (react-hook-form / formik / uncontrolled / etc.)
>    - The auth / role-guard pattern for admin-only routes
>
>    **Match the existing patterns.** Do not introduce new dependencies unless you genuinely need to.
>
> 2. **Read SPEC.md end-to-end** and then read `source/eg-settings.jsx`. Confirm you understand the page structure (8 cards, 2-column grid with full-width spans on cards 1, 2, 7, 8) before writing code.
>
> 3. **Wire the API contract.** If `GET /api/admin/settings` and `PATCH /api/admin/settings` don't exist, add them — see SPEC.md §"State & API contracts" for the type. Include the role check (admin only). The Danger Zone actions (`/api/admin/reembed`, `/api/admin/cache/clear`, `/api/admin/history/wipe`) also need stubs if missing — wipe must require `confirm: "EG 1004"` in the body.
>
> 4. **Build the page** at `/admin/settings` with all 8 cards in the order specified. Use the codebase's existing components for Card, Button, Input, Slider, Switch, etc. If a control doesn't exist (segmented control, lavender info pill, slider with value badge, danger row), build it as a small reusable component in your usual `components/` location.
>
> 5. **Match the design exactly** for:
>    - Copy (labels, hints, descriptions, button text)
>    - Defaults (all values in SPEC tables)
>    - Brand purple `#57068C`, lavender wash `#F4F0FA`, inset `#F9F7FC`
>    - Card structure, layout, spacing rhythm
>    - Toggle / slider visual styling (brand purple track, white thumb)
>
> 6. **Implement the dirty-state logic** for the Save bar: Save disabled until a field changes; on success show `✓ Saved` for 2s and clear dirty state. Validate per SPEC §"Behavioral details" before save.
>
> 7. **Implement the Wipe history confirmation modal** — user must type `EG 1004` to enable the destructive button.
>
> 8. **Don't touch other parts of the app** unless required. If you must change shared code (e.g. add an admin route guard), tell me before making the change.
>
> When you're done, list:
> - The files you created or modified
> - Any decisions where you deviated from SPEC and why
> - What you stubbed vs wired to real backend
> - One thing I should test first to confirm the page works

---

## Tips

- If your codebase uses **Tailwind**, the brand purple should land as a custom color (e.g. `nyu-purple`) in your config rather than scattered hex values. SPEC.md has the full token list.
- If your codebase uses **shadcn**, most controls (Card, Switch, Slider, Input, Button) are already there — just configure the slider track to use the brand color.
- The 6-column grid in Course Info will collapse awkwardly below ~1100px — if your admin layout supports narrower viewports, add a `grid-cols-2 md:grid-cols-3 lg:grid-cols-6` responsive step.
- The sliders, segmented control, and lavender toggle pills are the patterns that recur most — building them as reusable components first will speed up the rest of the page and any future admin settings work.
