/**
 * PDF normalization via LibreOffice headless.
 * Node-only — do not import from client/server-component code.
 *
 * Requires LibreOffice installed:
 *   brew install --cask libreoffice
 *
 * Usage:
 *   const { buffer, fileName, mimeType } = await normalizeToPdf(buf, "lecture.pptx");
 */

import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, basename, extname } from "node:path";

const PDF_MIME = "application/pdf";

const SOFFICE_CANDIDATES = [
  "/Applications/LibreOffice.app/Contents/MacOS/soffice",
  "soffice",
  "libreoffice",
];

export class PdfNormalizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfNormalizeError";
  }
}

export interface NormalizedPdf {
  buffer: Buffer;
  fileName: string;
  mimeType: typeof PDF_MIME;
  converted: boolean;
}

function isPdf(mimeOrName: string): boolean {
  return (
    mimeOrName === PDF_MIME ||
    extname(mimeOrName).toLowerCase() === ".pdf"
  );
}

function swapPdfExt(fileName: string): string {
  const base = basename(fileName, extname(fileName));
  return `${base}.pdf`;
}

function runSoffice(
  inputPath: string,
  outDir: string,
  profileDir: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    // -env:UserInstallation isolates this invocation's profile so concurrent
    // soffice processes don't collide on a single shared instance (which
    // causes the second invocation to silently exit without writing output).
    const profileUrl = `file://${profileDir}`;
    const tryNext = (idx: number) => {
      if (idx >= SOFFICE_CANDIDATES.length) {
        reject(
          new PdfNormalizeError(
            "LibreOffice not found. Install with: brew install --cask libreoffice"
          )
        );
        return;
      }
      const cmd = SOFFICE_CANDIDATES[idx];
      const child = spawn(
        cmd,
        [
          `-env:UserInstallation=${profileUrl}`,
          "--headless",
          "--convert-to",
          "pdf",
          "--outdir",
          outDir,
          inputPath,
        ],
        { stdio: ["ignore", "pipe", "pipe"] }
      );
      let stderr = "";
      child.stderr.on("data", (d) => (stderr += d.toString()));
      child.on("error", (err) => {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "ENOENT") {
          tryNext(idx + 1);
        } else {
          reject(err);
        }
      });
      child.on("close", (code) => {
        if (code === 0) resolve();
        else
          reject(
            new PdfNormalizeError(
              `soffice exited with code ${code}: ${stderr.slice(0, 500)}`
            )
          );
      });
    };
    tryNext(0);
  });
}

export async function normalizeToPdf(
  buffer: Buffer,
  originalFileName: string,
  originalMimeType?: string
): Promise<NormalizedPdf> {
  if (
    isPdf(originalMimeType ?? "") ||
    isPdf(originalFileName)
  ) {
    return {
      buffer,
      fileName: originalFileName,
      mimeType: PDF_MIME,
      converted: false,
    };
  }

  const work = await mkdtemp(join(tmpdir(), "egp-pdf-"));
  const profile = await mkdtemp(join(tmpdir(), "egp-soffice-"));
  try {
    const safeName = basename(originalFileName).replace(/[^\w.\-]+/g, "_");
    const inputPath = join(work, safeName);
    await writeFile(inputPath, buffer);
    await runSoffice(inputPath, work, profile);

    const expectedOut = join(
      work,
      `${basename(safeName, extname(safeName))}.pdf`
    );
    const outBuffer = await readFile(expectedOut);
    return {
      buffer: outBuffer,
      fileName: swapPdfExt(originalFileName),
      mimeType: PDF_MIME,
      converted: true,
    };
  } finally {
    rm(work, { recursive: true, force: true }).catch(() => {});
    rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}
