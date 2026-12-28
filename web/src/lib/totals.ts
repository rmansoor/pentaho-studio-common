/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { bracket, crossJoin, filterSets, groupByHierarchy, measureDefinitions, measureName, splitUniqueName, type AxisHierarchy } from './mdx';
import type { AnalysisSpec, CellSetJson, CubeMeta, LevelField, MeasureField, MeasureMeta, OlapMember, TotalType } from './types';

/**
 * Totals from the cube (CWBA-406).
 *
 * A subtotal or a column total of an average, a distinct count or a ratio can't be worked out from the cells on screen,
 * so the cube gives every one of them: one query per subtotal level, one for the grand total row and one for the total
 * columns. The report's own query isn't touched.
 *
 * In a totals query each row level that is totalled away is either
 *  - the hierarchy's All member (nothing filters it), or the parent itself (nothing filters below it); or
 *  - a calculated member that aggregates the members the report shows. Mondrian rolls that up by the measure's own
 *    aggregator, and works ratios out from the rolled-up parts.
 * Results are matched to the pivot's rows and columns by member, never by position or caption.
 */

const ROW_TOTAL = '__rt';
/** Marks an average that a totals query works out from its sum and count; see {@link totalName}. */
const AVERAGE = '__avg__';
const COL_TOTAL = '__ct';
/** Below every measure's solve order (0): a ratio is worked out from aggregated parts, not aggregated itself. */
const ROW_SOLVE = 'SOLVE_ORDER = -10';
const COL_SOLVE = 'SOLVE_ORDER = -11';

/** Which rows a query totals: an index into spec.rows (subtotals of that level), 'grand', or 'data' (the report's rows). */
export type TotalRows = number | 'grand' | 'data';

export interface TotalsQuery {
  rows: TotalRows;
  /** Null when the cube gives no way to work these totals out: they stay blank. */
  mdx: string | null;
}

export function defaultTotals(m: MeasureField): TotalType[] {
  if (m.totals) return m.totals;
  return isPositional(m) ? [] : ['AGG'];
}

/** Rank and running totals depend on a row's place among the others: no total of them means anything. */
export const isPositional = (m: MeasureField) => m.kind === 'rank' || m.kind === 'runningSum' || m.kind === 'pctRunningSum';

/** Whether adding up a cube measure's cells gives its total (also when limited to a period). Mondrian reports distinct counts as UNKNOWN. */
export function isAdditive(m: MeasureField, meta: CubeMeta | undefined): boolean {
  if (m.kind === 'calc' && !m.window) return isSumOfSums(m.expression ?? '', meta);
  const agg = meta?.measures.find((x) => x.uniqueName === m.base)?.aggregator?.toUpperCase();
  return (m.kind === 'base' || !!m.window) && (agg === 'SUM' || agg === 'COUNT');
}

/** A formula that only adds and subtracts sums and counts ([Measures].[Sales] - [Measures].[Cost]) adds up like them. */
function isSumOfSums(expression: string, meta: CubeMeta | undefined): boolean {
  const names = expression.match(/\[Measures\]\.\[(?:[^\]]|\]\])+\]/gi) ?? [];
  const rest = names.reduce((s, n) => s.replace(n, ''), expression);
  const adds = (n: string) => ['SUM', 'COUNT'].includes(meta?.measures.find((x) => x.uniqueName.toLowerCase() === n.toLowerCase())?.aggregator?.toUpperCase() ?? '');
  return names.length > 0 && /^[\s()+-]*$/.test(rest) && names.every(adds);
}

/** Whether the row levels totalled away (or rolled up) in `rows` include any of this hierarchy's. */
function rollsUpRows(spec: AnalysisSpec, rows: TotalRows, hierarchy: string): boolean {
  if (rows === 'data') return false;
  return spec.rows.slice(rows === 'grand' ? 0 : rows + 1).some((l) => l.hierarchy === hierarchy);
}

/**
 * Whether a measure has a total of its own for these rows, and in the total columns when `colTotal`. Where it has none
 * the cell is blank.
 */
