/**
 * Local folder ingest — walks an unzipped directory of course documents,
 * normalizes everything to PDF via LibreOffice, uploads to Convex storage,
 * and registers each document via the gated `documents.createFromLocal`
 * mutation. Idempotent — re-running skips files whose SHA-256 hash is
 * unchanged.
 *
 * Run:
 *   npx tsx scripts/ingest-folder.ts --course <courseId> --dir <path> [--dry-run] [--category <name>]
 *
 * Required env vars:
 *   CONVEX_URL          (or NEXT_PUBLIC_CONVEX_URL)
 *   INGEST_SECRET       must match the value set on the Convex deployment
 *
 * Prerequisite (one-time):
 *   brew install --cask libreoffice
 */

import { readFile, readdir, stat } from "node:fs/promises";
import { join, extname, basename, resolve } from "node:path";
import { createHash } from "node:crypto";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { normalizeToPdf, PdfNormalizeError } from "../lib/pdf-normalize";
import { spreadsheetToMarkdown } from "../lib/spreadsheet-to-markdown";
import { zipToManifest } from "../lib/zip-to-manifest";

// ── CLI parsing ───────────────────────────────────────────────

type Args = {
  courseId: string;
  dir: string;
  dryRun: boolean;
  category?: string;
};

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const out: Args = { courseId: "", dir: "", dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--course") out.courseId = argv[++i];
    else if (a === "--dir") out.dir = argv[++i];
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
  if (!out.dir) {
    console.error("Missing required --dir <path>");
    printUsageAndExit(1);
  }
  return out;
}

function printUsageAndExit(code: number): never {
  console.log(
    "Usage: npx tsx scripts/ingest-folder.ts --course <courseId> --dir <path> [--dry-run] [--category <name>]"
  );
  process.exit(code);
}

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

// ── Supported file types ──────────────────────────────────────

const SPREADSHEET_EXTS = new Set([".xlsx", ".xls", ".ods", ".csv"]);
const ARCHIVE_EXTS = new Set([".zip"]);

const SUPPORTED_EXTS = new Set([
  ".pdf",
  ".docx",
  ".doc",
  ".pptx",
  ".ppt",
  ".odt",
  ".odp",
  ".rtf",
  ".txt",
  ".md",
  ...SPREADSHEET_EXTS,
  ...ARCHIVE_EXTS,
]);

const EXT_TO_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".ppt": "application/vnd.ms-powerpoint",
  ".odt": "application/vnd.oasis.opendocument.text",
  ".odp": "application/vnd.oasis.opendocument.presentation",
  ".rtf": "application/rtf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".ods": "application/vnd.oasis.opendocument.spreadsheet",
  ".csv": "text/csv",
  ".zip": "application/zip",
};

interface LocalFile {
  absPath: string;
  relPath: string;
  ext: string;
  size: number;
}

async function walkDir(root: string): Promise<LocalFile[]> {
  const out: LocalFile[] = [];
  async function walk(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "__MACOSX") continue;
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(abs);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = extname(entry.name).toLowerCase();
      if (!SUPPORTED_EXTS.has(ext)) continue;
      const s = await stat(abs);
      out.push({
        absPath: abs,
        relPath: abs.slice(root.length + 1),
        ext,
        size: s.size,
      });
    }
  }
  await walk(resolve(root));
  return out;
}

function sha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function deriveTitle(fileName: string): string {
  const base = basename(fileName);
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(0, dot) : base;
}

// ── Concurrency limiter ───────────────────────────────────────

async function pMapWithLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, idx: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) return;
        results[idx] = await fn(items[idx], idx);
      }
    }
  );
  await Promise.all(workers);
  return results;
}

// ── Main ──────────────────────────────────────────────────────

