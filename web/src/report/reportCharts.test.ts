/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportChart, ReportSpec } from '../lib/types';
import { chartData, chartOption, groupSpans } from './reportCharts';
import { layoutReport } from './reportModel';

const spec = {
  groups: [{ id: 'g', column: 'T', category: 'c', caption: 'Region', dataType: 'STRING', sort: 'ASC', showSummary: true }],
  columns: [
    { id: 'c', column: 'C', category: 'c', caption: 'Country', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' },
    { id: 's', column: 'S', category: 'c', caption: 'Sales', dataType: 'NUMERIC', aggregation: 'NONE', summary: 'SUM' },
  ],
  filters: [],
  options: { showGrandTotal: true, template: 'clean' },
} as unknown as ReportSpec;
const res = { columns: [], truncated: false, rows: [['APAC', 'Australia', 500], ['APAC', 'Australia', 250], ['APAC', 'Japan', 300], ['EMEA', 'France', 900]] };
const bar: ReportChart = { id: 'c1', type: 'bar', group: 0, band: 'header', category: 'C', measures: ['S'], title: 'Sales by country' };

describe('report charts (CWBA-98)', () => {
  const lines = layoutReport(spec, res);
  it('spans each group with its total row', () => {
    const sp = groupSpans(lines);
    expect(sp.map((s) => [lines[s.start].label, lines[s.end].label])).toEqual([['Region: APAC', 'APAC total'], ['Region: EMEA', 'EMEA total']]);
  });
  it('sums a group’s rows per category', () => {
    const sp = groupSpans(lines)[0];
    const d = chartData(bar, spec, lines.slice(sp.start, sp.end + 1));
    expect(d.cats).toEqual(['Australia', 'Japan']);
    expect([...d.series.get('Sales')!.entries()]).toEqual([['Australia', 750], ['Japan', 300]]);
  });
  it('a report-level chart can use a group field as category', () => {
    const d = chartData({ ...bar, group: -1, category: 'T' }, spec, lines);
    expect([...d.series.get('Sales')!.entries()]).toEqual([['APAC', 1050], ['EMEA', 900]]);
  });
  it('builds an echarts option per type', () => {
    expect((chartOption({ ...bar, type: 'pie' }, spec, lines).series as { type: string }[])[0].type).toBe('pie');
    const st = chartOption({ ...bar, type: 'stackedBar', series: 'C', category: 'T', group: -1 }, spec, lines).series as { stack?: string }[];
    expect(st.every((x) => x.stack === 'all')).toBe(true);
  });
});