export function hasCubeTotal(m: MeasureField, spec: AnalysisSpec, meta: CubeMeta | undefined, rows: TotalRows, colTotal: boolean, seen: string[] = []): boolean {
  switch (m.kind) {
    case 'base':
      return true;
    case 'calc': {
      // a formula may use other measures of the report: it has a total where they all do
      if (seen.includes(m.id)) return false;
      const used = spec.measures.filter((x) => x.kind !== 'base' && x.id !== m.id && (m.expression ?? '').toLowerCase().includes(measureName(x).toLowerCase()));
      return used.every((x) => hasCubeTotal(x, spec, meta, rows, colTotal, [...seen, m.id]));
    }
    case 'pctOf':
      return isAdditive({ ...m, kind: 'base' }, meta);
    case 'trend': {
      const h = m.trend?.hierarchy ?? '';
      return !rollsUpRows(spec, rows, h) && !(colTotal && spec.columns.some((l) => l.hierarchy === h));
    }
    default:
      return false;
  }
}

/** The row levels (indexes) that show subtotals; the innermost level has none. */
export const subtotalLevels = (spec: AnalysisSpec): number[] => spec.rows.flatMap((l, i) => (l.showSubtotals && i < spec.rows.length - 1 ? [i] : []));

export const wantsColumnTotals = (spec: AnalysisSpec) => spec.options.grandTotalCols && spec.columns.length > 0;

/** Whether the table shows any total. */
export const wantsTotals = (spec: AnalysisSpec) => subtotalLevels(spec).length > 0 || wantsColumnTotals(spec) || (spec.options.grandTotalRows && spec.rows.length > 0);

/** The queries a report's totals need, in no particular order; none when nothing asks for a total. */
export function totalsQueries(spec: AnalysisSpec, meta: CubeMeta, depthOf: (level: string) => number): TotalsQuery[] {
  if (!spec.measures.length) return [];
  const out: TotalRows[] = subtotalLevels(spec);
  if (spec.options.grandTotalRows && spec.rows.length) out.push('grand');
  if (wantsColumnTotals(spec)) out.push('data');
  // measures limited to a period by their own formula are asked for apart from the rest: the period's filter isn't
  // theirs to aggregate over (their formula has no answer for an aggregate of periods)
  const limited = spec.measures.find((m) => m.window)?.window;
  const asks: { pick: (m: MeasureField) => boolean; ignore?: string }[] = limited ? [{ pick: (m) => !m.window }, { pick: (m) => !!m.window, ignore: limited.filter }] : [{ pick: () => true }];
  return out.flatMap((rows) =>
    asks.flatMap(({ pick, ignore }) => {
      const mdx = totalsMdx(spec, meta, depthOf, rows, pick, ignore);
      return mdx === undefined ? [] : [{ rows, mdx }];
    }),
  );
}

