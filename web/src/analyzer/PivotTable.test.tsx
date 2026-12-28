/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { buildPivot } from '../lib/pivot';
import type { AnalysisSpec, CellSetJson, OlapMember } from '../lib/types';
import { newSpec } from './fields';
import { PivotTable, trendColumns } from './PivotTable';

/* CWBA-501: Show details opens on every number, totals too; a total without a value has no menu. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const T = '[Markets].[Territory]';
const C = '[Markets].[Country]';
const L = '[Product].[Line]';
const AMOUNT = '[Measures].[Amount]';
const depthOf = (l: string) => ({ [T]: 1, [C]: 2, [L]: 1 })[l] ?? 0;
const m = (u: string, l: string, d: number): OlapMember => ({ u, c: u, l, h: l.slice(0, l.indexOf('.')), d });
const level = (l: string, caption: string) => ({ level: l, hierarchy: l.slice(0, l.indexOf('.')), caption });
const amount: OlapMember = { u: AMOUNT, c: 'Amount', l: '[Measures].[MeasuresLevel]', h: '[Measures]', d: 0 };
const cars = m('[Product].[Cars]', L, 1);
const spec = (o: Partial<AnalysisSpec['options']> = {}): AnalysisSpec => {
  const s = newSpec('c', 'Sales');
  return {
    ...s,
    rows: [{ ...level(T, 'Territory'), showSubtotals: true }, level(C, 'Country')],
    columns: [level(L, 'Line')],
    measures: [{ id: 'a', kind: 'base', base: AMOUNT, caption: 'Amount', totals: ['SUM'] }],
    options: { ...s.options, grandTotalRows: true, grandTotalCols: true, ...o },
  };
};
const cs = (values: (number | null)[]): CellSetJson => ({
  columns: [[cars, amount]],
  rows: [[m('[Markets].[EMEA].[France]', C, 2)], [m('[Markets].[EMEA].[Spain]', C, 2)]],
  cells: values.map((v) => [[v, v === null ? '' : String(v)]]),
});

let unmount = () => {};
afterEach(() => act(() => unmount()));

/** Right-clicks every number of the table and lists the ones that asked for a menu, as [row kind, column]. */
function menus(values: (number | null)[]) {
  const model = buildPivot(spec(), cs(values), depthOf);
  const opened = vi.fn();
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  unmount = () => root.unmount();
  act(() => root.render(<PivotTable model={model} onCellMenu={(r, c) => opened(model.rows[r].kind, c)} />));
  const rows = [...document.querySelectorAll('tbody tr')];
  rows.forEach((tr) => tr.querySelectorAll('td.num').forEach((td) => td.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))));
  return opened.mock.calls;
}

it('opens on subtotals, grand totals, the total column and the corner where they meet', () => {
  expect(menus([100, 80])).toEqual([
    ['data', 0], ['data', 1],
    ['data', 0], ['data', 1],
    ['subtotal', 0], ['subtotal', 1],
    ['total', 0], ['total', 1],
  ]);
});

it('opens on an empty ordinary cell, as before, but not on a total without a value', () => {
  // with no value in the column there is nothing to add up, so its subtotal and grand total are empty
  expect(menus([null, null])).toEqual([['data', 0], ['data', 0]]);
});

/* CWBA-793: a trend sparkline per row, across the column members of the first measure. */
it('draws a trend column across the columns, leaving out column totals', () => {
  const ships = m('[Product].[Ships]', L, 1);
  const twoCols: CellSetJson = {
    columns: [[cars, amount], [ships, amount]],
    rows: [[m('[Markets].[EMEA].[France]', C, 2)], [m('[Markets].[EMEA].[Spain]', C, 2)]],
    cells: [[[1, '1'], [3, '3']], [[4, '4'], [2, '2']]],
  };
  const model = buildPivot(spec(), twoCols, depthOf);
  expect(trendColumns(model).map((i) => model.columns[i].path.map((p) => p.caption).join())).toEqual(['[Product].[Cars]', '[Product].[Ships]']);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  unmount = () => root.unmount();
  act(() => root.render(<PivotTable model={model} trend="line" />));
  expect(host.querySelector('[data-trend-head]')?.textContent).toBe('Trend');
  // every row has one, data and totals
  expect(host.querySelectorAll('td[data-trend] svg').length).toBe(model.rows.length);
  // none asked for, or only one column: no trend
  act(() => root.render(<PivotTable model={buildPivot(spec(), cs([1, 2]), depthOf)} trend="line" />));
  expect(host.querySelector('[data-trend-head]')).toBeNull();
});
