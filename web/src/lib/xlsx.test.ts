/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { PivotModel, PivotRow } from './pivot';
import type { CondFormat, LevelField, MeasureField, NumberFormat } from './types';
import { excelFormat, hexColor, pivotCells } from './xlsx';

const level: LevelField = { level: '[Region].[Region]', hierarchy: '[Region]', caption: 'Region' };

function model(format: NumberFormat, conditional: CondFormat, values: number[], styles?: (string | null)[]): PivotModel {
  const measure: MeasureField = { id: 'm', kind: 'base', base: '[Measures].[Sales]', caption: 'Sales', format, conditional };
  const rows: PivotRow[] = values.map((v, i) => ({
    key: `r${i}`,
    kind: 'data',
    headers: [{ caption: `R${i}`, level }],
    values: [v],
    formatted: [null],
    ...(styles ? { styles: [styles[i]] } : {}),
  }));
  rows.push({ key: 'total', kind: 'total', headers: [{ caption: 'Total', level }], values: [values.reduce((a, b) => a + b, 0)], formatted: [null] });
  return {
    rowLevels: [level],
    columnLevels: [],
    columns: [{ key: 'm', path: [], measure, measureIndex: 0, format }],
    rows,
    stats: [{ min: Math.min(...values), max: Math.max(...values) }],
    rowCount: rows.length,
    colCount: 1,
  };
}

describe('excelFormat (CWBA-862)', () => {
  it('divides by the scale with trailing commas, so the cell keeps the real number', () => {
    expect(excelFormat({ category: 'number', decimals: 1, scale: 'K' })).toBe('#,##0.0,"K"');
    expect(excelFormat({ category: 'number', decimals: 0, grouping: false })).toBe('0'); // CWBA-1051
    expect(excelFormat({ category: 'number', decimals: 2, scale: 'M' })).toBe('#,##0.00,,"M"');
    expect(excelFormat({ category: 'currency', decimals: 1, currencySymbol: '€', scale: 'B' })).toBe('"€"#,##0.0,,,"B"');
    expect(excelFormat({ category: 'number', decimals: 0, scale: 'none' })).toBe('#,##0');
  });

  it('leaves percentages and the default format unscaled, as on screen', () => {
    expect(excelFormat({ category: 'percent', decimals: 1, scale: 'K' })).toBe('0.0%');
    expect(excelFormat({ category: 'default', decimals: 0, scale: 'M' })).toBe('#,##0.##');
  });
});

describe('hexColor', () => {
  it('turns the screen colours into the form Excel takes', () => {
    expect(hexColor('rgb(99, 190, 123)')).toBe('#63BE7B');
    expect(hexColor('#abc')).toBe('#AABBCC');
    expect(hexColor('#2e9d57')).toBe('#2E9D57');
    expect(hexColor('red')).toBe('#C62828');
    expect(hexColor('var(--x)')).toBeUndefined();
    expect(hexColor(undefined)).toBeUndefined();
  });
});

describe('pivotCells (CWBA-862)', () => {
  it('writes the scaled format on every number', () => {
    const rows = pivotCells(model({ category: 'number', decimals: 1, scale: 'M' }, 'none', [1_500_000, 2_000_000]));
    expect(rows[1][1]).toMatchObject({ value: 1_500_000, format: '#,##0.0,,"M"' });
    expect(rows[3][1]).toMatchObject({ value: 3_500_000, format: '#,##0.0,,"M"', fontWeight: 'bold' });
  });

  it('gives colour-scale cells the colour they have on screen, low to high', () => {
    const rows = pivotCells(model({ category: 'number', decimals: 0 }, 'scale-gyr', [10, 20, 30]));
    expect(rows[1][1]?.backgroundColor).toBe('#63BE7B'); // lowest: green
    expect(rows[3][1]?.backgroundColor).toBe('#F8696B'); // highest: red
    expect(rows[4][1]?.backgroundColor).toBeUndefined(); // the total isn't coloured, as on screen
  });

  it('colours the number by its arrow, and leaves a flat value alone', () => {
    const rows = pivotCells(model({ category: 'number', decimals: 0 }, 'arrow-gr', [5, -3, 0]));
    expect(rows[1][1]?.textColor).toBe('#2E9D57');
    expect(rows[2][1]?.textColor).toBe('#D14343');
    expect(rows[3][1]?.textColor).toBeUndefined();
  });

  it("leaves data bars out (a plain cell can't show one)", () => {
    const rows = pivotCells(model({ category: 'number', decimals: 0 }, 'bar-green', [1, 2]));
    expect(rows[1][1]).not.toHaveProperty('backgroundColor');
    expect(rows[1][1]).not.toHaveProperty('textColor');
  });

  it("keeps Mondrian's style colour on the number", () => {
    const rows = pivotCells(model({ category: 'number', decimals: 0 }, 'none', [1, 2], ['red', null]));
    expect(rows[1][1]?.textColor).toBe('#C62828');
    expect(rows[2][1]?.textColor).toBeUndefined();
  });
});
