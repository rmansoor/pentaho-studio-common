/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { conditionalStyle, formatNumber, plainColor, type CondStyle } from './format';
import type { OlapMember } from './types';
import { analysisTexts as tx } from '../i18n/analysis';
import type { PivotColumn, PivotHeaderCell, PivotModel, PivotRow } from './pivot';

/**
 * What a pivot's table shows: its heading rows and each cell's text and colors. PivotTable draws it, and the server's
 * PDF draws the same (CWBA-449; PivotBuilder.java is the Java copy, checked against pivot-golden.json).
 */
export const isTotal = (c: PivotColumn) => c.key.startsWith('coltotal-');

/** Whether the headings end in a row with the measures' names. */
export const showsMeasures = (model: PivotModel) => new Set(model.columns.map((c) => c.measureIndex)).size > 1 || model.columnLevels.length === 0;

export interface HeaderSpan {
  caption: string;
  span: number;
  cell?: PivotHeaderCell;
}

/** One heading row per column level: neighbors under the same captions share a cell. */
export function headerSpans(model: PivotModel): HeaderSpan[][] {
  return model.columnLevels.map((level, k) => {
    const row: HeaderSpan[] = [];
    model.columns.forEach((c, i) => {
      const prev = i > 0 ? model.columns[i - 1] : null;
      const same = prev && c.path.slice(0, k + 1).every((p, j) => p.caption === prev.path[j]?.caption) && isTotal(c) === isTotal(prev);
      const member: OlapMember | undefined = c.path[k]?.member;
      if (same) row[row.length - 1].span++;
      else row.push({ caption: c.path[k]?.caption ?? '', span: 1, cell: member ? { caption: c.path[k].caption, member, level } : undefined });
    });
    return row;
  });
}

export const measureHeading = (c: PivotColumn) => (isTotal(c) ? tx('pivot.measureTotal', { measure: c.measure.caption }) : c.measure.caption);

/** A column's whole name, for a file with one heading row. */
export const columnName = (c: PivotColumn) => [...c.path.map((p) => p.caption), c.measure.caption].filter(Boolean).join(' / ');

/** How many rows a row label covers; 0 where the label above covers this row too. Only data rows share labels. */
export function labelSpans(model: PivotModel): number[][] {
  const spans = model.rows.map(() => model.rowLevels.map(() => 1));
  for (let k = 0; k < model.rowLevels.length - 1; k++) {
    let start = 0;
    for (let r = 1; r < model.rows.length; r++) {
      const cur = model.rows[r];
      const ref = model.rows[start];
      if (cur.kind === 'data' && ref.kind === 'data' && cur.headers.slice(0, k + 1).every((x, j) => x.caption === ref.headers[j].caption)) {
        spans[start][k]++;
        spans[r][k] = 0;
      } else start = r;
    }
  }
  return spans;
}

export function cellText(model: PivotModel, row: PivotRow, c: number, emptyText: string): string {
  const col = model.columns[c];
  const v = row.values[c];
  // a total that doesn't exist (a rank's, say) is blank, not the text for an empty cell
  if (v === null) return row.kind === 'data' && !isTotal(col) ? emptyText : '';
  const own = row.kind === 'data' && row.formatted[c];
  return own && !(col.measure.format && col.measure.format.category !== 'default') ? own : formatNumber(v, col.format);
}

export const cellStyle = (model: PivotModel, row: PivotRow, c: number): CondStyle =>
  row.kind === 'data' ? conditionalStyle(model.columns[c].measure.conditional, row.values[c], model.stats[c]?.min ?? 0, model.stats[c]?.max ?? 0) : {};

/** The whole table as plain data, as the server's PivotLayout: the golden files compare the two. */
export function pivotLayout(model: PivotModel, emptyText: string) {
  const spans = labelSpans(model);
  return {
    labels: model.rowLevels.map((l) => l.caption),
    heads: headerSpans(model).map((row) => row.map(({ caption, span }) => ({ caption, span }))),
    ...(showsMeasures(model) ? { measures: model.columns.map(measureHeading) } : {}),
    names: model.columns.map(columnName),
    totalColumns: model.columns.flatMap((c, i) => (isTotal(c) ? [i] : [])),
    rows: model.rows.map((row, r) => ({
      kind: row.kind,
      labels: row.headers.map((h) => h.caption),
      repeated: spans[r].filter((n) => n === 0).length,
      cells: model.columns.map((_, c) => {
        const { bar, ...style } = cellStyle(model, row, c);
        const color = row.kind === 'data' && row.values[c] !== null ? plainColor(row.styles?.[c]) : undefined;
        return { ...(row.values[c] === null ? {} : { value: row.values[c] }), text: cellText(model, row, c, emptyText), ...(color ? { color } : {}), ...style, ...(bar ? { bar: bar.color, pct: bar.pct } : {}) };
      }),
    })),
  };
}
