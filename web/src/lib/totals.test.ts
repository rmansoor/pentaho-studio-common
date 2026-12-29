/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { newSpec } from '../analyzer/fields';
import { withTileTotals } from '../analyzer/useAnalysis';
import { buildPivot } from './pivot';
import { hasCubeTotal, isAdditive, totalsQueries } from './totals';
import type { AnalysisSpec, CellSetJson, CubeMeta, MeasureField, OlapFilter } from './types';

/*
 * CWBA-406: totals come from the cube. These check the queries' shape and that the pivot never adds up what it
 * shouldn't. pentaho-analytics-studio runs the same queries on a real Mondrian cube (TotalsGoldenTest).
 */

const T = '[Markets].[Territory]';
const C = '[Markets].[Country]';
const L = '[Product].[Line]';
const Y = '[Time].[Years]';
const depthOf = (l: string) => ({ [T]: 1, [C]: 2, [L]: 1, [Y]: 1 })[l] ?? 0;
const hier = (name: string, hasAll = true) => ({ uniqueName: name, name, caption: name, type: 'STANDARD', hierarchies: [{ uniqueName: name, name, caption: name, hasAll, levels: [] }] });
const measure = (name: string, aggregator: string) => ({ uniqueName: `[Measures].[${name}]`, name, caption: name, aggregator, calculated: aggregator === 'CALCULATED' });
const META: CubeMeta = {
  catalog: 'c',
  cube: 'Sales',
  caption: 'Sales',
  measures: [measure('Amount', 'SUM'), measure('Average', 'AVG'), measure('Buyers', 'UNKNOWN'), measure('Margin', 'UNKNOWN')],
  dimensions: [hier('[Markets]'), hier('[Product]'), hier('[Time]')],
};
const territory = { level: T, hierarchy: '[Markets]', caption: 'Territory', showSubtotals: true };
const country = { level: C, hierarchy: '[Markets]', caption: 'Country' };
const line = { level: L, hierarchy: '[Product]', caption: 'Line' };
const years = { level: Y, hierarchy: '[Time]', caption: 'Years' };
const base = (name: string, x: Partial<MeasureField> = {}): MeasureField => ({ id: name, kind: 'base', base: `[Measures].[${name}]`, caption: name, ...x });
const members = (level: string, hierarchy: string, ...u: string[]): OlapFilter => ({ id: `f${level}`, kind: 'members', mode: 'include', level, hierarchy, caption: level, members: u.map((x) => ({ u: x, c: x })) });
const spec = (o: Partial<AnalysisSpec>, options: Partial<AnalysisSpec['options']> = {}): AnalysisSpec => {
  const s = newSpec('c', 'Sales');
  return { ...s, rows: [territory, country], measures: [base('Amount')], ...o, options: { ...s.options, ...options } };
};

const mem = (u: string, l: string, h: string, d: number) => ({ u, c: u.slice(u.lastIndexOf('[') + 1, -1), l, h, d });
const meas = (name: string) => mem(`[Measures].[${name}]`, '[Measures].[MeasuresLevel]', '[Measures]', 0);
const ctry = (t: string, c: string) => mem(`[Markets].[${t}].[${c}]`, C, '[Markets]', 2);
const year = (y: string) => mem(`[Time].[${y}]`, Y, '[Time]', 1);
const cells = (...rows: (number | null)[][]): CellSetJson['cells'] => rows.map((r) => r.map((v) => [v, v === null ? null : String(v)]));

