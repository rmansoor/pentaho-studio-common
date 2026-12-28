/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { inferFormat } from './format';
import { measureName, splitUniqueName } from './mdx';
import { defaultTotals, hasCubeTotal, isAdditive, isPositional, memberKey, rowKey, subtotalLevels, totalsLookup, type TotalRows, type TotalsQuery } from './totals';
import { analysisTexts as tr } from '../i18n/analysis';
import type { AnalysisSpec, CellSetJson, CubeMeta, LevelField, MeasureField, NumberFormat, OlapMember, TotalType } from './types';

export interface PivotHeaderCell {
  caption: string;
  member?: OlapMember; // the member this caption belongs to (for drill / linking)
  level: LevelField;
}
export interface PivotColumn {
  key: string;
  path: { caption: string; member?: OlapMember }[]; // column-level captions (outer -> inner)
  measure: MeasureField;
  measureIndex: number;
  format?: NumberFormat;
  /** Adding up this column's cells gives its total (a sum or a count); false for averages, distinct counts and ratios. */
  additive?: boolean;
}
export type RowKind = 'data' | 'subtotal' | 'total';
export interface PivotRow {
  key: string;
  kind: RowKind;
  totalType?: TotalType;
  depth?: number; // for subtotals: index of the level that is totalled
  headers: PivotHeaderCell[];
  values: (number | null)[];
  formatted: (string | null)[];
  /** Mondrian's style for a data cell ("red", "green"…), from a |text|style=colour format (CWBA-476). */
  styles?: (string | null)[];
}
export interface PivotModel {
  rowLevels: LevelField[];
  columnLevels: LevelField[];
  columns: PivotColumn[]; // data columns (+ column grand totals appended)
  rows: PivotRow[];
  stats: { min: number; max: number }[]; // per column over data rows
  rowCount: number;
  colCount: number;
  /** The result was cut short: the rows here aren't all there are, so adding them up isn't a total. */
  truncated?: boolean;
}

/** Re-exported: the pivot's callers read a measure's default totals from here. */
export { defaultTotals };

const segs = (u: string) => splitUniqueName(u);

/** Caption for `level` given the member of the same hierarchy in a tuple (member may be deeper). */
function captionAt(member: OlapMember, level: LevelField, depthOf: (l: string) => number): PivotHeaderCell {
  if (member.l === level.level) return { caption: member.c, member, level };
  const hSegs = segs(member.h).length;
  let path = segs(member.u).slice(hSegs);
  if (path.length === member.d + 1) path = path.slice(1); // unique name includes the All member
  const d = depthOf(level.level);
  const name = path[d - 1] ?? '';
  const prefix = segs(member.u).slice(0, hSegs + (path.length === member.d ? 0 : 1));
  const u = [...prefix, ...path.slice(0, d)].map((s) => '[' + s.replace(/]/g, ']]') + ']').join('.');
  return {
    caption: name,
    member: { u, c: name, l: level.level, h: member.h, d },
    level,
  };
}

function aggregate(vals: (number | null)[], t: TotalType): number | null {
  if (t === 'AGG') return null; // only the cube knows it
  const xs = vals.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (!xs.length) return null;
  switch (t) {
    case 'SUM':
      return xs.reduce((a, b) => a + b, 0);
    case 'AVG':
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    case 'MIN':
      return Math.min(...xs);
    case 'MAX':
      return Math.max(...xs);
  }
}

/** Names of the total kinds, in the user's language (CWBA-54); the keys stay the same. */
export const TOTAL_LABEL: Record<TotalType, string> = {} as Record<TotalType, string>;
for (const k of ['AGG', 'SUM', 'AVG', 'MIN', 'MAX'] as const) Object.defineProperty(TOTAL_LABEL, k, { enumerable: true, get: () => tr(`totalType.${k}`) });

/** The cube's totals for a pivot (CWBA-406): the queries {@link totalsQueries} made and what came back, in that order. */
export interface PivotTotals {
  meta: CubeMeta;
  queries: TotalsQuery[];
  results: (CellSetJson | null | undefined)[];
}

/**
 * @param totals the cube's own subtotals, grand totals and column totals. A total it doesn't hold is blank: cells are
 *   only added up for the totals that say so ("Sum of rows").
 */
/**
 * A cell's text and style. The server splits Mondrian's |text|style=colour form into both (CWBA-476); a server that
 * doesn't yet is split here, so neither the cell nor the format guessed from it shows the raw form.
 */
export function styledCell(cell: CellSetJson['cells'][number][number] | undefined): { text: string | null; style: string | null } {
  const f = cell?.[1] ?? null;
  if (cell?.[2]) return { text: f, style: cell[2] };
  const m = f?.match(/^\|([^|]*)\|(.*)$/);
  if (!m) return { text: f, style: null };
  const st = m[2].split('|').map((p) => p.match(/^\s*style\s*=\s*['"]?([^'"]*)['"]?\s*$/i)?.[1]).find((x) => x);
  return { text: m[1], style: st || null };
}