async function main() {
  const args = parseArgs();
  const convexUrl = requireEnv("CONVEX_URL", "NEXT_PUBLIC_CONVEX_URL");
  const ingestSecret = requireEnv("INGEST_SECRET");

  const dirAbs = resolve(args.dir);
  const dirStat = await stat(dirAbs).catch(() => null);
  if (!dirStat || !dirStat.isDirectory()) {
    console.error(`Not a directory: ${dirAbs}`);
    process.exit(1);
  }

  console.log(`Walking ${dirAbs}…`);
  const files = await walkDir(dirAbs);
  console.log(`Found ${files.length} supported file(s).`);

  if (args.dryRun) {
    for (const f of files) {
      console.log(`  [${f.ext}] ${f.relPath}  (${f.size} bytes)`);
    }
    console.log("Dry run — exiting before upload.");
    return;
  }

  const convex = new ConvexHttpClient(convexUrl);
  const counters = { new: 0, skipped: 0, failed: 0 };

  // Concurrency 2 — LibreOffice is CPU-heavy and effectively single-threaded
  // per process.
  await pMapWithLimit(files, 2, async (file) => {
    try {
      const rawBuffer = await readFile(file.absPath);
      const originalMime = EXT_TO_MIME[file.ext] ?? "application/octet-stream";
      const originalName = basename(file.absPath);
      const isSpreadsheet = SPREADSHEET_EXTS.has(file.ext);
      const isArchive = ARCHIVE_EXTS.has(file.ext);

      // Hash the raw input bytes (stable across runs). LibreOffice PDF output
      // is non-deterministic — hashing the converted output causes false
      // negatives on dedup, so we hash the original file before any
      // transformation.
      const hash = sha256(rawBuffer);

      let uploadBuffer: Buffer;
      let uploadMime: string;
      let storedFileName: string;
      let storedFileType: string;
      let convertedNote = "";

      if (isSpreadsheet) {
        const { markdown, sheetCount, totalRows } = spreadsheetToMarkdown(
          rawBuffer,
          originalName
        );
        uploadBuffer = Buffer.from(markdown, "utf-8");
        uploadMime = "text/markdown";
        storedFileName = `${basename(originalName, file.ext)}.md`;
        storedFileType = "md";
        convertedNote = ` (extracted ${sheetCount} sheet${sheetCount === 1 ? "" : "s"}, ${totalRows} rows → markdown)`;
      } else if (isArchive) {
        const { markdown, entryCount, topLevelCount } = zipToManifest(
          rawBuffer,
          originalName
        );
        uploadBuffer = Buffer.from(markdown, "utf-8");
        uploadMime = "text/markdown";
        storedFileName = `${basename(originalName, file.ext)}.md`;
        storedFileType = "md";
        convertedNote = ` (zip manifest: ${topLevelCount} top-level entries, ${entryCount} total)`;
      } else {
        const normalized = await normalizeToPdf(
          rawBuffer,
          originalName,
          originalMime
        );
        uploadBuffer = normalized.buffer;
        uploadMime = "application/pdf";
        storedFileName = normalized.fileName;
        storedFileType = "pdf";
        if (normalized.converted) convertedNote = " (converted to PDF)";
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
      const result = await convex.mutation(api.documents.createFromLocal, {
        ingestSecret,
        courseId: args.courseId as Id<"courses">,
        title: deriveTitle(originalName),
        fileName: storedFileName,
        fileType: storedFileType,
        storageId,
        category: args.category,
        fileSizeBytes: uploadBuffer.byteLength,
        uploadedBy: "folder-ingest-script",
        localFileHash: hash,
        mimeType: uploadMime,
        originalFileName: originalName,
        originalMimeType: originalMime,
      });

      if (result.skipped) {
        counters.skipped++;
        console.log(
          `SKIP  ${file.relPath} (already ingested, identical content)`
        );
      } else {
        counters.new++;
        console.log(`NEW   ${file.relPath}${convertedNote}`);
      }
    } catch (err) {
      counters.failed++;
      const msg =
        err instanceof PdfNormalizeError
          ? `pdf-normalize: ${err.message}`
          : err instanceof Error
            ? err.message
            : String(err);
      console.error(`FAIL  ${file.relPath}: ${msg}`);
    }
  });

  console.log(
    `\nProcessed ${files.length} files (${counters.new} new, ${counters.skipped} skipped, ${counters.failed} failed).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
