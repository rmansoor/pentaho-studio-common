import { describe, expect, it } from 'vitest';
import { brushedPoints, brushOption, rangePoints } from '../components/Chart';
import { buildChart } from './chart';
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