export function buildPivot(spec: AnalysisSpec, cs: CellSetJson, depthOf: (l: string) => number, totals?: PivotTotals | null): PivotModel {
  const byName = new Map(spec.measures.map((m, i) => [measureName(m), { m, i }]));

  const addsUp = (m: MeasureField) => (totals ? isAdditive(m, totals.meta) : m.additive === true);

  // ----- columns -----
  const sampleFormatted: (string | null)[] = cs.columns.map((_, c) => {
    for (const row of cs.cells) {
      const t = styledCell(row[c]).text;
      if (t) return t;
    }
    return null;
  });
  const columns: PivotColumn[] = cs.columns.map((tuple, c) => {
    const mm = tuple[tuple.length - 1];
    const found = byName.get(mm?.u) ?? { m: spec.measures[0], i: 0 };
    const levelMembers = tuple.slice(0, -1);
    const path = spec.columns.map((lf) => {
      const mem = levelMembers.find((x) => x.h === lf.hierarchy);
      return mem ? captionAt(mem, lf, depthOf) : { caption: '' };
    });
    const fmt = found.m.format && found.m.format.category !== 'default' ? found.m.format : inferFormat(sampleFormatted[c]);
    return { key: tuple.map((t) => t.u).join('|'), path, measure: found.m, measureIndex: found.i, format: fmt, additive: addsUp(found.m) };
  });

  // ----- rows -----
  const hasRows = spec.rows.length > 0;
  const tuples: OlapMember[][] = hasRows ? cs.rows : [[]];
  let rows: PivotRow[] = tuples.map((tuple, r) => ({
    key: tuple.map((t) => t.u).join('|') || 'all',
    kind: 'data',
    headers: spec.rows.map((lf) => {
      const mem = tuple.find((x) => x.h === lf.hierarchy);
      return mem ? captionAt(mem, lf, depthOf) : { caption: '', level: lf };
    }),
    values: (cs.cells[r] ?? []).map((cell) => (typeof cell?.[0] === 'number' ? (cell[0] as number) : null)),
    formatted: (cs.cells[r] ?? []).map((cell) => styledCell(cell).text),
    styles: (cs.cells[r] ?? []).map((cell) => styledCell(cell).style),
  }));

  const stats = columns.map((_, c) => {
    let min = Infinity;
    let max = -Infinity;
    for (const row of rows) {
      const v = row.values[c];
      if (v !== null) {
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    }
    return { min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) ? max : 0 };
  });

  // ----- totals: from the cube, matched by member -----
  const lookup = totals ? totalsLookup(spec, depthOf, totals.queries, totals.results) : null;
  const keyOf = (headers: PivotHeaderCell[], last: number) => rowKey(spec, depthOf, last, (g) => headers[spec.rows.indexOf(g.deepest)]?.member?.u);
  const cubeTotal = (rowsOf: TotalRows, key: string, c: number) =>
    lookup && hasCubeTotal(columns[c].measure, spec, totals!.meta, rowsOf, false) ? lookup.column(rowsOf, key, cs.columns[c]) : null;
  /** The totals worked out from the rows on screen. Adding up ranks or running totals means nothing. */
  const visibleTotal = (m: MeasureField, vals: (number | null)[], t: TotalType) => (t === 'SUM' && isPositional(m) ? null : aggregate(vals, t));
  /** The one total a subtotal row or a total column shows for a measure: the cube's, else the first one chosen. */
  const mainTotal = (m: MeasureField): TotalType | undefined => (defaultTotals(m).includes('AGG') ? 'AGG' : defaultTotals(m)[0]);
  /** What each total row stands for, so that the total columns can ask for the same rows. */
  const totalKey = new Map<PivotRow, { rows: TotalRows; key: string }>();

  // ----- row subtotals (per level flagged showSubtotals, except innermost) -----
  const subLevels = subtotalLevels(spec);
  if (subLevels.length && rows.length) {
    const out: PivotRow[] = [];
    const open: { idx: number; start: number }[] = [];
    const flush = (upto: number, end: number) => {
      // close groups deeper-first
      for (let k = open.length - 1; k >= 0; k--) {
        const g = open[k];
        if (g.idx < upto) continue;
        const slice = out.slice(g.start).filter((x) => x.kind === 'data');
        const ref = out[g.start];
        const key = keyOf(ref.headers, g.idx);
        const vals = columns.map((col, c) => {
          const t = mainTotal(col.measure);
          return !t ? null : t === 'AGG' ? cubeTotal(g.idx, key, c) : visibleTotal(col.measure, slice.map((s) => s.values[c]), t);
        });
        const row: PivotRow = {
          key: `sub-${g.idx}-${end}-${ref.key}`,
          kind: 'subtotal',
          depth: g.idx,
          headers: spec.rows.map((lf, i) => ({
            caption: i < g.idx ? ref.headers[i].caption : i === g.idx ? tr('pivot.subtotal', { caption: ref.headers[i].caption }) : '',
            level: lf,
          })),
          values: vals,
          formatted: vals.map(() => null),
        };
        totalKey.set(row, { rows: g.idx, key });
        out.push(row);
        open.splice(k, 1);
      }
    };
    /** Two members can share a caption (Springfield), so groups are told apart by member where there is one. */
    const same = (a: PivotHeaderCell, b: PivotHeaderCell) => (a.member && b.member ? memberKey(a.member.u) === memberKey(b.member.u) : a.caption === b.caption);
    rows.forEach((row, r) => {
      const prev = r > 0 ? rows[r - 1] : null;
      for (const idx of subLevels) {
        const changed = !prev || row.headers.slice(0, idx + 1).some((h, i) => !same(h, prev.headers[i]));
        if (changed) {
          if (prev) flush(idx, r);
          if (!open.find((g) => g.idx === idx)) open.push({ idx, start: out.length });
        }
      }
      out.push(row);
    });
    flush(0, rows.length);
    rows = out;
  }

  // ----- grand totals (rows) -----
  const dataRows = rows.filter((r) => r.kind === 'data');
  if (spec.options.grandTotalRows && hasRows) {
    const types = new Set<TotalType>();
    spec.measures.forEach((m) => defaultTotals(m).forEach((t) => types.add(t)));
    for (const t of ['AGG', 'SUM', 'AVG', 'MIN', 'MAX'] as TotalType[]) {
      if (!types.has(t)) continue;
      const vals = columns.map((col, c) => {
        if (!defaultTotals(col.measure).includes(t)) return null;
        return t === 'AGG' ? cubeTotal('grand', '', c) : visibleTotal(col.measure, dataRows.map((d) => d.values[c]), t);
      });
      const row: PivotRow = {
        key: `total-${t}`,
        kind: 'total',
        totalType: t,
        headers: spec.rows.map((lf, i) => ({ caption: i === 0 ? tr(`pivot.grand.${t}`) : '', level: lf })),
        values: vals,
        formatted: vals.map(() => null),
      };
      if (t === 'AGG') totalKey.set(row, { rows: 'grand', key: '' });
      rows.push(row);
    }
  }

  // ----- grand totals (columns): one extra column per measure -----
  if (spec.options.grandTotalCols && spec.columns.length > 0) {
    const extra: PivotColumn[] = spec.measures
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => defaultTotals(m).length > 0)
      .map(({ m, i }) => ({
        key: `coltotal-${m.id}`,
        path: spec.columns.map((_, k) => ({ caption: k === 0 ? tr('pivot.total') : '' })),
        measure: m,
        measureIndex: i,
        format: columns.find((c) => c.measureIndex === i)?.format,
        additive: addsUp(m),
      }));
    const base = columns.length;
    // data rows come before the grand totals, whose "sum of rows" adds up the data rows' total column
    for (const row of rows) {
      extra.forEach((col) => {
        const m = col.measure;
        const t = mainTotal(m)!;
        const at = row.kind === 'data' ? { rows: 'data' as const, key: keyOf(row.headers, spec.rows.length - 1) } : totalKey.get(row);
        let v: number | null = null;
        if (!at) {
          if (defaultTotals(m).includes(row.totalType!)) v = visibleTotal(m, dataRows.map((d) => d.values[base + extra.indexOf(col)]), row.totalType!);
        } else if (t === 'AGG') {
          if (lookup && hasCubeTotal(m, spec, totals!.meta, at.rows, true)) v = lookup.columnTotal(at.rows, at.key, measureName(m));
        } else v = visibleTotal(m, columns.flatMap((c, k) => (c.measureIndex === col.measureIndex ? [row.values[k]] : [])), t);
        row.values.push(v);
        row.formatted.push(null);
      });
    }
    for (const col of extra) {
      let min = Infinity;
      let max = -Infinity;
      const k = base + extra.indexOf(col);
      dataRows.forEach((r) => {
        const v = r.values[k];
        if (v !== null) {
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
      });
      stats.push({ min: Number.isFinite(min) ? min : 0, max: Number.isFinite(max) ? max : 0 });
    }
    columns.push(...extra);
  }

  return {
    rowLevels: spec.rows,
    columnLevels: spec.columns,
    columns,
    rows,
    stats,
    rowCount: tuples.length,
    colCount: cs.columns.length,
    ...(cs.truncated ? { truncated: true } : {}),
  };
}
