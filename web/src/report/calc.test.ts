/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportSpec } from '../lib/types';
import { layoutReport, queryBody } from './reportModel';

const spec = {
  domain: 'd', model: 'm',
  groups: [{ id: 'g', column: 'T', category: 'c', caption: 'Territory', dataType: 'STRING', sort: 'ASC', showSummary: false }],
  columns: [
    { id: 'a', column: 'P', category: 'c', caption: 'Line', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' },
    { id: 'm', column: 'calc_m', category: '', caption: 'Margin', dataType: 'NUMERIC', aggregation: 'NONE', summary: 'NONE', calc: { kind: 'formula', formula: '([S]-[K])/[S]', refs: [{ column: 'K', aggregation: 'SUM' }] } },
    { id: 's', column: 'S', category: 'c', caption: 'Sales', dataType: 'NUMERIC', aggregation: 'SUM', summary: 'SUM', sort: 'ASC' },
    { id: 'r', column: 'calc_r', category: '', caption: 'Rank', dataType: 'NUMERIC', aggregation: 'NONE', summary: 'NONE', calc: { kind: 'rank', source: 'S', dir: 'desc' } },
  ],
  filters: [],
  options: { distinct: true, rowLimit: 100, showGrandTotal: false },
} as unknown as ReportSpec;

describe('calculated columns', () => {
  it('are not queried; their hidden fields are; rank sorts within groups', () => {
    const b = queryBody(spec);
    expect(b.columns.map((c) => c.column)).toEqual(['T', 'P', 'S', 'K']);
    expect(b.sorts).toEqual([
      { column: 'T', aggregation: 'NONE', dir: 'ASC' },
      { column: 'S', aggregation: 'SUM', dir: 'DESC' },
    ]);
  });
  it('lay out with server values in place', () => {
    const res = { columns: [], rows: [['APAC', 'Cars', 900, 600], ['APAC', 'Ships', 300, 240]], truncated: false };
    const calc = { columns: ['calc_m', 'calc_r'], values: [[1 / 3, 1], [0.2, 2]], errors: {} };
    const data = layoutReport(spec, res, calc).filter((l) => l.kind === 'data');
    expect(data.map((l) => l.values)).toEqual([['Cars', 1 / 3, 900, 1], ['Ships', 0.2, 300, 2]]);
    // before the values arrive the calculated cells are empty
    expect(layoutReport(spec, res).filter((l) => l.kind === 'data')[0].values).toEqual(['Cars', null, 900, null]);
  });
});
