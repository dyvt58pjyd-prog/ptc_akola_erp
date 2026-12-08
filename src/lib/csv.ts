/**
 * CSV generation for register exports.
 *
 * Every register downloads through `/api/export/[register]`, so the escaping and
 * the Excel-friendly details (UTF-8 BOM, CRLF) live here once instead of in each
 * route. A cell is only quoted when it has to be, so the files stay readable.
 */

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(cell).join(",")];
  for (const row of rows) lines.push(row.map(cell).join(","));
  return lines.join("\r\n");
}

/**
 * Reads a CSV document back into rows. Handles quoted cells, embedded commas
 * and newlines, a UTF-8 BOM and CRLF line endings, which is what Excel writes.
 */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        value += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(value);
      value = "";
    } else if (character === "\n") {
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
    } else if (character !== "\r") {
      value += character;
    }
  }
  if (value.length > 0 || row.length > 0) {
    row.push(value);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim().length > 0));
}

/** A dated file name such as `ptc-trainees-2026-12-08.csv`. */
export function csvFileName(register: string, stamp = new Date()): string {
  return `ptc-${register}-${stamp.toISOString().slice(0, 10)}.csv`;
}

/**
 * The BOM matters: without it Excel on Windows reads the file as the system
 * code page and Devanagari names come out as mojibake.
 */
export function csvResponse(register: string, csv: string, stamp = new Date()): Response {
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${csvFileName(register, stamp)}"`,
      "Cache-Control": "no-store",
    },
  });
}
