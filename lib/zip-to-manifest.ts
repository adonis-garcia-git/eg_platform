/**
 * Zip → markdown manifest extractor.
 *
 * Reads a zip archive's entry names (without extracting contents) and emits a
 * small markdown document. Goal: let the RAG layer mention the archive when a
 * student's question matches its filename or any of its top-level entries,
 * without chunking binary contents (CAD, Arduino sketches, etc.).
 */

import AdmZip from "adm-zip";
import { basename } from "node:path";

export interface ZipManifestResult {
  markdown: string;
  entryCount: number;
  topLevelCount: number;
}

const MAX_TOP_LEVEL_LISTED = 50;

function humanizeName(fileName: string): string {
  const stem = basename(fileName, ".zip");
  return stem
    .replace(/[_\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function zipToManifest(
  buffer: Buffer,
  originalFileName: string
): ZipManifestResult {
  const zip = new AdmZip(buffer);
  const entries = zip.getEntries();

  // Top-level = entries with no '/' before the trailing slash, or one '/' that
  // ends the path (= top-level directory).
  const topLevel = new Set<string>();
  for (const entry of entries) {
    const name = entry.entryName;
    // Skip mac metadata
    if (name.startsWith("__MACOSX/") || name.startsWith(".DS_Store")) continue;
    const stripped = name.replace(/\/+$/, "");
    const firstSlash = stripped.indexOf("/");
    const head = firstSlash === -1 ? stripped : stripped.slice(0, firstSlash);
    if (head) topLevel.add(head);
  }

  const topLevelList = Array.from(topLevel).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" })
  );
  const listed = topLevelList.slice(0, MAX_TOP_LEVEL_LISTED);
  const overflow = Math.max(0, topLevelList.length - listed.length);

  const friendlyName = humanizeName(originalFileName);
  const sections: string[] = [];
  sections.push(`# Archive: ${originalFileName}`);
  sections.push("");
  sections.push(
    `This downloadable archive contains files for "${friendlyName}" — likely engineering deliverables such as CAD drawings, Arduino sketches, schematics, code, or supporting documents that aren't directly chunkable into the Q&A index.`
  );
  sections.push("");
  if (listed.length > 0) {
    sections.push("## Contents");
    for (const item of listed) {
      sections.push(`- ${item}`);
    }
    if (overflow > 0) {
      sections.push(`- _…and ${overflow} more_`);
    }
    sections.push("");
  }
  sections.push(
    "Students who need these files should retrieve the archive from the course Drive folder or ask their instructor."
  );

  return {
    markdown: sections.join("\n"),
    entryCount: entries.length,
    topLevelCount: topLevelList.length,
  };
}
