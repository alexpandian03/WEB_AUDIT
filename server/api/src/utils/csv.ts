const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection by prefixing unsafe leading characters.
 */
export function sanitizeFormulaCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  return FORMULA_PREFIX_REGEX.test(raw) ? `'${raw}` : raw;
}

/**
 * Neutralizes CSV formula injection and escapes quotes per RFC 4180.
 */
export function formatCsvCell(value: unknown): string {
  const safe = sanitizeFormulaCell(value);
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsvDocument(headers: readonly string[], rows: readonly unknown[][]): string {
  const headerLine = headers.map((h) => formatCsvCell(h)).join(",");
  const dataLines = rows.map((row) => row.map((cell) => formatCsvCell(cell)).join(","));
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
}