/** One totals query, for the measures `pick` names and leaving the filter `ignore` to their formulas; undefined when no measure has a total there, null when there is no way to ask for it. */
function totalsMdx(source: AnalysisSpec, meta: CubeMeta, depthOf: (level: string) => number, rows: TotalRows, pick: (m: MeasureField) => boolean, ignore?: string): string | null | undefined {
  // order doesn't matter here, so nothing is sorted
  const plain = (l: LevelField): LevelField => ({ ...l, sort: null });
  const spec: AnalysisSpec = { ...source, rows: source.rows.map(plain), columns: source.columns.map(plain) };
  const colTotals = wantsColumnTotals(spec);
  const measures = spec.measures.filter(
    (m) => pick(m) && defaultTotals(m).includes('AGG') && (hasCubeTotal(m, spec, meta, rows, rows === 'data') || (colTotals && hasCubeTotal(m, spec, meta, rows, true))),
  );
  if (!measures.length) return undefined;

  const hierarchies = meta.dimensions.flatMap((d) => d.hierarchies);
  const hasAll = (h: string) => hierarchies.find((x) => x.uniqueName === h)?.hasAll ?? false;
  const counted = spec.filters.filter((f) => f.id !== ignore);
  const filtered = (h: string) => counted.some((f) => f.hierarchy === h);
  const rowGroups = groupByHierarchy(spec.rows, depthOf);
  const colGroups = groupByHierarchy(spec.columns, depthOf);
  const sets = filterSets(spec, depthOf, meta);
  const rowSets = rowGroups.map((g) => sets.axis(g));
  const colSets = colGroups.map((g) => sets.axis(g));
  const withs = measureDefinitions(spec, rowGroups, crossJoin(rowSets), sets.acrossColumns);
  const axisHier = new Set([...rowGroups, ...colGroups].map((g) => g.hierarchy));

  /**
   * The All member: by way of the default member, because a role can hide All from its level while still rolling up what
   * the user may see. Without an All, any member will do: an aggregate beside it puts the real members in its place.
   */
  const top = (h: string) => (hasAll(h) ? `{Ancestor(${h}.DefaultMember, ${h}.Levels(0))}` : `{${h}.DefaultMember}`);
  const total = (h: string, name: string) => `${h}.${bracket(name)}`;

  // ----- rows -----
  let rowAxis: string[] = [];
  if (rows === 'data') rowAxis = rowSets;
  else {
    const kept = groupByHierarchy(spec.rows.slice(0, rows === 'grand' ? 0 : rows + 1), depthOf);
    const parts: string[] = []; // what the aggregate runs over, for each hierarchy that needs one
    let aggregate = false;
    const collapsed: AxisHierarchy[] = [];
    rowAxis = rowGroups.map((g, i) => {
      const k = kept.find((x) => x.hierarchy === g.hierarchy);
      const shown = `[__r${i}]`;
      if (!k) {
        collapsed.push(g);
        if (filtered(g.hierarchy) || !hasAll(g.hierarchy)) {
          withs.push(`SET ${shown} AS ${rowSets[i]}`);
          parts.push(shown);
          aggregate = true;
        } else parts.push(top(g.hierarchy));
        return top(g.hierarchy);
      }
      const keptDepth = depthOf(k.deepest.level);
      if (keptDepth >= depthOf(g.deepest.level)) return rowSets[i];
      // filters at or above the kept level pick its members; only one below it changes what a member adds up to
      if (!counted.some((f) => f.hierarchy === g.hierarchy && depthOf(f.level) > keptDepth)) return sets.axis(k);
      withs.push(`SET ${shown} AS ${rowSets[i]}`);
      parts.push(`Intersect(Descendants(${g.hierarchy}.CurrentMember, ${g.deepest.level}), ${shown})`);
      aggregate = true;
      return `Generate(${shown}, {Ancestor(${g.hierarchy}.CurrentMember, ${k.deepest.level})})`;
    });
    if (aggregate) {
      // the aggregate is a member of a hierarchy these rows don't show: one totalled away, or one the report doesn't use
      const host = collapsed[0]?.hierarchy ?? hierarchies.find((h) => h.hasAll && !axisHier.has(h.uniqueName) && !filtered(h.uniqueName))?.uniqueName;
      if (!host) return null;
      const member = total(host, ROW_TOTAL);
      if (collapsed.length) rowAxis[rowGroups.indexOf(collapsed[0])] = `{${member}}`;
      else {
        parts.push(top(host));
        rowAxis.push(`{${member}}`);
      }
      withs.push(`MEMBER ${member} AS Aggregate(${crossJoin(parts)}), ${ROW_SOLVE}`);
    }
  }

  // ----- columns -----
  for (const m of measures) {
    const of = averageOf(m, meta);
    if (of) withs.push(`MEMBER ${totalName(m, meta)} AS IIf(IsEmpty(${of.count}) OR ${of.count} = 0, NULL, ${of.sum} / ${of.count})`);
  }
  const measureSet = '{' + measures.map((m) => totalName(m, meta)).join(', ') + '}';
  const columnSets: string[] = [];
  if (colTotals) {
    const aggregate = colGroups.some((g) => filtered(g.hierarchy) || !hasAll(g.hierarchy));
    const tuple = colGroups.map((g) => top(g.hierarchy));
    if (aggregate) {
      const member = total(colGroups[0].hierarchy, COL_TOTAL);
      const parts = colGroups.map((g, i) => (filtered(g.hierarchy) || !hasAll(g.hierarchy) ? colSets[i] : top(g.hierarchy)));
      withs.push(`SET [__cols] AS ${crossJoin(parts)}`, `MEMBER ${member} AS Aggregate([__cols]), ${COL_SOLVE}`);
      tuple[0] = `{${member}}`;
    }
    columnSets.push(crossJoin([...tuple, measureSet]));
  }
  if (rows !== 'data') columnSets.unshift(crossJoin([...colSets, measureSet]));
  const columns = columnSets.length > 1 ? `{${columnSets.join(', ')}}` : columnSets[0];

  const where = sets.slicer();
  const defined = [...sets.definitions, ...withs];
  const ne = spec.options.showEmpty ? '' : 'NON EMPTY ';
  let mdx = defined.length ? `WITH\n  ${defined.join('\n  ')}\n` : '';
  mdx += `SELECT\n  ${ne}${columns} ON COLUMNS`;
  if (rowAxis.length) mdx += `,\n  ${ne}${crossJoin(rowAxis)} ON ROWS`;
  return `${mdx}\nFROM ${bracket(meta.cube)}${where}`;
}

