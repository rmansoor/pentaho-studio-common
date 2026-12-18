import { describe, expect, it } from 'vitest';
import type { MetaColumn, ReportSpec, SummaryType } from '../lib/types';
import { defaultSummary, layoutReport, summaryAllowed } from './reportModel';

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
      .toEqual(['SUM', 'SUM', 'MINIMUM', 'MAXIMUM', 'NONE', 'NONE', 'NONE']);
    expect(defaultSummary(meta('SUM', 'STRING'))).toBe('NONE');
  });

  it('averages are neither added up nor averaged, also in reports saved before', () => {
    expect(totals('AVERAGE', 'SUM')).toEqual([]); // no total row at all: 169.4 was shown
    expect(totals('AVERAGE', 'AVERAGE')).toEqual([]); // 56.5 isn't 53.4 either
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
});
