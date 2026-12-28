/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportFilter, ReportSpec } from '../lib/types';
import { describeReportFilter, filterAggregations, filterDataType, queryBody, reportExec } from './reportModel';

const spec = (filters: ReportFilter[]) => ({
  version: 1, kind: 'report', title: 't', domain: 'd', model: 'm', modelName: 'M',
  columns: [{ id: 'c1', column: 'CUSTOMER', category: 'C', caption: 'Customer', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' },
    { id: 'c2', column: 'TOTAL', category: 'C', caption: 'Sales', dataType: 'NUMERIC', aggregation: 'SUM', summary: 'SUM' }],
  groups: [], filters, options: { distinct: true, rowLimit: 100, pageSize: 50, template: 'clean', showGrandTotal: false, showRowNumbers: false },
}) as unknown as ReportSpec;

const having: ReportFilter = { id: 'f1', column: 'TOTAL', category: 'C', caption: 'Sales', dataType: 'NUMERIC', op: 'GT', values: ['100000'], aggregation: 'SUM' };
const row: ReportFilter = { id: 'f2', column: 'COUNTRY', category: 'C', caption: 'Country', dataType: 'STRING', op: 'IN', values: ['USA'] };

describe('filters on totals (CWBA-175)', () => {
  it('sends the aggregation with the filter, in the live query and the saved exec snapshot', () => {
    const q = queryBody(spec([having, row]));
    expect(q.filters).toEqual([
      { column: 'TOTAL', op: 'GT', values: ['100000'], combine: 'AND', aggregation: 'SUM' },
      { column: 'COUNTRY', op: 'IN', values: ['USA'], combine: 'AND' },
    ]);
    const x = reportExec(spec([having]));
    expect(x.query.filters[0]).toMatchObject({ aggregation: 'SUM', param: 'f1', op: 'GT' });
  });
  it('offers aggregations by type and compares counts as numbers', () => {
    expect(filterAggregations('STRING', [])).toEqual(['COUNT', 'COUNT_DISTINCT']);
    expect(filterAggregations('NUMERIC', ['SUM'])).toEqual(['SUM', 'COUNT', 'COUNT_DISTINCT']);
    expect(filterAggregations('DATE', [])).toEqual(['COUNT', 'COUNT_DISTINCT', 'MINIMUM', 'MAXIMUM']);
    expect(filterDataType('STRING', 'COUNT_DISTINCT')).toBe('NUMERIC');
    expect(filterDataType('DATE', 'MAXIMUM')).toBe('DATE');
    expect(filterDataType('STRING')).toBe('STRING');
  });
  it('describes the filter by its total', () => {
    expect(describeReportFilter(having).startsWith('Total of Sales ')).toBe(true);
    expect(describeReportFilter(row).startsWith('Country ')).toBe(true);
  });
});