describe('totalsQueries', () => {
  it('asks for one query per subtotal level, one for the grand total and one for the column totals', () => {
    const s = spec({ rows: [territory, { ...country, showSubtotals: true }, line], columns: [years] }, { grandTotalCols: true });
    expect(totalsQueries(s, META, depthOf).map((q) => q.rows)).toEqual([0, 1, 'grand', 'data']);
    expect(totalsQueries(spec({ rows: [country] }, { grandTotalRows: false }), META, depthOf)).toEqual([]);
  });

  it("reads the parent's own value when nothing is filtered below it", () => {
    const [sub] = totalsQueries(spec({ filters: [members(T, '[Markets]', '[Markets].[EMEA]')] }), META, depthOf);
    expect(sub.mdx).toContain('NON EMPTY Hierarchize({[Markets].[EMEA]}) ON ROWS');
    expect(sub.mdx).not.toContain('Aggregate');
  });

  it('aggregates the members shown when a filter reaches below the subtotal', () => {
    const [sub] = totalsQueries(spec({ filters: [members(C, '[Markets]', '[Markets].[EMEA].[France]')] }), META, depthOf);
    expect(sub.mdx).toContain('MEMBER [Product].[__rt] AS Aggregate(CrossJoin(Intersect(Descendants([Markets].CurrentMember, [Markets].[Country]), [__r0]), {Ancestor([Product].DefaultMember, [Product].Levels(0))})), SOLVE_ORDER = -10');
  });

  it('gives no query, not a wrong one, when the cube has no free hierarchy to aggregate in', () => {
    const only = { ...META, dimensions: [hier('[Markets]')] };
    expect(totalsQueries(spec({ filters: [members(C, '[Markets]', '[Markets].[EMEA].[France]')] }, { grandTotalRows: false }), only, depthOf)).toEqual([{ rows: 0, mdx: null }]);
  });

  it('has no total for ranks, running totals, shares of averages, or a trend whose periods are totalled away', () => {
    const trend = base('Amount', { kind: 'trend', trend: { type: 'prev', level: Y, hierarchy: '[Time]', periods: 1 } });
    const s = spec({ columns: [years] });
    for (const kind of ['rank', 'runningSum', 'pctRunningSum'] as const) expect(hasCubeTotal(base('Amount', { kind }), s, META, 'grand', false)).toBe(false);
    expect(hasCubeTotal(base('Amount', { kind: 'pctOf' }), s, META, 0, false)).toBe(true);
    expect(hasCubeTotal(base('Average', { kind: 'pctOf' }), s, META, 0, false)).toBe(false);
    expect(hasCubeTotal(trend, s, META, 0, false)).toBe(true);
    expect(hasCubeTotal(trend, s, META, 0, true)).toBe(false);
    expect(hasCubeTotal(trend, spec({ rows: [territory, years] }), META, 0, false)).toBe(false);
    // a formula that uses a rank has none either
    const rank = base('Amount', { id: 'r', kind: 'rank' });
    const calc: MeasureField = { id: 'c', kind: 'calc', caption: 'c', expression: '[Measures].[__r] * 2' };
    expect(hasCubeTotal(calc, spec({ measures: [rank, calc] }), META, 'grand', false)).toBe(false);
  });
});

