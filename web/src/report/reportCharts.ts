/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { EChartsOption } from 'echarts';
import type { ReportChart, ReportSpec } from '../lib/types';
import type { ReportLine } from './reportModel';

/** Series colours per template; the same as the engine's (ReportCompiler.Template.chartColors). */
export const CHART_COLORS: Record<string, string[]> = {
  default: ['#3d4ed8', '#e8833a', '#2a9d8f', '#c62828', '#8e44ad', '#f4b400'],
  corporate: ['#1f2a44', '#5b7db1', '#9aa9c4', '#c9a227', '#6b8f71', '#b04a4a'],
};
export const chartColors = (template?: string) => CHART_COLORS[template ?? ''] ?? CHART_COLORS.default;

/** Where each group's lines start and end (inclusive, including its total row), by the start line's index. */
export interface GroupSpan {
  depth: number;
  start: number;
  end: number;
}
export function groupSpans(lines: ReportLine[]): GroupSpan[] {
  const out: GroupSpan[] = [];
  const open: GroupSpan[] = [];
  const close = (depth: number, at: number) => {
    while (open.length && open[open.length - 1].depth >= depth) {
      const s = open.pop()!;
      s.end = at;
      out.push(s);
    }
  };
  lines.forEach((l, i) => {
    if (l.kind === 'group-head') {
      close(l.depth, i - 1);
      open.push({ depth: l.depth, start: i, end: i });
    } else if (l.kind === 'grand') close(0, i - 1);
  });
  close(0, lines.length - 1);
  return out.sort((a, b) => a.start - b.start);
}

/** The rows of a chart, summed per category (and series), with the engine's rules. */
export function chartData(chart: ReportChart, spec: ReportSpec, lines: ReportLine[]) {
  const col = (f?: string) => (f ? spec.columns.findIndex((c) => c.column === f) : -1);
  const caption = (f: string) => spec.columns.find((c) => c.column === f)?.caption ?? spec.groups.find((g) => g.column === f)?.caption ?? f;
  const groupIdx = (f: string) => spec.groups.findIndex((g) => g.column === f);
  // group fields are not columns: their value comes from the group header label ("Caption: value")
  const groupValueAt = new Map<number, string[]>();
  const path: string[] = [];
  lines.forEach((l, i) => {
    if (l.kind === 'group-head') path[l.depth] = (l.label ?? '').replace(/^[^:]*:\s*/, '');
    if (l.kind === 'data') groupValueAt.set(i, [...path]);
  });
  const value = (f: string, l: ReportLine, i: number) => {
    const ci = col(f);
    if (ci >= 0) return l.values[ci];
    const gi = groupIdx(f);
    return gi >= 0 ? groupValueAt.get(i)?.[gi] ?? null : null;
  };
  const cats: string[] = [];
  const series = new Map<string, Map<string, number>>();
  const add = (s: string, c: string, v: unknown) => {
    if (typeof v !== 'number') return;
    if (!cats.includes(c)) cats.push(c);
    const m = series.get(s) ?? new Map<string, number>();
    m.set(c, (m.get(c) ?? 0) + v);
    series.set(s, m);
  };
  lines.forEach((l, i) => {
    if (l.kind !== 'data') return;
    const c = String(value(chart.category, l, i) ?? '(empty)');
    if (chart.series && chart.type !== 'pie' && chart.type !== 'barLine') add(String(value(chart.series, l, i) ?? '(empty)'), c, value(chart.measures[0], l, i));
    else (chart.type === 'pie' ? chart.measures.slice(0, 1) : chart.measures).forEach((m) => add(caption(m), c, value(m, l, i)));
    if (chart.type === 'barLine' && chart.lineMeasure) add(`\u0000${caption(chart.lineMeasure)}`, c, value(chart.lineMeasure, l, i));
  });
  return { cats, series };
}

export function chartOption(chart: ReportChart, spec: ReportSpec, lines: ReportLine[]): EChartsOption {
  const { cats, series } = chartData(chart, spec, lines);
  const colors = chartColors(spec.options.template);
  const title = chart.title ? { text: chart.title, left: 'center', textStyle: { fontSize: 12 } } : undefined;
  const names = [...series.keys()];
  const legend = names.length > 1 || chart.type === 'pie' ? { bottom: 0, type: 'scroll' as const, textStyle: { fontSize: 10 } } : undefined;
  if (chart.type === 'pie') {
    const m = series.get(names[0]) ?? new Map();
    return { color: colors, title, legend, tooltip: { trigger: 'item' }, series: [{ type: 'pie', radius: '60%', data: cats.map((c) => ({ name: c, value: m.get(c) ?? 0 })), label: { formatter: '{b} ({d}%)', fontSize: 10 } }] };
  }
  const bars = names.filter((n) => !n.startsWith('\u0000'));
  const lineName = names.find((n) => n.startsWith('\u0000'));
  const kind = chart.type === 'line' ? 'line' : chart.type === 'area' ? 'line' : 'bar';
  return {
    color: colors,
    title,
    legend: legend && { ...legend, data: names.map((n) => n.replace('\u0000', '')) },
    tooltip: { trigger: 'axis' },
    grid: { left: 56, right: lineName ? 56 : 16, top: chart.title ? 32 : 12, bottom: legend ? 40 : 28 },
    xAxis: { type: 'category', data: cats, axisLabel: { fontSize: 10 } },
    yAxis: [{ type: 'value', axisLabel: { fontSize: 10 } }, ...(lineName ? [{ type: 'value' as const, axisLabel: { fontSize: 10 } }] : [])],
    series: [
      ...bars.map((n) => ({
        name: n,
        type: kind as 'bar' | 'line',
        stack: chart.type === 'stackedBar' || chart.type === 'area' ? 'all' : undefined,
        areaStyle: chart.type === 'area' ? {} : undefined,
        barMaxWidth: 48,
        data: cats.map((c) => series.get(n)?.get(c) ?? 0),
      })),
      ...(lineName ? [{ name: lineName.slice(1), type: 'line' as const, yAxisIndex: 1, data: cats.map((c) => series.get(lineName)?.get(c) ?? 0) }] : []),
    ],
  };
}
