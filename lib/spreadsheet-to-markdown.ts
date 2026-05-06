/**
 * Spreadsheet → markdown extractor.
 *
 * Reads .xlsx / .xls / .ods / .csv buffers via SheetJS and emits a single
 * markdown string with one section per sheet. Cells with multi-line content
 * are flattened (newlines replaced with spaces) so the markdown table stays
 * row-aligned and parseable by the existing chunker.
 */

import * as XLSX from "xlsx";

export interface SpreadsheetExtractResult {
  markdown: string;
  sheetCount: number;
  totalRows: number;
}

const MAX_COL_WIDTH = 80;

function escapePipes(value: string): string {
  return value.replace(/\|/g, "\\|");
}

function flattenCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = typeof value === "string" ? value : String(value);
  return escapePipes(str.replace(/\s*\n\s*/g, " ").trim());
}

function rowsToMarkdownTable(rows: unknown[][]): string {
  if (rows.length === 0) return "";

  // Trim trailing fully-empty rows.
  let last = rows.length - 1;
  while (
    last >= 0 &&
    rows[last].every((c) => c === null || c === undefined || c === "")
  ) {
    last--;
  }
  if (last < 0) return "";
  const trimmed = rows.slice(0, last + 1);

  const colCount = trimmed.reduce((m, r) => Math.max(m, r.length), 0);
  if (colCount === 0) return "";

  const stringRows = trimmed.map((row) => {
    const padded: string[] = new Array(colCount);
    for (let i = 0; i < colCount; i++) {
      const cell = flattenCell(row[i]);
      padded[i] =
        cell.length > MAX_COL_WIDTH ? `${cell.slice(0, MAX_COL_WIDTH - 1)}…` : cell;
    }
    return padded;
  });

  const header = stringRows[0];
  const body = stringRows.slice(1);
  const separator = new Array(colCount).fill("---");

  const lines: string[] = [];
  lines.push(`| ${header.join(" | ")} |`);
  lines.push(`| ${separator.join(" | ")} |`);
  for (const row of body) {
    lines.push(`| ${row.join(" | ")} |`);
  }
  return lines.join("\n");
}

export function spreadsheetToMarkdown(
  buffer: Buffer,
  fileName: string
): SpreadsheetExtractResult {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sections: string[] = [];
  let totalRows = 0;

  sections.push(`# ${fileName}`);
  sections.push("");

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      blankrows: false,
      defval: "",
    });
    totalRows += rows.length;

    sections.push(`## Sheet: ${sheetName}`);
    if (rows.length === 0) {
      sections.push("_(empty)_");
    } else {
      const table = rowsToMarkdownTable(rows);
      sections.push(table || "_(empty)_");
    }
    sections.push("");
  }

  return {
    markdown: sections.join("\n"),
    sheetCount: workbook.SheetNames.length,
    totalRows,
  };
}