describe('totals in the pivot', () => {
  const main: CellSetJson = { columns: [[meas('Margin')]], rows: [[ctry('EMEA', 'France')], [ctry('EMEA', 'Spain')], [ctry('NA', 'USA')]], cells: cells([0.4], [0.3], [0.1]) };
  const s = spec({ measures: [base('Margin')] });

  it('shows the cube’s subtotal: 40% and 30% margin are 36%, not 70%', () => {
    const queries = totalsQueries(s, META, depthOf);
    // the rows come back in another order: matched by member, not position
    const sub: CellSetJson = { columns: main.columns, rows: [[mem('[Markets].[NA]', T, '[Markets]', 1)], [mem('[Markets].[EMEA]', T, '[Markets]', 1)]], cells: cells([0.1], [0.36]) };
    const grand: CellSetJson = { columns: main.columns, rows: [], cells: cells([0.2]) };
    const p = buildPivot(s, main, depthOf, { meta: META, queries, results: [sub, grand] });
    expect(p.rows.filter((r) => r.kind !== 'data').map((r) => r.values[0])).toEqual([0.36, 0.1, 0.2]);
  });

  it('works an average out from the sum and count of its column, where the cube has both (CWBA-416)', () => {
    const meta: CubeMeta = { ...META, measures: META.measures.map((m) => (m.name === 'Average' ? { ...m, averageOf: { sum: '[Measures].[Amount]', count: '[Measures].[Amounts]' } } : m)) };
    const s2 = spec({ rows: [country], columns: [years], measures: [base('Average'), base('Amount')], filters: [members(C, '[Markets]', '[Markets].[EMEA].[France]', '[Markets].[NA].[USA]')] }, { grandTotalRows: true, grandTotalCols: true });
    const queries = totalsQueries(s2, meta, depthOf);
    for (const q of queries) {
      expect(q.mdx).toContain('MEMBER [Measures].[__avg__Average] AS IIf(IsEmpty([Measures].[Amounts]) OR [Measures].[Amounts] = 0, NULL, [Measures].[Amount] / [Measures].[Amounts])');
      expect(q.mdx).toContain('{[Measures].[__avg__Average], [Measures].[Amount]}');
    }
    // without the pair, the average itself
    expect(totalsQueries(s2, META, depthOf).every((q) => !q.mdx?.includes('__avg__'))).toBe(true);
    // the answers are read back as the average's
    const avg = mem('[Measures].[__avg__Average]', '[Measures].[MeasuresLevel]', '[Measures]', 0);
    const main2: CellSetJson = { columns: [[year('2003'), meas('Average')], [year('2003'), meas('Amount')]], rows: [[ctry('EMEA', 'France')], [ctry('NA', 'USA')]], cells: cells([10, 20], [30, 60]) };
    const results = queries.map((q): CellSetJson => {
      const cols = q.rows === 'data' ? [[mem('[Time].[__ct]', Y, '[Time]', 1), avg], [mem('[Time].[__ct]', Y, '[Time]', 1), meas('Amount')]] : [[year('2003'), avg], [year('2003'), meas('Amount')]];
      return q.rows === 'data' ? { columns: cols, rows: main2.rows, cells: cells([11, 22], [33, 66]) } : { columns: cols, rows: [], cells: cells([25, 80]) };
    });
    const p = buildPivot(s2, main2, depthOf, { meta, queries, results });
    expect(p.rows.map((r) => r.values)).toEqual([[10, 20, 11, 22], [30, 60, 33, 66], [25, 80, null, null]]);
  });

  it.each(['Amount', 'Average', 'Buyers', 'Margin'])('never adds up %s when the cube’s totals aren’t passed in, loaded, or whole', (name) => {
    const spec2 = spec({ columns: [years], measures: [base(name)] }, { grandTotalCols: true });
    const cs: CellSetJson = { columns: [[year('2003'), meas(name)], [year('2004'), meas(name)]], rows: main.rows, cells: cells([4, 3], [2, 1], [5, 6]) };
    const queries = totalsQueries(spec2, META, depthOf);
    const totalCells = (totals?: Parameters<typeof buildPivot>[3]) =>
      buildPivot(spec2, cs, depthOf, totals).rows.flatMap((r) => (r.kind === 'data' ? r.values.slice(2) : r.values));
    const blank = Array(3 + 3 * 3).fill(null);
    expect(totalCells()).toEqual(blank);
    expect(totalCells({ meta: META, queries, results: [undefined, undefined, undefined] })).toEqual(blank);
    expect(totalCells({ meta: META, queries, results: queries.map(() => ({ columns: [], rows: [], cells: [] })) })).toEqual(blank);
  });

  it('keeps the totals that say they are worked out from the rows, but never a sum of ranks', () => {
    const avg = spec({ measures: [base('Margin', { totals: ['AVG'] }), base('Margin', { id: 'r', kind: 'rank', totals: ['SUM'] })] });
    const cs: CellSetJson = { columns: [[meas('Margin')], [{ ...meas('__r') }]], rows: main.rows, cells: cells([0.4, 1], [0.3, 2], [0.1, 3]) };
    const subs = buildPivot(avg, cs, depthOf).rows.filter((r) => r.kind === 'subtotal').map((r) => r.values);
    expect(subs[0][0]).toBeCloseTo(0.35);
    expect(subs.map((v) => v[1])).toEqual([null, null]);
  });

  it('tells two parents with the same caption apart', () => {
    const rows = [{ level: '[Geo].[City]', hierarchy: '[Geo]', caption: 'City', showSubtotals: true }, line];
    const city = (st: string) => mem(`[Geo].[${st}].[Springfield]`, '[Geo].[City]', '[Geo]', 2);
    const l = mem('[Product].[Cars]', L, '[Product]', 1);
    const s2 = spec({ rows }, { grandTotalRows: false });
    const cs: CellSetJson = { columns: [[meas('Amount')]], rows: [[city('IL'), l], [city('MA'), l]], cells: cells([1], [2]) };
    const sub: CellSetJson = { columns: cs.columns, rows: [[city('IL')], [city('MA')]], cells: cells([10], [20]) };
    const p = buildPivot(s2, cs, (x) => (x === '[Geo].[City]' ? 2 : 1), { meta: META, queries: [{ rows: 0, mdx: '' }], results: [sub] });
    expect(p.rows.map((r) => [r.kind, r.values[0]])).toEqual([['data', 1], ['subtotal', 10], ['data', 2], ['subtotal', 20]]);
  });

  it('without a cube, adds up only what the caller says may be', () => {
    const s2 = spec({ measures: [base('Amount', { additive: true }), base('Average', { additive: false }), base('Buyers')] });
    const cs: CellSetJson = { columns: [[meas('Amount')], [meas('Average')], [meas('Buyers')]], rows: main.rows, cells: cells([1, 1, 1], [2, 2, 2], [3, 3, 3]) };
    expect(buildPivot(s2, cs, depthOf).columns.map((c) => c.additive)).toEqual([true, false, false]);
    // part of the rows: not even a sum adds up to the total
    expect(buildPivot(s2, { ...cs, truncated: true }, depthOf).truncated).toBe(true);
  });

  it('a formula that only adds and subtracts sums adds up; any other may not', () => {
    const calc = (expression: string) => isAdditive({ id: 'c', kind: 'calc', caption: 'c', expression }, META);
    expect(calc('([Measures].[Amount] + [Measures].[Amount]) - [Measures].[amount]')).toBe(true);
    for (const e of ['[Measures].[Amount] / [Measures].[Amount]', '[Measures].[Amount] - [Measures].[Average]', '[Measures].[Amount] - 5', '[Measures].[Nowhere]', '']) expect(calc(e), e).toBe(false);
  });

  it('a file can’t say that a cube’s average adds up', () => {
    const s2 = spec({ measures: [base('Average', { additive: true })] });
    const cs: CellSetJson = { columns: [[meas('Average')]], rows: main.rows, cells: cells([1], [2], [3]) };
    expect(buildPivot(s2, cs, depthOf, { meta: META, queries: [], results: [] }).columns[0].additive).toBe(false);
  });

  it('asks for measures limited to a period apart, without aggregating their periods', () => {
    const M = '[Time].[Months]';
    const depth = (l: string) => (l === M ? 2 : depthOf(l));
    const period = { ...members(M, '[Time]', '[Time].[2003].[1]', '[Time].[2004].[1]'), id: 'p-period' };
    const limited = base('Amount', { kind: 'calc', expression: 'Aggregate({}, [Measures].[Amount])', window: { hierarchy: '[Time]', filter: 'p-period' } });
    const queries = totalsQueries(spec({ rows: [years], measures: [limited, base('Average')], filters: [period] }), META, depth);
    expect(queries.map((q) => q.rows)).toEqual(['grand', 'grand']);
    expect(queries[0].mdx).toContain('{[Measures].[Average]} ON COLUMNS');
    expect(queries[0].mdx).toContain('AS Aggregate([__r0])');
    expect(queries[1].mdx).toContain('{[Measures].[__Amount]} ON COLUMNS');
    expect(queries[1].mdx).not.toContain('[__rt]');
  });

  it('marks which columns may be added up, for KPI tiles without a total, and asks for tiles’ totals', () => {
    const s2 = spec({ measures: [base('Amount'), base('Average')] });
    const cs: CellSetJson = { columns: [[meas('Amount')], [meas('Average')]], rows: main.rows, cells: cells([1, 1], [2, 2], [3, 3]) };
    expect(buildPivot(s2, cs, depthOf, { meta: META, queries: [], results: [] }).columns.map((c) => c.additive)).toEqual([true, false]);
    expect(withTileTotals(spec({ view: 'kpi' }, { grandTotalRows: false })).options.grandTotalRows).toBe(true);
    // a tile is the measure's total, whatever totals the table shows; ranks have none
    const tiles = withTileTotals(spec({ view: 'kpi', measures: [base('Average', { totals: ['SUM'] }), base('Amount', { kind: 'rank' })] }));
    expect(tiles.measures.map((m) => m.totals)).toEqual([['AGG'], undefined]);
    expect(withTileTotals(spec({}, { grandTotalRows: false })).options.grandTotalRows).toBe(false);
  });
});
