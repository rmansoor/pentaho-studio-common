/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { formatNumber, maskFormat, modelFormat, withModelFormats } from './format';
import type { MetaModel, ReportSpec } from './types';

/* CWBA-1040: a dataset's numbers read the same in every tool: a column without its own format takes its model field's mask. */
describe('the model mask as the default number format', () => {
  it('reads number, currency and percent masks, with fixed and optional decimals', () => {
    expect(maskFormat('#,##0')).toEqual({ category: 'number', decimals: 0 });
    expect(maskFormat('#,##0.00')).toEqual({ category: 'number', decimals: 2 });
    expect(maskFormat('#,###.##')).toEqual({ category: 'number', decimals: 0, maxDecimals: 2 });
    expect(maskFormat('#,##0.0#')).toEqual({ category: 'number', decimals: 1, maxDecimals: 2 });
    expect(maskFormat('$#,##0.00;($#,##0.00)')).toEqual({ category: 'currency', decimals: 2, currencySymbol: '$' });
    expect(maskFormat('0.0%')).toEqual({ category: 'percent', decimals: 1 });
  });

  it('has no format without a mask, or for a date mask', () => {
    expect(maskFormat(undefined)).toBeUndefined();
    expect(maskFormat('')).toBeUndefined();
    expect(maskFormat('yyyy-MM-dd')).toBeUndefined();
    expect(modelFormat({ dataType: 'STRING', mask: '#,##0' })).toBeUndefined();
    expect(modelFormat({ dataType: 'NUMERIC', mask: '#,##0' })).toEqual({ category: 'number', decimals: 0 });
  });

  it('shows optional decimals only when the value has them', () => {
    const f = maskFormat('#,###.##')!;
    expect(formatNumber(100.5, f)).toBe((100.5).toLocaleString(undefined, { maximumFractionDigits: 2 }));
    expect(formatNumber(70, f)).toBe((70).toLocaleString());
    expect(formatNumber(70.351, f)).toBe((70.35).toLocaleString(undefined, { maximumFractionDigits: 2 }));
  });

  const model = {
    domain: 'review.xmi', model: 'SALES', name: 'Sales', description: '',
    categories: [{ id: 'c', name: 'Sales', columns: [
      { id: 'AMOUNT', name: 'Amount', category: 'c', dataType: 'NUMERIC', mask: '#,##0.00', aggregations: ['SUM'], defaultAggregation: 'SUM' },
      { id: 'UNITS', name: 'Units', category: 'c', dataType: 'NUMERIC', aggregations: ['SUM'], defaultAggregation: 'SUM' },
      { id: 'REGION', name: 'Region', category: 'c', dataType: 'STRING', mask: '#', aggregations: [], defaultAggregation: 'NONE' },
    ] }],
  } as unknown as MetaModel;
  const col = (id: string, column: string, dataType: string, more: object = {}) =>
    ({ id, column, category: 'c', caption: column, dataType, aggregation: 'NONE', summary: 'NONE', ...more });
  const spec = (columns: object[]) => ({ domain: 'review.xmi', model: 'SALES', columns, groups: [] }) as unknown as ReportSpec;

  it('gives a column without a format its model mask, and keeps an author’s own format', () => {
    const own = { category: 'number', decimals: 0 } as const;
    const shown = withModelFormats(spec([col('a', 'AMOUNT', 'NUMERIC'), col('b', 'AMOUNT', 'NUMERIC', { format: own }), col('u', 'UNITS', 'NUMERIC'), col('r', 'REGION', 'STRING')]), model);
    expect(shown.columns.map((c) => c.format)).toEqual([{ category: 'number', decimals: 2 }, own, undefined, undefined]);
  });

  it('changes nothing without a model, or when no column needs it', () => {
    const s = spec([col('u', 'UNITS', 'NUMERIC')]);
    expect(withModelFormats(s, undefined)).toBe(s);
    expect(withModelFormats(s, model)).toBe(s);
  });

  it('leaves calculated columns to their own default', () => {
    const s = spec([col('k', 'AMOUNT', 'NUMERIC', { calc: { kind: 'formula', formula: '[AMOUNT]*2' } })]);
    expect(withModelFormats(s, model).columns[0]!.format).toBeUndefined();
  });
});

describe('CWBA-1051: whole-number masks without a separator', () => {
  it('reads "0", "#" and "#0" as numbers shown without thousands separators', () => {
    for (const m of ['0', '#', '#0', '##0']) expect(maskFormat(m)).toEqual({ category: 'number', decimals: 0, grouping: false });
    expect(formatNumber(25722, maskFormat('0'))).toBe('25722');
    expect(formatNumber(2024, maskFormat('#'))).toBe('2024');
  });

  it('keeps grouping for decimal masks without a separator, and for masks with one', () => {
    expect(maskFormat('0.00')).toEqual({ category: 'number', decimals: 2 });
    expect(maskFormat('#.#')).toEqual({ category: 'number', decimals: 0, maxDecimals: 1 });
    expect(formatNumber(1234.5, maskFormat('0.00'))).toBe((1234.5).toLocaleString(undefined, { minimumFractionDigits: 2 }));
    expect(formatNumber(25722, maskFormat('#,##0'))).toBe((25722).toLocaleString());
  });

  it('leaves percent and currency masks as they were', () => {
    expect(maskFormat('0%')).toEqual({ category: 'percent', decimals: 0 });
    expect(maskFormat('$0')).toEqual({ category: 'currency', decimals: 0, currencySymbol: '$' });
  });
});