/**
 * An average's subtotals the cube works out group by group, with one database query each, and it can't total more than
 * mondrian.rolap.maxConstraints members at all (CWBA-416, CWBA-520). Its sum and count roll up like any sum, so where
 * the cube has both for the same column, totals ask for them instead. A count counts the column's values, as an
 * average does, so empty values change neither.
 */
function averageOf(m: MeasureField, meta: CubeMeta): MeasureMeta['averageOf'] {
  return m.kind === 'base' ? meta.measures.find((x) => x.uniqueName === m.base)?.averageOf : undefined;
}

/** The measure a totals query asks for: the measure itself, or its average worked out from sum and count. */
function totalName(m: MeasureField, meta: CubeMeta): string {
  return averageOf(m, meta) ? `[Measures].${bracket(AVERAGE + splitUniqueName(m.base!).pop())}` : measureName(m);
}

/** The measure a totals result is for, whichever way the query asked for it. */
const resultMeasure = (u: string) => {
  const name = splitUniqueName(u).pop() ?? '';
  return name.startsWith(AVERAGE) ? `[Measures].${bracket(name.slice(AVERAGE.length))}` : u;
};

// ---------------- reading the results ----------------

const SEP = '\u0001';
/** A member's identity whatever way its name is written: [Time].&[2004] and [Time].[2004] are one member. */
export const memberKey = (u: string) => splitUniqueName(u).join('\u0000');

/** The key of a row shown down to spec.rows[last]: its innermost member in each hierarchy. */
export function rowKey(spec: AnalysisSpec, depthOf: (level: string) => number, last: number, memberAt: (g: AxisHierarchy) => string | undefined): string {
  return groupByHierarchy(spec.rows.slice(0, last + 1), depthOf)
    .map((g) => memberKey(memberAt(g) ?? ''))
    .join(SEP);
}

const columnKey = (spec: AnalysisSpec, tuple: OlapMember[]) => {
  const levels = [...new Set(spec.columns.map((l) => l.hierarchy))].map((h) => memberKey(tuple.find((t) => t.h === h)?.u ?? ''));
  return [...levels, resultMeasure(tuple[tuple.length - 1]?.u ?? '')].join(SEP);
};

export interface TotalsLookup {
  /** The cube's total for these rows (`key` from {@link rowKey}) in one of the report's columns. */
  column: (rows: TotalRows, key: string, tuple: OlapMember[]) => number | null;
  /** The same in a measure's total column. */
  columnTotal: (rows: TotalRows, key: string, measure: string) => number | null;
}

/** Indexes the totals queries' results by the members they are for. Anything missing reads as null: a blank cell. */
export function totalsLookup(spec: AnalysisSpec, depthOf: (level: string) => number, queries: TotalsQuery[], results: (CellSetJson | null | undefined)[]): TotalsLookup {
  const cells = new Map<string, number | null>();
  const first = groupByHierarchy(spec.columns, depthOf)[0];
  const isTotalColumn = (tuple: OlapMember[]) => {
    const m = first && tuple.find((t) => t.h === first.hierarchy);
    return !!m && (m.l !== first.deepest.level || splitUniqueName(m.u).pop() === COL_TOTAL);
  };
  queries.forEach((q, i) => {
    const cs = results[i];
    if (!cs) return;
    const last = q.rows === 'data' ? spec.rows.length - 1 : q.rows === 'grand' ? -1 : q.rows;
    const columns = cs.columns.map((t) => (isTotalColumn(t) ? `T${SEP}${resultMeasure(t[t.length - 1].u)}` : `C${SEP}${columnKey(spec, t)}`));
    cs.cells.forEach((row, r) => {
      const key = rowKey(spec, depthOf, last, (g) => cs.rows[r]?.find((m) => m.h === g.hierarchy)?.u);
      row.forEach((cell, c) => cells.set(`${q.rows}${SEP}${key}${SEP}${columns[c]}`, typeof cell?.[0] === 'number' ? cell[0] : null));
    });
  });
  return {
    column: (rows, key, tuple) => cells.get(`${rows}${SEP}${key}${SEP}C${SEP}${columnKey(spec, tuple)}`) ?? null,
    columnTotal: (rows, key, measure) => cells.get(`${rows}${SEP}${key}${SEP}T${SEP}${measure}`) ?? null,
  };
}
