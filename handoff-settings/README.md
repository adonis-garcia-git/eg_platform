# EG Platform — Settings Page Handoff

Drop this folder into your repo root (or anywhere your Claude Code instance can read it from) and follow `CLAUDE-CODE-PROMPT.md`.

## Contents

| File | Purpose |
|---|---|
| `CLAUDE-CODE-PROMPT.md` | The prompt to paste into Claude Code |
| `SPEC.md` | Full implementation spec — layout, fields, defaults, copy, API shape, design tokens, behavior |
| `source/eg-settings.jsx` | The finished design as React/JSX with inline styles (reference only — do not import) |
| `source/eg-logo.png` | NYU Tandon General Engineering logo (white on transparent) |
| `settings-reference.png` | Rendered screenshot of the finished settings page |

## Workflow

1. Open this folder in your repo.
2. Open Claude Code.
3. Paste the prompt from `CLAUDE-CODE-PROMPT.md`.
4. Claude Code surveys your codebase, reads `SPEC.md` and `source/eg-settings.jsx`, then implements the page using your existing styling system and components.

The design is the source of truth — copy, defaults, colors, layout, and behavior all live in `SPEC.md`. The JSX file is reference for visual style only; don't import it directly.
