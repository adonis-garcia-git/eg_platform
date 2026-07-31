# Continuous Google Drive Sync

A designated Drive folder is the living source of truth for a course's
corpus. A Convex cron polls the Drive Changes API, diffs the folder against
the documents in Convex, and applies adds / edits / renames / removals
through the existing ingest pipeline. Applied changes invalidate the course
semantic cache, which in turn schedules the prewarm re-run — so student
answers always reflect the current course documents.

This is the *continuous* counterpart to the one-shot
[`scripts/ingest-drive.ts`](../scripts/ingest-drive.ts) flow documented in
[DRIVE_INGEST_SETUP.md](./DRIVE_INGEST_SETUP.md). Both share the same
extract → chunk → embed pipeline; only the trigger differs.

## Moving parts

| Layer | File | Role |
| --- | --- | --- |
| Delta engine (pure) | `lib/drive-sync/engine.ts` | Diffs Drive state vs. Convex docs → a `SyncPlan`; mass-deletion safety rail. Fully unit-tested against a mock. |
| Drive client interface | `lib/drive-sync/types.ts` | `DriveClient` abstraction so the engine needs no real credentials to test. |
| Real client | `lib/drive-sync/google-client.ts` | Drive v3 REST via a service-account JWT signed with `node:crypto`. Every call timeboxed (20s, one retry) via `lib/drive-sync/timebox.ts`. |
| Mock client | `lib/drive-sync/mock.ts` | In-memory Drive reproducing the Changes API's observable quirks (folder trash emits no descendant changes → forces full reconcile). |
| Sync action | `convex/driveSync.ts` (`"use node"`) | Cron/​"Sync now" entry point. Takes the run lock, collects a plan, applies the rail, applies the plan, invalidates the cache. |
| Document ops | `convex/driveSyncDocs.ts` | Insert / atomic-swap / rename / adopt / remove mutations. |
| Per-course state | `convex/driveSyncState.ts` + `driveSyncState` table | Folder id, enable flag, delta page token, status, last-run stats, held removals. Admin configure / sync-now / confirm / dismiss. |
| Admin UI | `components/admin/drive-sync-strip.tsx`, `document-table.tsx`, `doc-preview-drawer.tsx` | Status strip, paused banner, Drive badge + read-only affordances. |

## Key invariants

- **Atomic chunk swap.** A modification re-ingests into `pending: true`
  chunks, then `driveSyncDocs.activateSwap` clears the flag on the new chunks
  and deletes the old ones in one transaction. Retrieval (`convex/search.ts`,
  `convex/playground.ts`) skips `pending` chunks, so a half-indexed document
  is never visible. A failed re-ingest drops the staged chunks; the live
  document is untouched.
- **Token advances only after a cycle records its outcome**, so a crashed run
  replays its delta. Every apply step is idempotent (deduped on
  `driveFileId`).
- **Mass-deletion rail.** If one cycle would remove >40% of the course's
  documents (manual docs counted in the denominator), removals are held and
  the course is marked `paused_for_review`; adds/edits still apply. The admin
  confirms (apply the held removals) or dismisses (detach the docs to
  `source: "manual"`).
- **Provenance.** `documents.source` is `"manual"` or `"drive"`. While sync
  is enabled, drive-linked docs are read-only in the admin UI; the backend
  also rejects rename/delete on them (`assertNotDriveManaged`). Disabling
  sync releases them.
- **Periodic full reconcile.** Every 24h a cycle does a full folder listing
  instead of a delta, as a safety net against any missed change.

## Credential to provision

The sync needs a Google service-account JSON key with read access to the
course folder, provided to the **Convex deployment** (not just `.env.local`,
because the sync runs inside a Convex action):

```bash
npx convex env set GOOGLE_SERVICE_ACCOUNT_JSON "$(cat ~/.config/eg-platform/drive-sa.json)"
```

Create the service account and share the folder with its email exactly as in
[DRIVE_INGEST_SETUP.md](./DRIVE_INGEST_SETUP.md) Parts 1–2. The folder id is
configured per course from the Documents page ("Connect folder"), not via an
env var. Without this credential the cron records a clear error on the status
strip and applies nothing — it never fails silently.

The prewarm re-run also needs `APP_ORIGIN` + `EVAL_SECRET` on the Convex
deployment (already required by the eval cron; see the root `CLAUDE.md`).
