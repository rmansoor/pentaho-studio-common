/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, describe, expect, it } from 'vitest';
import { resetLanguage } from '../lib/i18n';
import { describeChart } from './describe';

/* CWBA-167: what a screen reader is told about a chart. */

const sales = { name: 'Sales', values: [4.2e6, 0.5e6, null, 1.1e6], formatted: ['4,200,000', '500,000', null, '1,100,000'] };

describe('describeChart (CWBA-167)', () => {
  afterEach(() => resetLanguage('en'));

  it('tells the type, the count, the highest and the lowest', () => {
    expect(describeChart({ type: 'Column chart', title: 'Sales by territory', labels: ['EMEA', 'Japan', 'APAC', 'NA'], series: [sales] })).toBe(
      'Column chart: Sales by territory. 3 values of Sales. Highest: EMEA, 4,200,000. Lowest: Japan, 500,000.',
    );
  });

  it('tells a trend from first to last, other series, one value and no data', () => {
    const quantity = { name: 'Quantity', values: [1, 2, 3, 4], formatted: ['1', '2', '3', '4'] };
    expect(describeChart({ type: 'Line chart', title: 'By month', labels: ['Jan', 'Feb', 'Mar', 'Apr'], series: [quantity, sales], trend: true })).toBe(
      'Line chart: By month. 4 values of Quantity. Highest: Apr, 4. Lowest: Jan, 1. From Jan, 1, to Apr, 4. 2 series: Quantity, Sales.',
    );
    expect(describeChart({ type: 'Pie chart', title: 'Share', labels: ['All'], series: [{ name: 'Sales', values: [9], formatted: ['9'] }] })).toBe('Pie chart: Share. 1 value of Sales. All: 9.');
    expect(describeChart({ type: 'Bar chart', title: 'Empty', labels: [], series: [] })).toBe('Bar chart: Empty. It has no data.');
  });

  it('speaks the reader’s language', () => {
    resetLanguage('de');
    expect(describeChart({ type: 'Säulendiagramm', title: 'Umsatz', labels: ['A', 'B'], series: [{ name: 'Umsatz', values: [1, 2], formatted: ['1', '2'] }] })).toBe(
      'Säulendiagramm: Umsatz. 2 Werte von Umsatz. Höchster: B, 2. Niedrigster: A, 1.',
    );
  });
});
