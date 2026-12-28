/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportSpec } from '../lib/types';
import { queryBody, reportExec, sourcePrompts } from './reportModel';

const spec = {
  domain: '', model: '', filters: [],
  groups: [{ id: 'g', column: 'TERRITORY', caption: 'Territory', dataType: 'STRING', sort: 'ASC', showSummary: true }],
  columns: [{ id: 'n', column: 'CUSTOMERNAME', caption: 'Customer', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' }],
  source: {
    type: 'sql', name: 'SampleData', query: 'SELECT CUSTOMERNAME, TERRITORY FROM CUSTOMER_W_TER WHERE TERRITORY = ${region}',
    params: [{ name: 'region', label: 'Region', type: 'STRING', default: ['EMEA'] }],
    columns: [{ name: 'CUSTOMERNAME', dataType: 'STRING' }, { name: 'TERRITORY', dataType: 'STRING' }],
  },
  options: { rowLimit: 500 },
} as unknown as ReportSpec;

describe('query data sources (CWBA-104)', () => {
  it('report fields come from the query; exec keeps its SELECT order and parameters', () => {
    expect(queryBody(spec).columns.map((c) => c.column)).toEqual(['TERRITORY', 'CUSTOMERNAME']);
    const ex = reportExec(spec);
    expect(ex.query.columns.map((c) => c.column)).toEqual(['CUSTOMERNAME', 'TERRITORY']);
    expect(ex.params).toEqual([{ name: 'region', label: 'Region', op: 'EQUAL', column: 'region', values: [{ u: 'EMEA', c: 'EMEA' }] }]);
  });
  it('parameters become prompts', () => {
    expect(sourcePrompts(spec)).toEqual([expect.objectContaining({ id: 'region', values: ['EMEA'], prompt: expect.objectContaining({ label: 'Region', control: 'text' }) })]);
  });
});
