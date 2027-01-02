/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { formatNumber } from './format';
import type { PivotModel } from './pivot';
import { columnName, isTotal } from './pivotLayout';
import { csvStyle, PLAIN_CSV, type CsvStyle } from './localeFormats';

/** Triggers a browser download of text content. */
export function download(name: string, content: string | Blob, type = 'text/plain') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadDataUrl(name: string, dataUrl: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const csvCell = (v: unknown, style: CsvStyle) => {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'number' && style.decimal !== '.' ? String(v).replace('.', style.decimal) : String(v);
  return /["\n\r]/.test(s) || s.includes(style.delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * A CSV file. CWBA-1463: by default in the viewer's locale's style (de: ";" between values, "1234,5"), so it opens
 * right in their spreadsheet; PLAIN_CSV for a file meant for another program.
 */
export function toCsv(header: string[], rows: unknown[][], style: CsvStyle = csvStyle()): string {
  return [header, ...rows].map((r) => r.map((v) => csvCell(v, style)).join(style.delimiter)).join('\r\n');
}

/** Flattens a pivot into a rectangular CSV (row headers + one column per data column). */
export function pivotToCsv(model: PivotModel): string {
  const header = [
    ...model.rowLevels.map((l) => l.caption),
    ...model.columns.map(columnName),
  ];
  const rows = model.rows.map((r) => [...r.headers.map((h) => h.caption), ...r.values.map((v) => (v === null ? '' : v))]);
  return toCsv(header, rows);
}

/**
 * The headings and the data rows only: no subtotals, grand totals or total columns (CWBA-500), for loading into
 * another program. TableRenderer.plainCsv writes the same for a schedule.
 */
export function pivotToPlainCsv(model: PivotModel): string {
  const keep = model.columns.map((c) => !isTotal(c));
  const header = [...model.rowLevels.map((l) => l.caption), ...model.columns.filter((_, i) => keep[i]).map(columnName)];
  const rows = model.rows
    .filter((r) => r.kind === 'data')
    .map((r) => [...r.headers.map((h) => h.caption), ...r.values.filter((_, i) => keep[i]).map((v) => (v === null ? '' : v))]);
  return toCsv(header, rows, PLAIN_CSV);
}

/** Spreadsheet-compatible HTML table (opens in Excel as .xls, keeps formatting). */
export function tableToExcelHtml(title: string, header: string[], rows: string[][]): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><title>${esc(
    title,
  )}</title></head><body><table border="1"><thead><tr>${header.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></body></html>`;
}

export function pivotToExcel(title: string, model: PivotModel): string {
  const header = [
    ...model.rowLevels.map((l) => l.caption),
    ...model.columns.map(columnName),
  ];
  const rows = model.rows.map((r) => [
    ...r.headers.map((h) => h.caption),
    ...r.values.map((v, i) => r.formatted[i] ?? formatNumber(v, model.columns[i]?.format)),
  ]);
  return tableToExcelHtml(title, header, rows);
}

/** Opens a print-friendly window (user can "Save as PDF"). */
export function printHtml(title: string, bodyHtml: string) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>body{font-family:system-ui,sans-serif;margin:24px;color:#111}h1{font-size:20px}table{border-collapse:collapse;font-size:12px}
th,td{border:1px solid #ccc;padding:3px 8px;text-align:left}td.num{text-align:right}thead th{background:#f1f3f7}img{max-width:100%}</style>
</head><body><h1>${esc(title)}</h1>${bodyHtml}<script>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  w.document.close();
  return true;
}

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'export';
