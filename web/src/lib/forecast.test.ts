/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { withExtras } from './chartExtras';
import { forecast } from './forecast';

/* CWBA-168: forecasts with a band, reference lines and event markers on charts. */

describe('forecast (CWBA-168)', () => {
  it('continues a straight trend, with a band that widens', () => {
    const f = forecast([10, 12, 14, 16, 18, 20], 3)!;
    f.mean.forEach((v, i) => expect(v).toBeCloseTo(22 + 2 * i, 0));
    expect(f.seasonal).toBe(false);
    const widths = f.upper.map((u, i) => u - f.lower[i]);
    expect(widths[2]).toBeGreaterThanOrEqual(widths[0]);
    f.mean.forEach((v, i) => expect(f.lower[i]).toBeLessThanOrEqual(v));
  });

  it('repeats a season once there are two full cycles', () => {
    const cycle = [5, 9, 14, 8];
    const y = [...cycle, ...cycle.map((v) => v + 1), ...cycle.map((v) => v + 2)];
    const f = forecast(y, 4, 4)!;
    expect(f.seasonal).toBe(true);
    // the peak comes back in the third period of the next cycle
    expect(f.mean.indexOf(Math.max(...f.mean))).toBe(2);
    // too short for the season: trend only
    expect(forecast(cycle.concat([6, 10]), 2, 4)!.seasonal).toBe(false);
  });

  it('gives nothing for short series, gaps or no periods', () => {
    expect(forecast([1, 2, 3], 2)).toBeNull();
    expect(forecast([1, null, 3, 4, 5], 2)).toBeNull();
    expect(forecast([1, 2, 3, 4], 0)).toBeNull();
  });
});

describe('chart extras (CWBA-168)', () => {
  const option = {
    legend: { show: true },
    xAxis: { type: 'category', data: ['Jan', 'Feb', 'Mar', 'Apr', 'May'] },
    yAxis: { type: 'value' },
    series: [{ name: 'Sales', type: 'line', data: [1, 2, 3, 4, 5] }],
  };

  it('adds the forecast periods, its band and the forecast line', () => {
    const o = withExtras(option as never, 'line', { forecast: { periods: 2 } }, ['#111111']) as typeof option & { series: { id?: string; name: string; data: (number | null)[] }[]; legend: { data: string[] } };
    expect(o.xAxis.data).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', '+1', '+2']);
    expect(o.series).toHaveLength(4);
    const line = o.series[3];
    expect(line.name).toBe('Sales forecast');
    expect(line.data.slice(0, 5)).toEqual([null, null, null, null, 5]);
    expect(line.data[5]).toBeCloseTo(6, 0);
    expect(o.legend.data).toEqual(['Sales', 'Sales forecast']);
    // nothing for a pie, and nothing without extras
    expect(withExtras(option as never, 'pie', { forecast: { periods: 2 } }, [])).toBe(option);
    expect(withExtras(option as never, 'line', undefined, [])).toBe(option);
  });

  it('draws reference lines and bands on the value axis, and events on the category axis', () => {
    const o = withExtras(option as never, 'column', {
      references: [{ label: 'Target', value: 9 }, { label: 'Normal', value: 2, to: 3 }],
      events: [{ at: 'Mar', label: 'Price change' }, { at: 'Dec', label: 'Not shown' }],
    }, []) as unknown as { series: { markLine: { data: Record<string, unknown>[] }; markArea: { data: Record<string, unknown>[][] } }[]; yAxis: { max: (e: { max: number }) => number } };
    expect(o.series[0].markLine.data.map((d) => [d.name, d.yAxis ?? d.xAxis])).toEqual([['Target', 9], ['Price change', 'Mar']]);
    expect(o.series[0].markArea.data[0][0]).toMatchObject({ name: 'Normal', yAxis: 2 });
    // the axis reaches the target above the data
    expect(o.yAxis.max({ max: 5 })).toBe(9);
    // a horizontal bar chart: references on x
    const h = withExtras({ ...option, xAxis: { type: 'value' }, yAxis: option.xAxis } as never, 'bar', { references: [{ label: 'T', value: 4 }] }, []) as unknown as { series: { markLine: { data: Record<string, unknown>[] } }[] };
    expect(h.series[0].markLine.data[0]).toMatchObject({ xAxis: 4 });
  });
});
