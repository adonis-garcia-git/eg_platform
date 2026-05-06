# Bulk Upload Through the Admin UI — Options

Notes on adding a "bulk upload" button to the admin Documents page that does what `scripts/ingest-folder.ts` currently does, but from the browser. Decided to defer for now; this is the reference for when we revisit.

## The blocker

**LibreOffice doesn't run in browsers.** No production-ready WASM build exists (the experimental ones are 100MB+ and barely functional). So the DOCX/PPTX/DOC/PPT/RTF/ODT/ODP normalize-to-PDF step — which today happens locally via `soffice --headless` — can't happen client-side.

In the current EG 1004 corpus that's ~125 of 138 files. A browser-only bulk-upload would skip 90% of what we actually need to ingest.

## What IS feasible in the browser (no infra needed)

- Folder picker (`<input type="file" webkitdirectory>`) or drag-and-drop with `DataTransfer.items` to recursively walk dropped folders
- SHA-256 hashing (`crypto.subtle.digest`)
- Spreadsheet → markdown (SheetJS works browser-side as-is — same code as `lib/spreadsheet-to-markdown.ts`)
- Zip → manifest (swap `adm-zip` for `JSZip`, same logic as `lib/zip-to-manifest.ts`)
- PDF/TXT/MD straight pass-through uploads
- Convex storage signed-URL upload via `fetch`

## Three paths forward

### Path A: Limited browser bulk upload (~1 day)

Build the UI. It handles PDFs, zips, spreadsheets, text files. DOCX/PPTX show up in the file list with a "skipped — use ingest script for these" badge.

**When this is the right call:**
- Staff are uploading isolated incremental docs throughout the semester (e.g., updated syllabus PDF, scanned policy doc)
- Most one-off uploads are already PDFs anyway
- We accept the DOCX/PPTX limitation as a known gap

**Implementation sketch:**
- New route: `/admin/documents/bulk` (or modal on `/admin/documents`)
- Component: drag-drop zone + file-list staging area
- Per-file: detect type → run browser-side normalizer (xlsx → md, zip → manifest) → SHA-256 → upload → call `documents.createFromLocal`
- Progress UI: per-file status badges (queued/uploading/ingested/skipped/failed)
- Reuse the existing `documents.createFromLocal` mutation — it doesn't care whether the caller is the script or the browser, as long as `INGEST_SECRET` is passed. (Could also add an admin-Clerk-gated variant so the browser doesn't need the secret in JS — see "Auth" below.)

**Auth note:** the current `createFromLocal` mutation is gated by `INGEST_SECRET`, which is fine for a CLI tool but bad for browser-side code (anyone with devtools can read it). For browser bulk upload, add a parallel mutation `createFromLocalAdmin` that uses the existing Clerk `requireAdmin` gate instead. Same handler logic, different auth check.

### Path B: Server-side LibreOffice worker (~2–3 days)

The "real" answer if bulk upload via the UI needs to handle the full DOCX/PPTX corpus.

**Architecture:**
- Browser uploads the original DOCX directly to Convex storage (no client-side normalization)
- Browser calls a Convex mutation that enqueues a "convert + ingest" job
- A separate worker container — running on Render, Fly.io, or Railway (~$5–10/mo) — polls the queue, downloads the original from Convex storage, runs `soffice` headlessly, uploads the resulting PDF, then triggers the existing `processDocument` chunk pipeline
- Status updates flow back via the `documents.status` field, which the admin UI already polls

**Why not Vercel functions:** Vercel's standard function runtimes don't include LibreOffice. Could theoretically use Fluid Compute with a custom Docker image, but that's ~600MB and slow cold starts. A standalone worker on a different host is simpler.

**Why not Convex actions:** Convex's V8 runtime can't spawn child processes. Even in `"use node"` mode, the managed environment doesn't have LibreOffice and you can't install it.

**Trade-offs:**
- Pros: full DOCX/PPTX support in the browser, no terminal needed
- Cons: extra service to operate, a queue (Convex Queues, Redis, or a polling pattern), failure modes (worker dies, queue backs up), monthly cost

### Path C: Paid conversion API (~3 hours, ongoing $$)

Wire up CloudConvert, Aspose, or Adobe API instead of self-hosted LibreOffice.

- Browser uploads DOCX → backend forwards to conversion API → API returns PDF → upload to Convex storage → continue with existing pipeline
- Cost: ~$0.01–0.03 per conversion. For 200 docs × 1 ingest = $2–6. Manageable but ongoing.
- Easier infra than path B (no worker to operate)
- Worse unit economics if usage scales (each upload costs money forever)

## Recommendation order

1. **Now:** stick with `scripts/ingest-folder.ts`. Local script handles everything, runs in 5 min per semester, costs nothing.
2. **First UI iteration:** path A. Lets staff drag-drop incremental PDFs/spreadsheets without touching the terminal. Most common use case.
3. **If/when staff complain about the DOCX/PPTX gap:** path B. The proper answer; defer until the pain is real.
4. **Probably never:** path C. Only revisit if path B's operational overhead is unacceptable.

## What we already have that path A would reuse

- `lib/spreadsheet-to-markdown.ts` — works browser-side as-is (SheetJS is isomorphic)
- `lib/zip-to-manifest.ts` — port to `JSZip` (3-line change)
- `lib/auto-tag-rules.ts` — pure JS, works browser-side
- `documents.createFromLocal` mutation — keep gated by `INGEST_SECRET` for the script, add `createFromLocalAdmin` for browser
- `documents.classifyUncategorized` action — already callable from browser; auth pattern matches admin
- `documents.setCategoriesBulk` — same, just needs an admin-auth variant

So path A is mostly UI + plumbing on top of what's already done.
