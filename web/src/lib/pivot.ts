import { inferFormat } from './format';
import { measureName, splitUniqueName } from './mdx';
import type { AnalysisSpec, CellSetJson, LevelField, MeasureField, NumberFormat, OlapMember, TotalType } from './types';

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
}
export interface PivotModel {
  rowLevels: LevelField[];
  columnLevels: LevelField[];
  columns: PivotColumn[]; // data columns (+ column grand totals appended)
  rows: PivotRow[];
  stats: { min: number; max: number }[]; // per column over data rows
  rowCount: number;
  colCount: number;
}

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
  if (t === 'AGG') t = 'SUM';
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

export const TOTAL_LABEL: Record<TotalType, string> = { AGG: 'Total', SUM: 'Sum', AVG: 'Average', MIN: 'Min', MAX: 'Max' };

export function defaultTotals(m: MeasureField): TotalType[] {
  if (m.totals) return m.totals;
  return m.kind === 'rank' || m.kind === 'runningSum' || m.kind === 'pctRunningSum' ? [] : ['AGG'];
}

/** Visible-cell subtotals are only meaningful for additive (base) measures. */
const additive = (m: MeasureField) => m.kind === 'base';

/**
 * @param totalsCs optional result of the same query with the row axis removed: supplies the
 *   AGG grand total row (true cube totals, correct for ratios and distinct counts).
 */
export function buildPivot(spec: AnalysisSpec, cs: CellSetJson, depthOf: (l: string) => number, totalsCs?: CellSetJson | null): PivotModel {
  const byName = new Map(spec.measures.map((m, i) => [measureName(m), { m, i }]));

  // ----- columns -----
  const sampleFormatted: (string | null)[] = cs.columns.map((_, c) => {
    for (const row of cs.cells) if (row[c]?.[1]) return row[c][1];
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
    return { key: tuple.map((t) => t.u).join('|'), path, measure: found.m, measureIndex: found.i, format: fmt };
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
    formatted: (cs.cells[r] ?? []).map((cell) => cell?.[1] ?? null),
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

  // ----- row subtotals (per level flagged showSubtotals, except innermost) -----
  const subLevels = spec.rows.map((l, i) => (l.showSubtotals && i < spec.rows.length - 1 ? i : -1)).filter((i) => i >= 0);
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
        const vals = columns.map((col, c) => {
          const t = defaultTotals(col.measure)[0];
          return t && (additive(col.measure) || t !== 'AGG') ? aggregate(slice.map((s) => s.values[c]), t) : null;
        });
        out.push({
          key: `sub-${g.idx}-${end}-${ref.key}`,
          kind: 'subtotal',
          depth: g.idx,
          headers: spec.rows.map((lf, i) => ({
            caption: i < g.idx ? ref.headers[i].caption : i === g.idx ? `${ref.headers[i].caption} total` : '',
            level: lf,
          })),
          values: vals,
          formatted: vals.map(() => null),
        });
        open.splice(k, 1);
      }
    };
    rows.forEach((row, r) => {
      const prev = r > 0 ? rows[r - 1] : null;
      for (const idx of subLevels) {
        const changed = !prev || row.headers.slice(0, idx + 1).some((h, i) => h.caption !== prev.headers[i].caption);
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
  if (spec.options.grandTotalRows && hasRows) {
    const data = rows.filter((r) => r.kind === 'data');
    const types = new Set<TotalType>();
    spec.measures.forEach((m) => defaultTotals(m).forEach((t) => types.add(t)));
    const aggByKey = new Map<string, number | null>();
    if (totalsCs) {
      totalsCs.columns.forEach((tuple, c) => {
        const v = totalsCs.cells[0]?.[c]?.[0];
        aggByKey.set(tuple.map((t) => t.u).join('|'), typeof v === 'number' ? v : null);
      });
    }
    for (const t of ['AGG', 'SUM', 'AVG', 'MIN', 'MAX'] as TotalType[]) {
      if (!types.has(t)) continue;
      const vals = columns.map((col, c) => {
        if (!defaultTotals(col.measure).includes(t)) return null;
        if (t === 'AGG') {
          if (totalsCs) return aggByKey.get(col.key) ?? null;
          return additive(col.measure) ? aggregate(data.map((d) => d.values[c]), 'SUM') : null;
        }
        return aggregate(data.map((d) => d.values[c]), t);
      });
      rows.push({
        key: `total-${t}`,
        kind: 'total',
        totalType: t,
        headers: spec.rows.map((lf, i) => ({ caption: i === 0 ? (t === 'AGG' ? 'Grand total' : `Grand ${TOTAL_LABEL[t].toLowerCase()}`) : '', level: lf })),
        values: vals,
        formatted: vals.map(() => null),
      });
    }
  }

  // ----- grand totals (columns): one extra column per measure (SUM across column members) -----
  if (spec.options.grandTotalCols && spec.columns.length > 0) {
    const extra: PivotColumn[] = spec.measures
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => defaultTotals(m).length > 0)
      .map(({ m, i }) => ({
        key: `coltotal-${m.id}`,
        path: spec.columns.map((_, k) => ({ caption: k === 0 ? 'Total' : '' })),
        measure: m,
        measureIndex: i,
        format: columns.find((c) => c.measureIndex === i)?.format,
      }));
    for (const row of rows) {
      for (const col of extra) {
        const idxs = columns.map((c, k) => (c.measureIndex === col.measureIndex ? k : -1)).filter((k) => k >= 0);
        row.values.push(additive(col.measure) || defaultTotals(col.measure)[0] !== 'AGG' ? aggregate(idxs.map((k) => row.values[k]), defaultTotals(col.measure)[0]) : null);
        row.formatted.push(null);
      }
    }
    for (const col of extra) {
      let min = Infinity;
      let max = -Infinity;
      const k = columns.length + extra.indexOf(col);
      rows.filter((r) => r.kind === 'data').forEach((r) => {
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
  };
}
