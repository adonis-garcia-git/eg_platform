/**
 * Drive ingestion script — pulls all supported docs from a Google Drive folder
 * (recursively), uploads them to Convex storage, and triggers the RAG ingestion
 * pipeline via the gated `documents.createFromDrive` mutation.
 *
 * Run:
 *   npx tsx scripts/ingest-drive.ts --course <courseId> [--folder <id>] [--dry-run] [--category <name>]
 *
 * Required env vars:
 *   GOOGLE_SERVICE_ACCOUNT_JSON   Path to a service-account JSON key file, OR
 *                                 the raw JSON itself.
 *   GOOGLE_DRIVE_FOLDER_ID        Default Drive folder ID (overridable via --folder).
 *   CONVEX_URL                    e.g. https://<deployment>.convex.cloud
 *                                 (NEXT_PUBLIC_CONVEX_URL also accepted).
 *   INGEST_SECRET                 Shared secret matching the value configured on
 *                                 the Convex deployment (`npx convex env set
 *                                 INGEST_SECRET <value>`).
 *
 * Notes:
 * - Service account must have read access to the target Drive folder (share the
 *   folder with the SA's email).
 * - Google Docs are exported as PDF before upload.
 */

import { readFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { google, drive_v3 } from "googleapis";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { zipToManifest } from "../lib/zip-to-manifest";

// ── CLI parsing ───────────────────────────────────────────────

type Args = {
  courseId: string;
  folder?: string;
  dryRun: boolean;
  category?: string;
};

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const out: Args = { courseId: "", dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--course") out.courseId = argv[++i];
    else if (a === "--folder") out.folder = argv[++i];
    else if (a === "--dry-run") out.dryRun = true;
    else if (a === "--category") out.category = argv[++i];
    else if (a === "--help" || a === "-h") {
      printUsageAndExit(0);
    } else {
      console.error(`Unknown arg: ${a}`);
      printUsageAndExit(1);
    }
  }
  if (!out.courseId) {
    console.error("Missing required --course <courseId>");
    printUsageAndExit(1);
  }
  return out;
}

function printUsageAndExit(code: number): never {
  console.log(
    "Usage: npx tsx scripts/ingest-drive.ts --course <courseId> [--folder <id>] [--dry-run] [--category <name>]"
  );
  process.exit(code);
}

// ── Env + clients ─────────────────────────────────────────────

function requireEnv(name: string, fallback?: string): string {
  const v = process.env[name] ?? (fallback ? process.env[fallback] : undefined);
  if (!v) {
    console.error(
      `Missing required env var: ${name}${fallback ? ` (or ${fallback})` : ""}`
    );
    process.exit(1);
  }
  return v;
}

function loadServiceAccount(raw: string): Record<string, unknown> {
  // Allow either raw JSON or a path
  const trimmed = raw.trim();
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed);
  }
  return JSON.parse(readFileSync(trimmed, "utf-8"));
}

// ── Drive helpers ─────────────────────────────────────────────

const SUPPORTED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "application/vnd.google-apps.document",
  "application/zip",
  "application/x-zip-compressed",
]);

const ZIP_MIME_TYPES = new Set([
  "application/zip",
  "application/x-zip-compressed",
]);

const FOLDER_MIME = "application/vnd.google-apps.folder";
const GDOC_MIME = "application/vnd.google-apps.document";

type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  webViewLink: string;
  size?: number;
};

