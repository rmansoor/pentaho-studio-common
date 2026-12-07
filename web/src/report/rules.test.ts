import { describe, expect, it } from 'vitest';
import type { ReportSpec } from '../lib/types';
import type { ReportLine } from './reportModel';
import { evaluateRules, threshold } from './rules';

const spec = (rules: ReportSpec['columns'][number]['rules'], showSummary = true) =>
  ({
    groups: [{ id: 'g', column: 'T', category: 'c', caption: 'Territory', dataType: 'STRING', sort: 'ASC', showSummary }],
    columns: [{ id: 'p', column: 'S', category: 'c', caption: 'Profit', dataType: 'NUMERIC', aggregation: 'NONE', summary: 'SUM', rules }],
    options: {},
  }) as unknown as ReportSpec;

const lines: ReportLine[] = [
  { kind: 'group-head', depth: 0, label: 'Territory: APAC', values: [] },
  ...[-50, 900, 30, 10].map((v) => ({ kind: 'data' as const, depth: 1, values: [v] })),
  { kind: 'group-head', depth: 0, label: 'Territory: EMEA', values: [] },
  ...[300, 310, 50, 70].map((v) => ({ kind: 'data' as const, depth: 1, values: [v] })),
];

describe('conditional formatting preview', () => {
  it('negatives red and top 25% bold per group', () => {
    const fx = evaluateRules(spec([
      { id: 'a', kind: 'value', op: 'LT', values: [0], style: { color: '#c62828' } },
      { id: 'b', kind: 'rank', rank: { dir: 'top', n: 25, percent: true }, style: { bold: true } },
    ]), lines);
    expect(fx.get('1:0')).toEqual({ color: '#c62828' });
    expect(fx.get('2:0')?.bold).toBe(true); // APAC 900
    expect(fx.get('7:0')?.bold).toBe(true); // EMEA 310
    expect(fx.get('6:0')?.bold).toBeUndefined(); // EMEA 300
  });
  it('report-wide when no group shows summaries', () => {
    const fx = evaluateRules(spec([{ id: 'b', kind: 'rank', rank: { dir: 'top', n: 2, percent: false }, style: { bold: true } }], false), lines);
    expect([...fx].filter(([, e]) => e.bold).map(([k]) => k).sort()).toEqual(['2:0', '7:0']);
  });
  it('scale and icons', () => {
    const fx = evaluateRules(spec([{ id: 's', kind: 'scale', scale: { low: '#ffffff', high: '#000000' } }, { id: 'i', kind: 'icons', icons: 'arrows' }]), lines);
    expect(fx.get('2:0')).toMatchObject({ background: '#000000', icon: '▲' });
    expect(fx.get('1:0')).toMatchObject({ background: '#ffffff', icon: '▼' });
  });
  it('threshold', () => {
    expect(threshold([1, 900, 5], true, 10, true)).toBe(900);
    expect(threshold([1, 900, 5], false, 2, false)).toBe(5);
  });

  it('data bars: length by the value against the group maximum, at least a sliver (CWBA-307)', () => {
    const fx = evaluateRules(spec([{ id: 'd', kind: 'bar', bar: { color: '#9ecae1' } }]), lines);
    // EMEA: 300, 310, 50, 70 (all positive: length = value / max)
    expect(fx.get('6:0')?.bar).toEqual({ length: 300 / 310, color: '#9ecae1' });
    expect(fx.get('7:0')?.bar?.length).toBe(1);
    // APAC has a negative value, so lengths run from the minimum to the maximum; -50 still shows a sliver
    expect(fx.get('1:0')?.bar?.length).toBe(0.04);
    expect(fx.get('2:0')?.bar?.length).toBe(1);
  });
});
