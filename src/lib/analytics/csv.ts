/** Geração de CSV compatível com Excel (BOM UTF-8, separador configurável). */
export type CsvCell = string | number | boolean | null | undefined;

export interface CsvOptions {
  /** "," (padrão) ou ";" — Excel em pt/es/fr espera ";". */
  sep?: "," | ";";
  /** Separador decimal dos números. */
  decimal?: "." | ",";
}

function cell(value: CsvCell, { sep = ",", decimal = "." }: CsvOptions): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : String(value);
  if (typeof value === "number" && decimal === ",") s = s.replace(".", ",");
  // Evita injeção de fórmulas ao abrir no Excel/Sheets.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /["\r\n]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: CsvCell[][], options: CsvOptions = {}): string {
  const sep = options.sep ?? ",";
  const lines = [headers, ...rows].map((r) => r.map((c) => cell(c, options)).join(sep));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