async function listFolderRecursive(
  drive: drive_v3.Drive,
  folderId: string
): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  const queue: string[] = [folderId];
  while (queue.length) {
    const current = queue.shift()!;
    let pageToken: string | undefined;
    do {
      const res = await drive.files.list({
        q: `'${current}' in parents and trashed = false`,
        fields:
          "nextPageToken, files(id, name, mimeType, modifiedTime, webViewLink, size)",
        pageSize: 1000,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      const files = res.data.files ?? [];
      for (const f of files) {
        if (!f.id || !f.mimeType || !f.name) continue;
        if (f.mimeType === FOLDER_MIME) {
          queue.push(f.id);
          continue;
        }
        if (!SUPPORTED_MIME_TYPES.has(f.mimeType)) continue;
        out.push({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          modifiedTime: f.modifiedTime ?? "",
          webViewLink: f.webViewLink ?? "",
          size: f.size ? Number(f.size) : undefined,
        });
      }
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
  }
  return out;
}

async function downloadFile(
  drive: drive_v3.Drive,
  file: DriveFile
): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
  if (file.mimeType === GDOC_MIME) {
    const res = await drive.files.export(
      { fileId: file.id, mimeType: "application/pdf" },
      { responseType: "arraybuffer" }
    );
    return {
      buffer: Buffer.from(res.data as ArrayBuffer),
      mimeType: "application/pdf",
      ext: "pdf",
    };
  }
  const res = await drive.files.get(
    { fileId: file.id, alt: "media", supportsAllDrives: true },
    { responseType: "arraybuffer" }
  );
  const ext = extFromMime(file.mimeType, file.name);
  return {
    buffer: Buffer.from(res.data as ArrayBuffer),
    mimeType: file.mimeType,
    ext,
  };
}

function extFromMime(mime: string, fallbackName: string): string {
  switch (mime) {
    case "application/pdf":
      return "pdf";
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return "docx";
    case "text/plain":
      return "txt";
    case "text/markdown":
      return "md";
    default: {
      const dot = fallbackName.lastIndexOf(".");
      return dot >= 0 ? fallbackName.slice(dot + 1) : "bin";
    }
  }
}

function deriveTitleAndFileName(file: DriveFile): {
  title: string;
  fileName: string;
} {
  if (file.mimeType === GDOC_MIME) {
    return { title: file.name, fileName: `${file.name}.pdf` };
  }
  const dot = file.name.lastIndexOf(".");
  const title = dot >= 0 ? file.name.slice(0, dot) : file.name;
  return { title, fileName: file.name };
}

// ── Concurrency limiter ───────────────────────────────────────

async function pMapWithLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, idx: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

// ── Main ──────────────────────────────────────────────────────

async function main() {
  const args = parseArgs();

  const saRaw = requireEnv("GOOGLE_SERVICE_ACCOUNT_JSON");
  const folderId = args.folder ?? requireEnv("GOOGLE_DRIVE_FOLDER_ID");
  const convexUrl = requireEnv("CONVEX_URL", "NEXT_PUBLIC_CONVEX_URL");
  const ingestSecret = requireEnv("INGEST_SECRET");

  const credentials = loadServiceAccount(saRaw);
  const auth = new google.auth.JWT({
    email: credentials.client_email as string,
    key: credentials.private_key as string,
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
  await auth.authorize();
  const drive = google.drive({ version: "v3", auth });

  const convex = new ConvexHttpClient(convexUrl);

  console.log(`Listing folder ${folderId} (recursive)…`);
  const files = await listFolderRecursive(drive, folderId);
  console.log(`Found ${files.length} supported file(s).`);

  if (args.dryRun) {
    for (const f of files) {
      console.log(
        `  [${f.mimeType}] ${f.name}  (modified ${f.modifiedTime})  ${f.webViewLink}`
      );
    }
    console.log("Dry run — exiting before upload.");
    return;
  }

  const counters = { new: 0, replaced: 0, skipped: 0, failed: 0 };

  await pMapWithLimit(files, 3, async (file) => {
    try {
      const { buffer, mimeType, ext } = await downloadFile(drive, file);
      const { title, fileName } = deriveTitleAndFileName(file);

      let uploadBuffer = buffer;
      let uploadMime = mimeType;
      let uploadExt = ext;
      let uploadFileName = fileName;
      let manifestNote = "";

      if (ZIP_MIME_TYPES.has(mimeType)) {
        const { markdown, entryCount, topLevelCount } = zipToManifest(
          buffer,
          file.name
        );
        uploadBuffer = Buffer.from(markdown, "utf-8");
        uploadMime = "text/markdown";
        uploadExt = "md";
        // Strip .zip and replace with .md for the stored filename.
        uploadFileName = file.name.replace(/\.zip$/i, ".md");
        manifestNote = ` (zip manifest: ${topLevelCount} top-level entries, ${entryCount} total)`;
      }

      // 1) Get an upload URL
      const uploadUrl = (await convex.mutation(
        api.documents.generateUploadUrlInternal,
        { ingestSecret }
      )) as string;

      // 2) POST the buffer
      const uploadRes = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": uploadMime },
        body: new Uint8Array(uploadBuffer),
      });
      if (!uploadRes.ok) {
        const text = await uploadRes.text().catch(() => "");
        throw new Error(
          `Upload failed (${uploadRes.status}): ${text.slice(0, 300)}`
        );
      }
      const { storageId } = (await uploadRes.json()) as {
        storageId: Id<"_storage">;
      };

      // 3) Register in Convex
      const result = await convex.mutation(api.documents.createFromDrive, {
        ingestSecret,
        courseId: args.courseId as Id<"courses">,
        title,
        fileName: uploadFileName,
        fileType: uploadExt,
        storageId,
        category: args.category,
        fileSizeBytes: uploadBuffer.byteLength,
        uploadedBy: "drive-ingest-script",
        driveFileId: file.id,
        driveWebViewLink: file.webViewLink,
        driveModifiedTime: file.modifiedTime,
        mimeType: uploadMime,
      });

      if (result.skipped) {
        counters.skipped++;
        console.log(`SKIP    ${file.name} (unchanged)`);
      } else if (result.replaced) {
        counters.replaced++;
        console.log(`REPLACE ${file.name}${manifestNote}`);
      } else {
        counters.new++;
        console.log(`NEW     ${file.name}${manifestNote}`);
      }
    } catch (err) {
      counters.failed++;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`FAIL    ${file.name}: ${msg}`);
    }
  });

  console.log(
    `\nProcessed ${files.length} files (${counters.new} new, ${counters.replaced} replaced, ${counters.skipped} skipped, ${counters.failed} failed).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
