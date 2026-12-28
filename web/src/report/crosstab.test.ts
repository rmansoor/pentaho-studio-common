/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportSpec } from '../lib/types';
import { pivot } from './crosstab';
import { queryBody } from './reportModel';

const spec = {
  domain: 'd', model: 'm', groups: [], filters: [],
  columns: [
    { id: 'l', column: 'L', caption: 'Line', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' },
    { id: 'y', column: 'Y', caption: 'Year', dataType: 'NUMERIC', aggregation: 'NONE', summary: 'NONE' },
    { id: 'c', column: 'C', caption: 'Customer', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' },
    { id: 's', column: 'S', caption: 'Sales', dataType: 'NUMERIC', aggregation: 'SUM', summary: 'SUM' },
  ],
  crosstab: { rows: ['L'], columns: ['Y'], measures: ['S'], totals: true },
  options: { layout: 'crosstab', distinct: true, rowLimit: 100 },
} as unknown as ReportSpec;

describe('crosstab (CWBA-100)', () => {
  it('queries only its fields, sorted rows then columns', () => {
    const b = queryBody(spec);
    expect(b.columns).toEqual([{ column: 'L', aggregation: 'NONE' }, { column: 'Y', aggregation: 'NONE' }, { column: 'S', aggregation: 'SUM' }]);
    expect(b.sorts.map((s) => s.column)).toEqual(['L', 'Y']);
  });
  it('sums cells and totals rows like the engine', () => {
    const p = pivot(spec, { columns: [], truncated: false, rows: [['Cars', 2003, 10], ['Cars', 2003, 5], ['Cars', 2004, 20], ['Cars', 2005, 1], ['Ships', 2003, 7], ['Ships', 2005, 3], ['Ships', 2005, 4]] });
    expect(p.colKeys).toEqual([[2003], [2004], [2005]]);
    expect([0, 1, 2].map((c) => p.cell(0, c, 0))).toEqual([15, 20, 1]);
    expect(p.cell(1, 1, 0)).toBeNull();
    expect([p.total(0, 0), p.total(1, 0)]).toEqual([36, 14]);
  });
});
