/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { newSpec } from '../analyzer/fields';
import { cellMembers, cellTotal, detailsPlan, detailsQuery, MAX_DETAIL_MEMBERS, sameNumber } from './details';
import { buildPivot } from './pivot';
import type { AnalysisSpec, CellSetJson, CubeMeta, OlapFilter, OlapMember } from './types';

/* CWBA-408: the shape of the details query. pentaho-analytics-studio runs these on a real Mondrian (DetailsGoldenTest). */

const T = '[Markets].[Territory]';
const C = '[Markets].[Country]';
const L = '[Product].[Line]';
const AMOUNT = '[Measures].[Amount]';
const depthOf = (l: string) => ({ [T]: 1, [C]: 2, [L]: 1 })[l] ?? 0;
const hier = (name: string, hasAll = true) => ({ uniqueName: name, name, caption: name, type: 'STANDARD', hierarchies: [{ uniqueName: name, name, caption: name, hasAll, levels: [] }] });
const META: CubeMeta = { catalog: 'c', cube: 'Sales', caption: 'Sales', measures: [], dimensions: [hier('[Markets]'), hier('[Product]'), hier('[Calendar]', false)] };
const level = (l: string, caption: string) => ({ level: l, hierarchy: l.slice(0, l.indexOf('.')), caption });
const spec = (filters: OlapFilter[], o: Partial<AnalysisSpec> = {}): AnalysisSpec => ({ ...newSpec('c', 'Sales'), rows: [level(T, 'Territory'), level(C, 'Country')], filters, ...o });
const on = (l: string) => ({ id: l, level: l, hierarchy: l.slice(0, l.indexOf('.')), caption: l });
const members = (l: string, ...u: string[]): OlapFilter => ({ ...on(l), kind: 'members', mode: 'include', members: u.map((x) => ({ u: x, c: x })) });
const top = (l: string): OlapFilter => ({ ...on(l), kind: 'topN', mode: 'top', count: 1, measure: AMOUNT });
const m = (u: string, l: string, d: number): OlapMember => ({ u, c: u, l, h: l.slice(0, l.indexOf('.')), d });
const EMEA = m('[Markets].[EMEA]', T, 1);
const FRANCE = m('[Markets].[EMEA].[France]', C, 2);
const found = (...u: string[]): CellSetJson => ({ columns: [], rows: u.map((x) => [m(x, L, 1)]), cells: [] });
const never = () => Promise.reject(new Error('no lookup expected'));
const build = (s: AnalysisSpec, at: OlapMember[], run: (mdx: string) => Promise<CellSetJson> = never) => detailsQuery(detailsPlan(s, META, depthOf, AMOUNT, at), run);

describe('detailsQuery', () => {
  it('is the clicked cell alone when nothing is filtered', async () => {
    expect(await build(spec([]), [FRANCE])).toEqual({ mdx: `SELECT {${AMOUNT}} ON COLUMNS\nFROM [Sales]\nWHERE {[Markets].[EMEA].[France]}`, leftOut: [] });
    expect((await build(spec([]), [])).mdx).toBe(`SELECT {${AMOUNT}} ON COLUMNS\nFROM [Sales]`);
  });

  it('applies filters with several values', async () => {
    const q = await build(spec([members(L, '[Product].[Cars]', '[Product].[Planes]')]), [FRANCE]);
    expect(q.mdx).toContain('CrossJoin({[Markets].[EMEA].[France]}, {{[Product].[Cars], [Product].[Planes]}})');
  });

  it('limits a subtotal and a grand total to the members shown', async () => {
    const s = spec([members(C, '[Markets].[EMEA].[France]')]);
    expect((await build(s, [EMEA])).mdx).toContain('Intersect(Descendants([Markets].[EMEA], [Markets].[Country]), ');
    expect((await build(s, [])).mdx).toContain('[Markets].[EMEA].[France]');
    // a filter at the subtotal's own level already chose it
    expect((await build(spec([members(T, EMEA.u)]), [EMEA])).mdx).toContain('WHERE {[Markets].[EMEA]}');
  });

  it('keeps a total over a hierarchy without an All member to the members shown', async () => {
    expect((await build(spec([], { rows: [level('[Calendar].[Year]', 'Year')] }), [])).mdx).toContain('[Calendar].[Year].Members');
  });

  it('looks up the members of value-based filters and writes them out', async () => {
    const asked: string[] = [];
    const q = await build(spec([top(L)]), [FRANCE], async (mdx) => (asked.push(mdx), found('[Product].[Cars]')));
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/TopCount\(\[Product\]\.\[Line\]\.Members, 1, [\s\S]* ON ROWS\nFROM \[Sales\]$/);
    expect(q.mdx).toContain('CrossJoin({[Markets].[EMEA].[France]}, {[Product].[Cars]})');
    expect(q.mdx).not.toContain('TopCount');
  });

  it("looks up a total's rows within the other filters, as the report does", async () => {
    const asked: string[] = [];
    await build(spec([top(C), members(L, '[Product].[Cars]')]), [], async (mdx) => (asked.push(mdx), found('[Markets].[NA].[USA]')));
    expect(asked[0]).toMatch(/TopCount[\s\S]*WHERE \{\{\[Product\]\.\[Cars\]\}\}$/);
  });

  it('has no rows when a filter leaves nothing', async () => {
    expect((await build(spec([top(L)]), [FRANCE], async () => found())).mdx).toBeNull();
  });

  it('names a filter with too many members instead of applying it silently', async () => {
    const many = async () => found(...Array.from({ length: MAX_DETAIL_MEMBERS + 1 }, (_, i) => `[Product].[${i}]`));
    const q = await build(spec([top(L)]), [FRANCE], many);
    expect(q.leftOut.map((f) => f.id)).toEqual([L]);
    expect(q.mdx).toContain('WHERE {[Markets].[EMEA].[France]}');
    // a subtotal stays within its own member
    expect((await build(spec([top(C)]), [EMEA], many)).mdx).toContain('WHERE {[Markets].[EMEA]}');
  });
});

