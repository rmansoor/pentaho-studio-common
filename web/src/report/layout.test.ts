/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportSpec } from '../lib/types';
import { displaySpec, layoutReport, paginate, queryBody } from './reportModel';
import { repeatedCells } from './ReportView';

const base = {
  domain: 'd', model: 'm',
  groups: [
    { id: 't', column: 'T', category: 'c', caption: 'Territory', dataType: 'STRING', sort: 'ASC', showSummary: true },
    { id: 'c', column: 'C', category: 'c', caption: 'Country', dataType: 'STRING', sort: 'ASC', showSummary: true },
  ],
  columns: [
    { id: 'p', column: 'P', category: 'c', caption: 'Line', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' },
    { id: 's', column: 'S', category: 'c', caption: 'Sales', dataType: 'NUMERIC', aggregation: 'NONE', summary: 'SUM' },
  ],
  filters: [],
  options: { distinct: false, rowLimit: 100, pageSize: 0, showGrandTotal: false },
} as unknown as ReportSpec;
const res = {
  columns: [], truncated: false,
  rows: [['APAC', 'Australia', 'Cars', 1], ['APAC', 'Australia', 'Cars', 2], ['APAC', 'Japan', 'Cars', 3], ['EMEA', 'France', 'Ships', 4]],
};
const withGroups = (patch: object[]) => ({ ...base, groups: base.groups.map((g, i) => ({ ...g, ...patch[i] })) }) as ReportSpec;

describe('group layout (CWBA-97)', () => {
  it('footer label with {value}', () => {
    const s = withGroups([{}, { footerLabel: 'Subtotal for {value}' }]);
    const feet = layoutReport(s, res).filter((l) => l.kind === 'group-foot').map((l) => l.label);
    expect(feet).toContain('Subtotal for Australia');
    expect(feet).toContain('APAC total');
  });
  it('page break before each group', () => {
    const s = withGroups([{ pageBreakBefore: true }, {}]);
    const pages = paginate(layoutReport(s, res), 0, s.groups);
    expect(pages).toHaveLength(2);
    expect(pages[1][0].label).toBe('Territory: EMEA');
  });
  it('group as a column: leads the columns, no header row, value once', () => {
    const s = withGroups([{ layout: 'column' }, {}]);
    const view = displaySpec(s);
    expect(view.columns.map((c) => c.caption)).toEqual(['Territory', 'Line', 'Sales']);
    expect(queryBody(s).columns.map((c) => c.column)).toEqual(['T', 'C', 'P', 'S']);
    const lines = layoutReport(view, res);
    expect(lines.filter((l) => l.kind === 'group-head' && !l.hidden).map((l) => l.label)).toEqual(['Country: Australia', 'Country: Japan', 'Country: France']);
    const data = lines.map((l, i) => [l, i] as const).filter(([l]) => l.kind === 'data');
    expect(data.map(([l]) => l.values)).toEqual([['APAC', 'Cars', 1], ['APAC', 'Cars', 2], ['APAC', 'Cars', 3], ['EMEA', 'Ships', 4]]);
    const blank = repeatedCells(view, lines);
    // territory: shown on APAC's first row and EMEA's; not again at the Japan group
    expect(data.filter(([, i]) => !blank.has(`${i}:0`)).map(([l]) => l.values[0])).toEqual(['APAC', 'EMEA']);
  });
  it('hide repeated values in a detail column shows again at each group', () => {
    const s = { ...base, columns: base.columns.map((c, i) => (i === 0 ? { ...c, hideRepeated: true } : c)) } as ReportSpec;
    const lines = layoutReport(s, res);
    const blank = repeatedCells(s, lines);
    const shown = lines.map((l, i) => [l, i] as const).filter(([l, i]) => l.kind === 'data' && !blank.has(`${i}:0`));
    expect(shown.map(([l]) => l.values[1])).toEqual([1, 3, 4]); // Cars once per country
  });
});

describe('sparkline columns (CWBA-99)', () => {
  it('a sparkline column alone gives total rows', () => {
    const s = { ...base, columns: [base.columns[0], { ...base.columns[1], summary: 'NONE', sparkline: { type: 'bar' } }] } as ReportSpec;
    const lines = layoutReport(s, res);
    expect(lines.filter((l) => l.kind === 'group-foot').map((l) => l.label)).toEqual(['Australia total', 'Japan total', 'APAC total', 'France total', 'EMEA total']);
  });
});

import { sparkPoints } from './ReportView';
describe('sparkline points', () => {
  const rows = [['2005-01', 5], ['2005-01', 5], ['2005-02', 7], ['2005-03', 1], ['2005-03', 2]].map((v) => ({ kind: 'data' as const, depth: 1, values: v }));
  it('one per row, or per bucket', () => {
    expect(sparkPoints(rows, 1)).toEqual([5, 5, 7, 1, 2]);
    expect(sparkPoints(rows, 1, 0)).toEqual([10, 7, 3]);
  });
});
