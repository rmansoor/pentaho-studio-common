import { describe, expect, it } from 'vitest';
import { brushedPoints, brushOption, rangePoints } from '../components/Chart';
import { buildChart, chartChoices, PALETTES, seriesColors, sumsOnly } from './chart';
import type { PivotModel } from './pivot';
import type { AnalysisOptions } from './types';

const member = (u: string, c: string) => ({ caption: c, member: { u, c } });
const model = {
  rowLevels: [{ level: '[Time].[Quarters]', caption: 'Quarter' }],
  columns: [{ key: 'c0', path: [], measure: { caption: 'Sales' }, measureIndex: 0 }, { key: 'c1', path: [], measure: { caption: 'Qty' }, measureIndex: 1 }],
  rows: [
    { kind: 'data', headers: [member('[Time].[2004].[QTR1]', 'QTR1')], values: [1, 10] },
    { kind: 'data', headers: [member('[Time].[2004].[QTR2]', 'QTR2')], values: [2, 20] },
    { kind: 'total', headers: [], values: [3, 30] },
  ],
} as unknown as PivotModel;
const opts = { palette: 'studio', legend: 'none', dataLabels: false } as unknown as AnalysisOptions;

describe('chart brushing (CWBA-145)', () => {
  it('brushes category charts along their category axis, scatter charts by area, and not pies', () => {
    expect(buildChart(model, 'line', opts).brush).toBe('x');
    expect(buildChart(model, 'column', opts).brush).toBe('x');
    expect(buildChart(model, 'bar', opts).brush).toBe('y');
    expect(buildChart(model, 'scatter', opts).brush).toBe('xy');
    expect(buildChart(model, 'pie', opts).brush).toBeUndefined();
  });

  it('maps a brushed item back to its pivot row', () => {
    const b = buildChart(model, 'line', opts);
    expect(b.resolve({ seriesIndex: 1, dataIndex: 1 }).rowIndex).toBe(1);
  });

  it('offers a range tool on an axis, rectangle and lasso on scatter', () => {
    const x = brushOption('x');
    expect((x.brush as { xAxisIndex?: number }).xAxisIndex).toBe(0);
    expect((x.toolbox as { feature: { brush: { type: string[] } } }).feature.brush.type).toEqual(['lineX', 'clear']);
    expect((brushOption('xy').toolbox as { feature: { brush: { type: string[] } } }).feature.brush.type).toEqual(['rect', 'polygon', 'clear']);
  });

  it('reads every selected item of every series from a brushselected event', () => {
    const e = { batch: [{ selected: [{ seriesIndex: 0, dataIndex: [1, 2] }, { seriesIndex: 1, dataIndex: [] }, { seriesIndex: 2, dataIndex: [0] }] }] };
    expect(brushedPoints(e)).toEqual([{ seriesIndex: 0, dataIndex: 1 }, { seriesIndex: 0, dataIndex: 2 }, { seriesIndex: 2, dataIndex: 0 }]);
    expect(brushedPoints({})).toEqual([]);
  });

  it('reads the categories of a brushed range from its area, since line series report no selected points', () => {
    expect(rangePoints({ areas: [{ brushType: 'lineX', coordRange: [5, 7] }] })).toEqual([5, 6, 7].map((dataIndex) => ({ seriesIndex: 0, dataIndex })));
    expect(rangePoints({ areas: [{ brushType: 'lineY', coordRange: [2, 1] }] })).toEqual([1, 2].map((dataIndex) => ({ seriesIndex: 0, dataIndex })));
    expect(rangePoints({ areas: [{ brushType: 'rect', coordRange: [[0, 1], [0, 1]] }] })).toBeNull();
    expect(rangePoints({ areas: [] })).toBeNull();
  });
});

describe('charts that add values up (CWBA-417)', () => {
  const row = (c: string, v: number, kind = 'data') => ({ kind, ...(kind === 'total' ? { totalType: 'AGG' } : {}), headers: [member(`[M].[${c}]`, c)], values: [v] });
  const one = (additive: boolean, o: Partial<PivotModel> = {}, total?: number) =>
    ({ ...model, columns: [{ key: 'c0', path: [], measure: { caption: 'Margin' }, measureIndex: 0, additive }], rows: [row('EMEA', 4), row('NA', 3), ...(total === undefined ? [] : [row('', total, 'total')])], ...o }) as unknown as PivotModel;
  const bars = (m: PivotModel) => {
    const o = buildChart(m, 'waterfall', opts).option as unknown as { xAxis: { data: string[] }; series: { name?: string; data: unknown[] }[] };
    return { names: o.xAxis.data, total: o.series.find((s) => s.name === 'Total')!.data.at(-1) };
  };

  it('a 100% stacked chart or a waterfall of an average says why it can’t be drawn; sums can', () => {
    const avg = [{ name: 'Sales', adds: true }, { name: 'Margin', adds: false }, { name: 'Buyers', adds: false }];
    expect(sumsOnly('pctColumn', avg)).toBe('A 100% stacked chart shows each part as a share of a total, and Margin and Buyers can’t be added up. Choose another chart type, or a measure that is a plain sum or count.');
    expect(sumsOnly('waterfall', avg)).toBeNull(); // it draws Sales only
    expect(sumsOnly('waterfall', avg.slice(1))).toContain('and Margin can’t be added up');
    expect(sumsOnly('pctBar', avg.slice(0, 1))).toBeNull();
    expect(sumsOnly('column', avg)).toBeNull();
    expect(chartChoices(avg).filter((c) => c.blocked).map((c) => c.id)).toEqual(['pctColumn', 'pctBar']);
    expect(chartChoices([]).some((c) => c.blocked)).toBe(false); // nothing chosen yet
  });

  it('a waterfall ends at the cube’s total, else at the sum, and at neither when rows are missing', () => {
    expect(bars(one(true, {}, 8))).toEqual({ names: ['EMEA', 'NA', 'Total'], total: 8 });
    expect(bars(one(true))).toEqual({ names: ['EMEA', 'NA', 'Total'], total: 7 });
    expect(bars(one(true, { truncated: true })).names).toEqual(['EMEA', 'NA']);
  });

  it('pie labels give a share for a sum and the value for an average', () => {
    const label = (additive: boolean) => ((buildChart(one(additive), 'pie', { ...opts, dataLabels: true }).option.series as { label: { formatter: unknown } }[])[0].label.formatter);
    expect(label(true)).toBe('{b}: {d}%');
    expect((label(false) as (p: object) => string)({ name: 'EMEA', value: 4 })).toBe('EMEA: 4');
  });

  it('a tree map box around others gives their sum only when there is one', () => {
    const text = (additive: boolean, data: object) => ((buildChart(one(additive), 'treemap', opts).option.tooltip as { formatter: (p: object) => string }).formatter({ data }));
    expect(text(true, { name: 'EMEA', value: 7 })).toBe('EMEA: <b>7</b>');
    expect(text(false, { name: 'EMEA', value: 7 })).toBe('EMEA');
    expect(text(false, { name: 'France', value: 4, rowIndex: 0 })).toBe('France: <b>4</b>');
  });
});

describe('series colours (CWBA-796)', () => {
  it('uses the options’ own colours over the palette, ignoring bad ones', () => {
    expect(seriesColors({ palette: 'warm', colors: ['#112233', 'red', '#abcdef'] })).toEqual(['#112233', '#abcdef']);
    expect(seriesColors({ palette: 'warm', colors: ['nope'] })).toEqual(PALETTES.warm);
    expect(seriesColors({ palette: 'unknown' })).toEqual(PALETTES.studio);
  });
});
