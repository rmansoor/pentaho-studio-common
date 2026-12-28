/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { MetaColumn, ReportSpec, SummaryType } from '../lib/types';
import { defaultSummary, layoutReport, summaryAllowed, totalsQueries, type ReportTotals } from './reportModel';

/** CWBA-511: health score (average) by segment, as on the SaaS sample data: 63.2, 57.6 and 48.6, overall 53.4. */
const spec = (aggregation: string, summary: SummaryType) =>
  ({
    domain: 'd', model: 'm',
    groups: [{ id: 'r', column: 'REGION', category: 'c', caption: 'Region', dataType: 'STRING', sort: 'ASC', showSummary: true }],
    columns: [
      { id: 's', column: 'SEGMENT', category: 'c', caption: 'Segment', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' },
      { id: 'h', column: 'HEALTH', category: 'c', caption: 'Health', dataType: 'NUMERIC', aggregation, summary },
    ],
    filters: [],
    options: { distinct: false, rowLimit: 100, pageSize: 0, showGrandTotal: true },
  }) as unknown as ReportSpec;
const res = { columns: [], truncated: false, rows: [['East', 'Enterprise', 63.2], ['East', 'Mid-market', 57.6], ['West', 'SMB', 48.6]] };
const totals = (aggregation: string, summary: SummaryType) =>
  layoutReport(spec(aggregation, summary), res).filter((l) => l.kind !== 'data' && l.kind !== 'group-head').map((l) => l.values[1]);
const meta = (defaultAggregation: string, dataType = 'NUMERIC') => ({ id: 'x', name: 'x', category: 'c', dataType, defaultAggregation }) as unknown as MetaColumn;

describe('totals of aggregated values (CWBA-511)', () => {
  it('a new column gets a total only where one is right', () => {
    expect(['SUM', 'COUNT', 'MINIMUM', 'MAXIMUM', 'AVERAGE', 'COUNT_DISTINCT', 'NONE'].map((a) => defaultSummary(meta(a))))
      .toEqual(['SUM', 'SUM', 'MINIMUM', 'MAXIMUM', 'AVERAGE', 'COUNT_DISTINCT', 'NONE']);
    expect(defaultSummary(meta('SUM', 'STRING'))).toBe('NONE');
  });

  it('averages are neither added up nor averaged, also in reports saved before', () => {
    expect(totals('AVERAGE', 'SUM')).toEqual([]); // no total row at all: 169.4 was shown
    expect(totals('AVERAGE', 'AVERAGE')).toEqual([null, null, null]); // 56.5 isn't 53.4 either: the database's, below
    expect(totals('COUNT_DISTINCT', 'SUM')).toEqual([]);
    expect(totals('MINIMUM', 'SUM')).toEqual([]);
    expect(totals('MAXIMUM', 'AVERAGE')).toEqual([]);
  });

  it('the least and the most of averages stay true, in subtotals and the grand total', () => {
    expect(totals('AVERAGE', 'MINIMUM')).toEqual([57.6, 48.6, 48.6]);
    expect(totals('AVERAGE', 'MAXIMUM')).toEqual([63.2, 48.6, 63.2]);
    expect(totals('MINIMUM', 'MINIMUM')).toEqual([57.6, 48.6, 48.6]);
  });

  it('sums, counts and detail values add up as before', () => {
    expect(totals('SUM', 'SUM').map((v) => Math.round((v as number) * 10) / 10)).toEqual([120.8, 48.6, 169.4]);
    expect(totals('NONE', 'AVERAGE').map((v) => Math.round((v as number) * 10) / 10)).toEqual([60.4, 48.6, 56.5]);
    expect(totals('COUNT', 'SUM').length).toBe(3);
  });

  it('a distinct count may still be counted or compared', () => {
    expect(summaryAllowed('COUNT_DISTINCT', 'MAXIMUM')).toBe(true);
    expect(summaryAllowed('AVERAGE', 'COUNT')).toBe(true);
    expect(summaryAllowed('AVERAGE', 'SUM')).toBe(false);
  });

  describe('the database works out averages and distinct counts (CWBA-522)', () => {
    const avg = spec('AVERAGE', 'AVERAGE');
    const from = (rows: (string | number | null)[][]) => ({ columns: [], truncated: false, rows });
    // what the database says over all the rows each group covers, not over the report's rows
    const db: ReportTotals[] = [
      { depth: 0, result: from([['East', 61.9], ['West', 48.6]]) },
      { depth: -1, result: from([[53.4]]) },
    ];
    const exact = (t: ReportTotals[] | null, s = avg, r = res) =>
      layoutReport(s, r, null, t).filter((l) => l.kind === 'group-foot' || l.kind === 'grand').map((l) => l.values[1]);

    it('one query per footer level and one for the grand total, on the same rows', () => {
      const withFilter = { ...avg, filters: [{ id: 'f', column: 'SEGMENT', category: 'c', caption: 'Segment', dataType: 'STRING', op: 'IN', values: ['SMB'] }] } as unknown as ReportSpec;
      const qs = totalsQueries(withFilter, { f: ['Enterprise'] });
      expect(qs.map((q) => q.depth)).toEqual([0, -1]);
      expect(qs[0].body.columns).toEqual([{ column: 'REGION', aggregation: 'NONE' }, { column: 'HEALTH', aggregation: 'AVERAGE' }]);
      expect(qs[1].body.columns).toEqual([{ column: 'HEALTH', aggregation: 'AVERAGE' }]);
      expect(qs[1].body.filters).toEqual([{ column: 'SEGMENT', op: 'IN', values: ['Enterprise'], combine: 'AND' }]);
      expect(qs[0].body.sorts).toEqual([]);
    });

    it('shows the database figure in subtotals and the grand total', () => {
      expect(exact(db)).toEqual([61.9, 48.6, 53.4]);
      expect(exact(null)).toEqual([null, null, null]); // while they load: empty, never a wrong figure
    });

    it('distinct counts too; sums beside them still add up the rows', () => {
      const both = spec('COUNT_DISTINCT', 'COUNT_DISTINCT');
      expect(totalsQueries(both)[0].body.columns[1]).toEqual({ column: 'HEALTH', aggregation: 'COUNT_DISTINCT' });
      expect(exact([{ depth: 0, result: from([['East', 7], ['West', 3]]) }, { depth: -1, result: from([[9]]) }], both)).toEqual([7, 3, 9]);
      expect(totalsQueries(spec('SUM', 'SUM'))).toEqual([]);
    });

    it('no exact totals where they would be over other rows', () => {
      expect(exact(db, avg, { ...res, truncated: true })).toEqual([null, null, null]);
      expect(exact([{ depth: -1, result: { ...from([[53.4]]), truncated: true } }])).toEqual([null, null, null]);
      const having = { ...avg, filters: [{ id: 'f', column: 'HEALTH', category: 'c', caption: 'Health', dataType: 'NUMERIC', op: 'GT', values: ['50'], aggregation: 'AVERAGE' }] } as unknown as ReportSpec;
      expect(totalsQueries(having)).toEqual([]);
      expect(totalsQueries({ ...avg, source: { type: 'sql', name: 'DB', query: 'x', columns: [], params: [] } } as unknown as ReportSpec)).toEqual([]);
    });

    it('a summary that is the column\'s own aggregation is offered for averages and distinct counts', () => {
      expect(summaryAllowed('AVERAGE', 'AVERAGE')).toBe(true);
      expect(summaryAllowed('COUNT_DISTINCT', 'COUNT_DISTINCT')).toBe(true);
      expect(summaryAllowed('COUNT_DISTINCT', 'AVERAGE')).toBe(false);
    });
  });
});