it('knows what each cell of a pivot is for, subtotals and totals too', () => {
  const s = spec([], { rows: [{ ...level(T, 'Territory'), showSubtotals: true }, level(C, 'Country')], columns: [level(L, 'Line')], measures: [{ id: 'a', kind: 'base', base: AMOUNT, caption: 'Amount' }] });
  const cars = m('[Product].[Cars]', L, 1);
  const amount: OlapMember = { u: AMOUNT, c: 'Amount', l: '[Measures].[MeasuresLevel]', h: '[Measures]', d: 0 };
  const usa = m('[Markets].[NA].[USA]', C, 2);
  const model = buildPivot({ ...s, options: { ...s.options, grandTotalRows: true, grandTotalCols: true } }, { columns: [[cars, amount]], rows: [[FRANCE], [usa]], cells: [[[1, '1']], [[2, '2']]] }, depthOf);
  const at = (kind: string, n: number, c = 0) => cellMembers(model, model.rows.map((r, i) => ({ r, i })).filter((x) => x.r.kind === kind)[n].i, c).map((x) => x.u);
  expect(at('data', 0)).toEqual([FRANCE.u, cars.u]);
  expect(at('subtotal', 0)).toEqual([EMEA.u, cars.u]);
  expect(at('subtotal', 1)).toEqual(['[Markets].[NA]', cars.u]);
  expect(at('total', 0)).toEqual([cars.u]);
  expect(at('data', 1, 1)).toEqual([usa.u]); // the total column
});

it('says which total a cell shows: the cube’s, or one worked out from the rows on screen (CWBA-501)', () => {
  const s = spec([], { rows: [{ ...level(T, 'Territory'), showSubtotals: true }, level(C, 'Country')], columns: [level(L, 'Line')] });
  const cars = m('[Product].[Cars]', L, 1);
  const amount: OlapMember = { u: AMOUNT, c: 'Amount', l: '[Measures].[MeasuresLevel]', h: '[Measures]', d: 0 };
  const cs: CellSetJson = { columns: [[cars, amount]], rows: [[FRANCE]], cells: [[[1, '1']]] };
  const build = (totals: ('AGG' | 'SUM' | 'AVG')[]) =>
    buildPivot({ ...s, measures: [{ id: 'a', kind: 'base', base: AMOUNT, caption: 'Amount', totals }], options: { ...s.options, grandTotalRows: true, grandTotalCols: true } }, cs, depthOf);
  const kinds = (model: ReturnType<typeof build>) => model.rows.map((r, i) => [r.kind, cellTotal(model, i, 0)?.type ?? null, cellTotal(model, i, 1)?.type ?? null]);
  // the cube's totals
  expect(kinds(build(['AGG']))).toEqual([['data', null, 'AGG'], ['subtotal', 'AGG', 'AGG'], ['total', 'AGG', 'AGG']]);
  // a sum and an average of the rows on screen: subtotals show the first one, grand totals one row each
  const shown = build(['SUM', 'AVG']);
  expect(kinds(shown)).toEqual([['data', null, 'SUM'], ['subtotal', 'SUM', 'SUM'], ['total', 'SUM', 'SUM'], ['total', 'AVG', 'AVG']]);
  expect(cellTotal(shown, 3, 1)?.name).toBe('average of the rows shown');
  expect(cellTotal(build(['AGG']), 2, 1)?.name).toBe('total');
});

it('compares numbers give or take rounding', () => {
  expect(sameNumber(0.1 + 0.2, 0.3)).toBe(true);
  expect(sameNumber(700, 740)).toBe(false);
  expect(sameNumber(null, undefined)).toBe(true);
  expect(sameNumber(null, 0)).toBe(false);
});
