/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { PivotModel } from './pivot';
import { cellStyle } from './pivotLayout';
import { plainColor } from './format';
import type { NumberFormat, ReportSpec } from './types';
import type { ReportLine } from '../report/reportModel';

/** Each trailing comma in an Excel number format divides by 1,000 (CWBA-862). */
const SCALE: Record<string, string> = { K: ',"K"', M: ',,"M"', B: ',,,"B"' };

/**
 * Excel number format for a Studio NumberFormat. The scale (K, M, B) is part of the format, so the cell keeps the
 * real number and Excel shows it as the analysis does (CWBA-862).
 */
export function excelFormat(f?: NumberFormat): string | undefined {
  if (!f || f.category === 'default') return '#,##0.##';
  const dec = f.decimals > 0 ? '.' + '0'.repeat(f.decimals) : '';
  if (f.category === 'percent') return `0${dec}%`;
  const scale = SCALE[f.scale ?? 'none'] ?? '';
  if (f.category === 'currency') return `"${(f.currencySymbol ?? '$').replace(/"/g, '')}"#,##0${dec}${scale}`;
  // CWBA-1051: a whole number shown as it is (an id, code or year) has no thousands separator in Excel either
  return `${f.grouping === false ? '0' : '#,##0'}${dec}${scale}`;
}

export type Cell = {
  value: string | number | boolean | null;
  format?: string;
  fontWeight?: 'bold';
  backgroundColor?: string;
  textColor?: string;
} | null;

/** "#abc", "#aabbcc" or "rgb(r, g, b)" as "#AABBCC", the form Excel files take; anything else is undefined. */
export function hexColor(c: string | undefined): string | undefined {
  if (!c) return undefined;
  const rgb = c.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
  if (rgb) return '#' + rgb.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('').toUpperCase();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return ('#' + [...c.slice(1)].map((x) => x + x).join('')).toUpperCase();
  return NAMED[c.toLowerCase()];
}

/** The colour names Mondrian styles use (|text|style=red), as on screen. */
const NAMED: Record<string, string> = { red: '#C62828', green: '#2E7D32', yellow: '#B26A00', orange: '#B26A00', blue: '#1565C0', black: '#000000', gray: '#666666', grey: '#666666' };

async function save(fileName: string, rows: Cell[][], widths: number[]) {
  // Loaded on demand so the writer is not part of the main bundle.
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const data = rows.map((r) => r.map((c) => (c && c.value !== null ? c : null)));
  await writeExcelFile(data as never, { columns: widths.map((width) => ({ width })) } as never).toFile(fileName);
}

const head = (v: string): Cell => ({ value: v, fontWeight: 'bold', backgroundColor: '#E8ECFF' });

/**
 * The pivot as spreadsheet cells: numbers with their format (scale included) and, on data cells, what Excel can show
 * of the conditional formatting: colour scales as the cell's colour, arrows as the number's colour, and Mondrian's
 * style colours. Data bars have no equivalent in a plain cell and are left out (CWBA-862).
 */
export function pivotCells(model: PivotModel): Cell[][] {
  const header = [
    ...model.rowLevels.map((l) => head(l.caption)),
    ...model.columns.map((c) => head([...c.path.map((p) => p.caption), c.key.startsWith('coltotal-') ? `${c.measure.caption} total` : c.measure.caption].filter(Boolean).join(' / '))),
  ];
  const body: Cell[][] = model.rows.map((r) => {
    const bold = r.kind !== 'data' ? ('bold' as const) : undefined;
    return [
      ...r.headers.map((h) => ({ value: h.caption, fontWeight: bold })),
      ...r.values.map((v, i): Cell => {
        if (v === null) return null;
        const cell: NonNullable<Cell> = { value: v, format: excelFormat(model.columns[i]?.format), fontWeight: bold };
        const cond = cellStyle(model, r, i);
        const background = hexColor(cond.background);
        if (background) cell.backgroundColor = background;
        const text = hexColor(cond.arrow && cond.arrow !== 'flat' ? cond.arrowColor : undefined) ?? hexColor(plainColor(r.styles?.[i]));
        if (text) cell.textColor = text;
        return cell;
      }),
    ];
  });
  return [header, ...body];
}

export async function pivotToXlsx(fileName: string, model: PivotModel) {
  const rows = pivotCells(model);
  const widths = rows[0].map((_, i) => (i < model.rowLevels.length ? 22 : 16));
  await save(fileName, rows, widths);
}

export async function reportToXlsx(fileName: string, spec: ReportSpec, lines: ReportLine[]) {
  const header = spec.columns.map((c) => head(c.caption));
  const body: Cell[][] = [];
  for (const l of lines) {
    if (l.kind === 'group-head') {
      body.push([{ value: l.label ?? '', fontWeight: 'bold', backgroundColor: '#F2F4FA' }, ...spec.columns.slice(1).map(() => null)]);
      continue;
    }
    const bold = l.kind === 'data' ? undefined : ('bold' as const);
    body.push(
      spec.columns.map((c, i) => {
        const v = l.values[i];
        if (i === 0 && l.kind !== 'data' && (v === null || v === undefined)) return { value: l.label ?? '', fontWeight: bold };
        if (v === null || v === undefined) return null;
        if (typeof v === 'number') return { value: v, format: excelFormat(c.format), fontWeight: bold };
        return { value: typeof v === 'boolean' ? v : String(v), fontWeight: bold };
      }),
    );
  }
  await save(fileName, [header, ...body], spec.columns.map((c) => (c.dataType === 'NUMERIC' ? 16 : 28)));
}
