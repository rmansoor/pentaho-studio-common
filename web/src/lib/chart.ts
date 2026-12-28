/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { EChartsOption } from 'echarts';
import { formatNumber } from './format';
import type { PivotModel, PivotRow } from './pivot';
import { getMapNames, toMapName, toUsStateName, getRegionNames, regionMapId, toRegionName } from './geo';
import { isAdditive } from './totals';
import { labelTexts } from '../i18n/labels';
import { analysisTexts as t } from '../i18n/analysis';
import { onLanguageChange } from './i18n';
import type { AnalysisOptions, AnalysisSpec, ChartType, CubeMeta } from './types';

/**
 * How a chart can be brushed (CWBA-145): a range along the category axis ('x', or 'y' for horizontal bars), or a
 * rectangle or lasso over the plot ('xy', for scatter and bubble charts).
 */
export type BrushMode = 'x' | 'y' | 'xy';

export const PALETTES: Record<string, string[]> = {
  studio: ['#2f6fde', '#22a6b3', '#f0932b', '#6ab04c', '#eb4d4b', '#8e44ad', '#f9ca24', '#535c68', '#e056fd', '#30336b'],
  ocean: ['#03396c', '#005b96', '#6497b1', '#b3cde0', '#011f4b', '#3e8ed0', '#7fb3d5', '#1abc9c', '#16a085', '#2c3e50'],
  warm: ['#c0392b', '#e67e22', '#f1c40f', '#d35400', '#e74c3c', '#f39c12', '#a04000', '#ff7f50', '#ffb142', '#cd6133'],
  mono: ['#1f2937', '#374151', '#4b5563', '#6b7280', '#9ca3af', '#d1d5db', '#111827', '#52525b', '#71717a', '#a1a1aa'],
  // Okabe–Ito (CWBA-167): told apart with any common colour-vision deficiency; black last, for a light background
  colorblind: ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#56b4e9', '#d55e00', '#f0e442', '#000000'],
};

const HEX = /^#[0-9a-f]{6}$/i;
/** The series colours a chart uses: the options' own colours when there are valid ones (CWBA-796), else its palette's. */
export function seriesColors(opts: Pick<AnalysisOptions, 'palette' | 'colors'>): string[] {
  const own = (opts.colors ?? []).filter((c) => HEX.test(c));
  return own.length ? own : PALETTES[opts.palette] ?? PALETTES.studio;
}

export interface ChartTypeInfo {
  id: ChartType;
  /** The type's name in the user's language (CWBA-54). */
  readonly label: string;
  /** The group's id; its name in the user's language is `groupLabel`. */
  group: 'Table' | 'Bar & column' | 'Line & area' | 'Part-to-whole' | 'Relationship' | 'Other';
  readonly groupLabel: string;
}
const chartType = (id: ChartType, group: ChartTypeInfo['group']): ChartTypeInfo => ({
  id,
  group,
  get label() {
    return labelTexts(`chartTypes.${id}`);
  },
  get groupLabel() {
    return labelTexts(`chartGroups.${group}`);
  },
});
export const CHART_TYPES: ChartTypeInfo[] = [
  chartType('table', 'Table'),
  chartType('column', 'Bar & column'),
  chartType('stackedColumn', 'Bar & column'),
  chartType('pctColumn', 'Bar & column'),
  chartType('bar', 'Bar & column'),
  chartType('stackedBar', 'Bar & column'),
  chartType('pctBar', 'Bar & column'),
  chartType('combo', 'Bar & column'),
  chartType('waterfall', 'Bar & column'),
  chartType('line', 'Line & area'),
  chartType('area', 'Line & area'),
  chartType('stackedArea', 'Line & area'),
  chartType('radar', 'Line & area'),
  chartType('pie', 'Part-to-whole'),
  chartType('donut', 'Part-to-whole'),
  chartType('treemap', 'Part-to-whole'),
  chartType('sunburst', 'Part-to-whole'),
  chartType('funnel', 'Part-to-whole'),
  chartType('scatter', 'Relationship'),
  chartType('bubble', 'Relationship'),
  chartType('heatmap', 'Relationship'),
  chartType('boxplot', 'Relationship'),
  chartType('geomap', 'Other'),
  chartType('usmap', 'Other'),
  chartType('regionmap', 'Other'),
  chartType('pointmap', 'Other'),
  chartType('gauge', 'Other'),
  chartType('kpi', 'Other'),
];

// ---------- charts that add values up (CWBA-417) ----------

/** Shares of 100% and running totals add a measure's values up, so they only work for sums and counts. */
export const needsSums = (type: ChartType): boolean => type === 'pctColumn' || type === 'pctBar' || type === 'waterfall';

/** A measure as a chart picker knows it: its name, and whether its values may be added up. */
export interface ChartMeasure {
  name: string;
  adds: boolean;
}

/** Beside a chart type that can't show the chosen measures, where the person picks it; in the user's language. */
// a live binding: a plugin that imports it reads the text in the current language
export let NEEDS_SUMS_HINT = 'needs a sum or count';
onLanguageChange(() => {
  NEEDS_SUMS_HINT = t('chart.needsSumsHint');
});

/** Why this chart can't show these measures, in plain words, or null. A waterfall draws only the first one. */
export function sumsOnly(type: ChartType, measures: ChartMeasure[]): string | null {
  if (!needsSums(type)) return null;
  const names = [...new Set((type === 'waterfall' ? measures.slice(0, 1) : measures).filter((m) => !m.adds).map((m) => m.name))];
  if (!names.length) return null;
  const what = names.length > 1 ? t('chart.and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] }) : names[0];
  return t(type === 'waterfall' ? 'chart.waterfallSums' : 'chart.stackedSums', { what });
}

/** The measures a cube chart draws, for {@link sumsOnly} and {@link chartChoices}; none until the cube is known. */
export const chartMeasures = (spec: Pick<AnalysisSpec, 'measures'>, meta: CubeMeta | undefined): ChartMeasure[] =>
  meta ? spec.measures.filter((m) => !m.hideInChart).map((m) => ({ name: m.caption, adds: isAdditive(m, meta) })) : [];

/** The chart types as a picker offers them: one that can't show these measures says so and can't be picked. */
export const chartChoices = (measures: ChartMeasure[]): (ChartTypeInfo & { blocked: boolean })[] => CHART_TYPES.map((c) => ({ ...c, blocked: !!sumsOnly(c.id, measures) }));

/** What the chart's data points map back to, for drill / content-linking. */
export interface ChartPointRef {
  rowIndex: number | null; // index in model.rows
  columnIndex: number | null;
}

function dataRows(model: PivotModel): { row: PivotRow; index: number }[] {
  return model.rows.map((row, index) => ({ row, index })).filter((x) => x.row.kind === 'data');
}

const label = (r: PivotRow) => r.headers.map((h) => h.caption).filter(Boolean).join(' / ') || t('chart.all');

export interface BuiltChart {
  option: EChartsOption;
  resolve: (params: { seriesIndex?: number; dataIndex?: number; data?: unknown }) => ChartPointRef;
  /** How the chart can be brushed to select several rows (CWBA-145); absent when it can't. */
  brush?: BrushMode;
}

/**
 * When periods repeat their names ("Jan" in every year) and the names lack the year their members carry
 * ([Time].[2004].[QTR1].[Jan]), a label formatter that puts the year under each name: "Jan" over "2004" (CWBA-848).
 * Null otherwise: the axis labels stay the categories. The categories themselves don't change.
 */
export function periodYears(rows: PivotRow[], categories: string[]): ((value: string, index: number) => string) | null {
  if (new Set(categories).size === categories.length) return null;
  const years = rows.map((r) => {
    const h = r.headers[r.headers.length - 1];
    if (!h || /\b\d{4}\b/.test(h.caption)) return null;
    return h.member?.u?.match(/\[(\d{4})\]/)?.[1] ?? null;
  });
  if (years.some((y) => y === null)) return null;
  return (value, index) => (years[index] ? `${value}\n${years[index]}` : value);
}

export function buildChart(model: PivotModel, type: ChartType, opts: AnalysisOptions, dark = false): BuiltChart {
  const rows = dataRows(model);
  const cols = model.columns
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => !c.measure.hideInChart && !c.key.startsWith('coltotal-'));
  const palette = seriesColors(opts);
  const multiMeasure = new Set(cols.map((x) => x.c.measureIndex)).size > 1;
  const seriesName = (c: (typeof cols)[number]['c']) =>
    [...c.path.map((p) => p.caption), multiMeasure || c.path.length === 0 ? c.measure.caption : '']
      .filter(Boolean)
      .join(' / ');
  const textColor = dark ? '#d4d8e0' : '#3b4252';
  const fmt = (v: number, colIdx = cols[0]?.index ?? 0) => formatNumber(v, model.columns[colIdx]?.format);
  const legend =
    opts.legend === 'none'
      ? { show: false }
      : {
          show: true,
          type: 'scroll' as const,
          [opts.legend]: opts.legend === 'right' ? 0 : opts.legend === 'top' ? 0 : 0,
          orient: opts.legend === 'right' ? ('vertical' as const) : ('horizontal' as const),
          textStyle: { color: textColor },
        };
  const base: EChartsOption = {
    color: palette,
    backgroundColor: 'transparent',
    textStyle: { color: textColor, fontFamily: 'inherit' },
    tooltip: { trigger: 'item', confine: true },
    legend,
    animationDuration: 300,
  };
  const grid = {
    left: 12,
    right: opts.legend === 'right' ? 140 : 16,
    top: opts.legend === 'top' ? 40 : 16,
    bottom: opts.legend === 'bottom' ? 48 : 16,
    containLabel: true,
  };
  const categories = rows.map((r) => label(r.row));
  const yearLabel = periodYears(rows.map((r) => r.row), categories);
  const byCategory: BuiltChart['resolve'] = (p) => ({
    rowIndex: p.dataIndex !== undefined ? rows[p.dataIndex]?.index ?? null : null,
    columnIndex: p.seriesIndex !== undefined ? cols[p.seriesIndex]?.index ?? null : null,
  });
  const val = (r: PivotRow, colIdx: number) => r.values[colIdx];
  const labelOpt = (pos: 'top' | 'inside' | 'right' = 'top') =>
    opts.dataLabels
      ? { show: true, position: pos, formatter: (p: { value: unknown }) => (typeof p.value === 'number' ? fmt(p.value) : '') }
      : undefined;

  switch (type) {
    case 'column':
    case 'stackedColumn':
    case 'pctColumn':
    case 'bar':
    case 'stackedBar':
    case 'pctBar':
    case 'line':
    case 'area':
    case 'stackedArea':
    case 'combo': {
      const horizontal = type === 'bar' || type === 'stackedBar' || type === 'pctBar';
      const stacked = ['stackedColumn', 'pctColumn', 'stackedBar', 'pctBar', 'stackedArea'].includes(type);
      const pct = type === 'pctColumn' || type === 'pctBar';
      const totals = rows.map((r) => cols.reduce((a, x) => a + Math.abs(val(r.row, x.index) ?? 0), 0));
      const isLine = type === 'line' || type === 'area' || type === 'stackedArea';
      // Percentages next to absolute values would be invisible on one scale: give them a secondary axis.
      const isPctCol = (x: (typeof cols)[number]) => x.c.format?.category === 'percent';
      const mixedPct = !pct && cols.some(isPctCol) && !cols.every(isPctCol);
      const secondary = type === 'combo' || mixedPct;
      const series = cols.map((x, si) => {
        const comboLine = (type === 'combo' && si > 0 && !mixedPct) || (mixedPct && isPctCol(x));
        const data = rows.map((r, ri) => {
          const v = val(r.row, x.index);
          return pct ? (v === null || totals[ri] === 0 ? null : (v / totals[ri]) * 100) : v;
        });
        return {
          name: seriesName(x.c),
          type: isLine || comboLine ? 'line' : 'bar',
          stack: stacked && !comboLine ? 'total' : undefined,
          areaStyle: type === 'area' || type === 'stackedArea' ? { opacity: 0.35 } : undefined,
          smooth: isLine ? 0.2 : undefined,
          yAxisIndex: comboLine ? 1 : 0,
          data,
          label: labelOpt(horizontal ? 'right' : stacked ? 'inside' : 'top'),
          emphasis: { focus: 'series' as const },
        };
      });
      const valueAxis = (i: number) => ({
        type: 'value' as const,
        max: pct ? 100 : undefined,
        axisLabel: {
          color: textColor,
          formatter: (v: number) =>
            pct ? `${v}%` : mixedPct && i === 1 ? `${Math.round(v * 100)}%` : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : String(v),
        },
        splitLine: { lineStyle: { color: dark ? '#2b313c' : '#e7eaf0' }, show: i === 0 },
      });
      const catAxis = {
        type: 'category' as const,
        data: categories,
        axisLabel: { color: textColor, hideOverlap: true, ...(yearLabel ? { formatter: yearLabel } : {}) },
      };
      return {
        option: {
          ...base,
          tooltip: {
            trigger: 'axis',
            confine: true,
            valueFormatter: (v) =>
              typeof v === 'number' ? (pct ? `${v.toFixed(1)}%` : Math.abs(v) <= 1 && mixedPct ? `${(v * 100).toFixed(1)}%` : fmt(v)) : String(v ?? ''),
          },
          grid,
          xAxis: horizontal ? valueAxis(0) : catAxis,
          yAxis: horizontal
            ? { ...catAxis, inverse: true }
            : secondary && cols.length > 1
              ? [valueAxis(0), valueAxis(1)]
              : valueAxis(0),
          series: series as EChartsOption['series'],
        },
        resolve: byCategory,
        brush: horizontal ? 'y' : 'x',
      };
    }
    case 'waterfall': {
      const x = cols[0];
      const vals = rows.map((r) => (x ? val(r.row, x.index) ?? 0 : 0));
      // the cube's own total when the result has one; the bars' sum only when every row is there
      const given = x ? model.rows.find((r) => r.kind === 'total' && r.totalType === 'AGG')?.values[x.index] ?? null : null;
      let run = 0;
      const helper: number[] = [];
      const up: (number | string)[] = [];
      const down: (number | string)[] = [];
      vals.forEach((v) => {
        helper.push(v >= 0 ? run : run + v);
        up.push(v >= 0 ? v : '-');
        down.push(v < 0 ? -v : '-');
        run += v;
      });
      const total = given ?? (model.truncated ? null : run);
      const withTotal = <T,>(bars: T[], last: T) => (total === null ? bars : [...bars, last]);
      return {
        option: {
          ...base,
          legend: { show: false },
          tooltip: { trigger: 'axis', confine: true, valueFormatter: (v) => (typeof v === 'number' ? fmt(v) : '') },
          grid,
          xAxis: { type: 'category', data: withTotal(categories, t('chart.total')), axisLabel: { color: textColor } },
          yAxis: { type: 'value', axisLabel: { color: textColor } },
          series: [
            { type: 'bar', stack: 'w', itemStyle: { color: 'transparent' }, data: withTotal(helper, 0), silent: true },
            { name: t('chart.increase'), type: 'bar', stack: 'w', data: withTotal(up, '-'), itemStyle: { color: '#2e9d57' }, label: labelOpt() },
            { name: t('chart.decrease'), type: 'bar', stack: 'w', data: withTotal(down, '-'), itemStyle: { color: '#d14343' }, label: labelOpt() },
            { name: t('chart.total'), type: 'bar', stack: 'w', data: withTotal(vals.map((): number | string => '-'), total ?? '-'), itemStyle: { color: palette[0] } },
          ] as EChartsOption['series'],
        },
        resolve: (p) => ({ rowIndex: p.dataIndex !== undefined ? rows[p.dataIndex]?.index ?? null : null, columnIndex: x?.index ?? null }),
      };
    }
    case 'pie':
    case 'donut':
    case 'funnel': {
      const x = cols[0];
      const data = rows.map((r) => ({ name: label(r.row), value: x ? val(r.row, x.index) : null }));
      const series =
        type === 'funnel'
          ? { type: 'funnel', data: [...data].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)), left: '10%', width: '70%', label: { show: true, color: textColor } }
          : {
              type: 'pie',
              radius: type === 'donut' ? ['45%', '72%'] : '72%',
              center: [opts.legend === 'right' ? '42%' : '50%', '50%'],
              data,
              // a slice's percentage is its share of the sum, which an average or a ratio doesn't have: its value instead
              label: { show: true, color: textColor, formatter: !opts.dataLabels ? '{b}' : x?.c.additive ? '{b}: {d}%' : (p: { name: string; value: unknown }) => `${p.name}: ${typeof p.value === 'number' ? fmt(p.value) : '—'}` },
              itemStyle: { borderColor: dark ? '#161a22' : '#fff', borderWidth: 1 },
            };
      return {
        option: { ...base, tooltip: { trigger: 'item', confine: true, valueFormatter: (v) => (typeof v === 'number' ? fmt(v) : '') }, series: [series] as EChartsOption['series'] },
        resolve: (p) => {
          const name = (p.data as { name?: string } | undefined)?.name;
          const i = rows.findIndex((r) => label(r.row) === name);
          return { rowIndex: i >= 0 ? rows[i].index : null, columnIndex: x?.index ?? null };
        },
      };
    }
    case 'scatter':
    case 'bubble': {
      const [xc, yc, sc] = cols;
      const sizes = sc ? rows.map((r) => Math.abs(val(r.row, sc.index) ?? 0)) : [];
      const smax = Math.max(1, ...sizes);
      const points = rows.map((r) => ({
        name: label(r.row),
        value: [xc ? val(r.row, xc.index) : null, yc ? val(r.row, yc.index) : xc ? val(r.row, xc.index) : null, sc ? val(r.row, sc.index) : null],
      }));
      return {
        option: {
          ...base,
          legend: { show: false },
          tooltip: {
            trigger: 'item',
            confine: true,
            formatter: (p: unknown) => {
              const d = (p as { data: { name: string; value: (number | null)[] } }).data;
              return `<b>${d.name}</b><br/>${xc ? seriesName(xc.c) : ''}: ${fmt(d.value[0] ?? 0, xc?.index)}<br/>${yc ? seriesName(yc.c) : ''}: ${fmt(d.value[1] ?? 0, yc?.index)}${sc ? `<br/>${seriesName(sc.c)}: ${fmt(d.value[2] ?? 0, sc.index)}` : ''}`;
            },
          },
          grid,
          xAxis: { type: 'value', name: xc ? seriesName(xc.c) : '', nameLocation: 'middle', nameGap: 28, axisLabel: { color: textColor }, scale: true },
          yAxis: { type: 'value', name: yc ? seriesName(yc.c) : '', axisLabel: { color: textColor }, scale: true },
          series: [
            {
              type: 'scatter',
              data: points,
              symbolSize: (v: (number | null)[]) => (type === 'bubble' && sc ? 8 + (Math.abs(v[2] ?? 0) / smax) * 42 : 10),
              itemStyle: { opacity: 0.75 },
              label: opts.dataLabels ? { show: true, formatter: '{b}', position: 'top', color: textColor } : undefined,
            },
          ] as EChartsOption['series'],
        },
        resolve: (p) => ({ rowIndex: p.dataIndex !== undefined ? rows[p.dataIndex]?.index ?? null : null, columnIndex: xc?.index ?? null }),
        brush: 'xy',
      };
    }
    case 'heatmap': {
      const firstMeasure = cols[0]?.c.measureIndex ?? 0;
      const hc = cols.filter((x) => x.c.measureIndex === firstMeasure);
      const xLabels = hc.map((x) => x.c.path.map((p) => p.caption).join(' / ') || x.c.measure.caption);
      const data: [number, number, number | null][] = [];
      let min = Infinity;
      let max = -Infinity;
      rows.forEach((r, ri) =>
        hc.forEach((x, ci) => {
          const v = val(r.row, x.index);
          if (v !== null) {
            min = Math.min(min, v);
            max = Math.max(max, v);
          }
          data.push([ci, ri, v]);
        }),
      );
      return {
        option: {
          ...base,
          legend: { show: false },
          tooltip: { trigger: 'item', confine: true, formatter: (p: unknown) => {
            const d = (p as { data: [number, number, number | null] }).data;
            return `${categories[d[1]]} · ${xLabels[d[0]]}<br/><b>${d[2] === null ? '—' : fmt(d[2], hc[d[0]]?.index)}</b>`;
          } },
          grid: { ...grid, bottom: 56 },
          xAxis: { type: 'category', data: xLabels, axisLabel: { color: textColor, rotate: xLabels.length > 8 ? 40 : 0 } },
          yAxis: { type: 'category', data: categories, axisLabel: { color: textColor } },
          visualMap: {
            min: Number.isFinite(min) ? min : 0,
            max: Number.isFinite(max) ? max : 1,
            calculable: true,
            orient: 'horizontal',
            left: 'center',
            bottom: 0,
            inRange: { color: ['#f8696b', '#ffeb84', '#63be7b'] },
            textStyle: { color: textColor },
          },
          series: [{ type: 'heatmap', data, label: { show: opts.dataLabels, formatter: (p: unknown) => {
            const v = (p as { data: [number, number, number | null] }).data[2];
            return v === null ? '' : fmt(v);
          } } }] as EChartsOption['series'],
        },
        resolve: (p) => {
          const d = p.data as [number, number] | undefined;
          return { rowIndex: d ? rows[d[1]]?.index ?? null : null, columnIndex: d ? hc[d[0]]?.index ?? null : null };
        },
      };
    }
    case 'treemap':
    case 'sunburst': {
      const x = cols[0];
      interface Node { name: string; value: number; children?: Node[]; rowIndex?: number }
      const root: Node[] = [];
      rows.forEach((r) => {
        let level = root;
        const v = x ? val(r.row, x.index) ?? 0 : 0;
        r.row.headers.forEach((h, i) => {
          const leaf = i === r.row.headers.length - 1;
          let node = level.find((n) => n.name === h.caption);
          if (!node) {
            node = { name: h.caption || '—', value: 0, children: leaf ? undefined : [] };
            level.push(node);
          }
          node.value += v;
          if (leaf) node.rowIndex = r.index;
          level = node.children ?? [];
        });
      });
      // a box or ring around others is their sum: without one, it gives its name only
      const nodeText = (p: unknown) => {
        const d = (p as { data?: Partial<Node> }).data;
        if (!d?.name) return '';
        return d.rowIndex === undefined && !x?.c.additive ? d.name : `${d.name}: <b>${fmt(d.value ?? 0)}</b>`;
      };
      const series =
        type === 'treemap'
          ? { type: 'treemap', data: root, roam: false, breadcrumb: { show: true }, label: { show: true }, upperLabel: { show: true, height: 20 }, levels: [{ itemStyle: { gapWidth: 2 } }, { itemStyle: { gapWidth: 1 }, colorSaturation: [0.35, 0.6] }] }
          : { type: 'sunburst', data: root, radius: ['12%', '90%'], label: { rotate: 'radial', color: textColor }, itemStyle: { borderColor: dark ? '#161a22' : '#fff' } };
      return {
        option: { ...base, legend: { show: false }, tooltip: { trigger: 'item', confine: true, formatter: nodeText }, series: [series] as EChartsOption['series'] },
        resolve: (p) => ({ rowIndex: (p.data as Node | undefined)?.rowIndex ?? null, columnIndex: x?.index ?? null }),
      };
    }
    case 'boxplot': {
      // One box per outer row member; the samples are the values of everything nested under it
      // (inner row levels and/or column members) for the first measure.
      const firstMeasure = cols[0]?.c.measureIndex ?? 0;
      const mcols = cols.filter((x) => x.c.measureIndex === firstMeasure);
      const groups = new Map<string, number[]>();
      const order: string[] = [];
      rows.forEach((r) => {
        const k = r.row.headers[0]?.caption ?? t('chart.all');
        if (!groups.has(k)) {
          groups.set(k, []);
          order.push(k);
        }
        mcols.forEach((x) => {
          const v = val(r.row, x.index);
          if (v !== null) groups.get(k)!.push(v);
        });
      });
      const q = (xs: number[], p: number) => {
        const i = (xs.length - 1) * p;
        const lo = Math.floor(i);
        return xs[lo] + (xs[Math.min(lo + 1, xs.length - 1)] - xs[lo]) * (i - lo);
      };
      const boxes = order.map((k) => {
        const xs = [...groups.get(k)!].sort((a, b) => a - b);
        return xs.length ? [xs[0], q(xs, 0.25), q(xs, 0.5), q(xs, 0.75), xs[xs.length - 1]] : [0, 0, 0, 0, 0];
      });
      return {
        option: {
          ...base,
          legend: { show: false },
          tooltip: {
            trigger: 'item',
            confine: true,
            formatter: (p: unknown) => {
              const d = (p as { name: string; data: number[] }).data;
              const v = d.slice(-5);
              return `<b>${(p as { name: string }).name}</b><br/>max ${fmt(v[4])}<br/>Q3 ${fmt(v[3])}<br/>median ${fmt(v[2])}<br/>Q1 ${fmt(v[1])}<br/>min ${fmt(v[0])}`;
            },
          },
          grid,
          xAxis: { type: 'category', data: order, axisLabel: { color: textColor } },
          yAxis: { type: 'value', axisLabel: { color: textColor }, scale: true },
          series: [{ type: 'boxplot', data: boxes, itemStyle: { color: palette[0] + '33', borderColor: palette[0] } }] as EChartsOption['series'],
        },
        resolve: (p) => ({ rowIndex: p.dataIndex !== undefined ? rows.find((r) => (r.row.headers[0]?.caption ?? t('chart.all')) === order[p.dataIndex!])?.index ?? null : null, columnIndex: null }),
      };
    }
    case 'pointmap': {
      // places on the rows; latitude, longitude and an optional size from the first three measures (CWBA-794)
      const [lat, lon, size] = cols;
      if (!lat || !lon) return { option: { ...base, title: { text: t('chart.needsLatLong'), left: 'center', top: 'middle', textStyle: { fontSize: 12, color: textColor, fontWeight: 'normal' } } }, resolve: () => ({ rowIndex: null, columnIndex: null }) };
      const points = rows.flatMap((r) => {
        const y = val(r.row, lat.index);
        const x = val(r.row, lon.index);
        if (x === null || y === null || Math.abs(y) > 90 || Math.abs(x) > 180) return [];
        return [{ name: label(r.row), value: [x, y, size ? val(r.row, size.index) ?? 0 : 1], rowIndex: r.index }];
      });
      const sizes = points.map((p) => p.value[2] as number);
      const big = Math.max(1, ...sizes.map(Math.abs));
      return {
        option: {
          ...base,
          legend: { show: false },
          geo: { map: 'world', roam: true, itemStyle: { areaColor: dark ? '#232850' : '#f1f3f9', borderColor: dark ? '#3a4072' : '#c9cfe0' }, emphasis: { disabled: true } },
          tooltip: { trigger: 'item', confine: true, formatter: (p: unknown) => {
            const q = p as { name: string; value: number[] };
            return size ? `${q.name}<br/><b>${fmt(q.value[2], size.index)}</b>` : q.name;
          } },
          series: [{ type: 'scatter', coordinateSystem: 'geo', data: points, symbolSize: (v: number[]) => (size ? 6 + 24 * Math.sqrt(Math.abs(v[2]) / big) : 8), itemStyle: { color: palette[0], opacity: 0.8 } }] as EChartsOption['series'],
        },
        resolve: (p) => ({ rowIndex: (p.data as { rowIndex?: number } | undefined)?.rowIndex ?? null, columnIndex: size?.index ?? null }),
      };
    }
    case 'regionmap':
    case 'geomap':
    case 'usmap': {
      // Regions come from the innermost row level; the matching ensure*Map() must have run.
      const country = (opts.mapCountry ?? '').toUpperCase();
      if (type === 'regionmap' && !country) return { option: { ...base, title: { text: t('chart.chooseCountry'), left: 'center', top: 'middle', textStyle: { fontSize: 12, color: textColor, fontWeight: 'normal' } } }, resolve: () => ({ rowIndex: null, columnIndex: null }) };
      const mapId = type === 'usmap' ? 'us-states' : type === 'regionmap' ? regionMapId(country) : 'world';
      const toName = type === 'usmap' ? toUsStateName : type === 'regionmap' ? (c: string) => toRegionName(c, country) : toMapName;
      const x = cols[0];
      const byName = new Map<string, { value: number; rowIndex: number; label: string }>();
      rows.forEach((r) => {
        const cap = r.row.headers[r.row.headers.length - 1]?.caption ?? '';
        const v = x ? val(r.row, x.index) : null;
        if (!cap || v === null) return;
        const name = toName(cap);
        const cur = byName.get(name);
        byName.set(name, { value: (cur?.value ?? 0) + v, rowIndex: cur?.rowIndex ?? r.index, label: cur ? `${cur.label}, ${cap}` : cap });
      });
      const known = new Set(type === 'regionmap' ? getRegionNames(country) : getMapNames(mapId as 'world' | 'us-states'));
      const isBlank = (n: string) => n === '#null' || n === '#NULL' || n === '';
      const unmatched = [...byName.keys()].filter((n) => known.size && !known.has(n)).map((n) => (isBlank(n) ? '(blank)' : n));
      // Colour scale from regions that are actually drawn, so a big "(blank)" bucket can't wash them out.
      const data = [...byName.entries()].filter(([name]) => !known.size || known.has(name)).map(([name, d]) => ({ name, value: d.value, rowIndex: d.rowIndex }));
      const vals = data.map((d) => d.value);
      return {
        option: {
          ...base,
          legend: { show: false },
          title: unmatched.length ? { text: t('chart.notOnMap', { names: `${unmatched.slice(0, 6).join(', ')}${unmatched.length > 6 ? '…' : ''}` }), left: 'center', bottom: 0, textStyle: { fontSize: 12, color: textColor, fontWeight: 'normal' } } : undefined,
          tooltip: { trigger: 'item', confine: true, formatter: (p: unknown) => {
            const q = p as { name: string; value: number };
            return Number.isFinite(q.value) ? `${q.name}<br/><b>${fmt(q.value)}</b>` : q.name;
          } },
          visualMap: { min: Math.min(0, ...vals), max: Math.max(1, ...vals), left: 8, bottom: 24, calculable: true, inRange: { color: dark ? ['#1f2e4a', '#7c93ff'] : ['#e8ecff', '#3451d1'] }, textStyle: { color: textColor } },
          series: [{ type: 'map', map: mapId, roam: true, showLegendSymbol: false, ...(type === 'usmap' ? { center: [-96, 38.5], zoom: 4.2 } : {}), data, emphasis: { label: { show: false } }, itemStyle: { areaColor: dark ? '#232850' : '#f1f3f9', borderColor: dark ? '#3a4072' : '#c9cfe0' } }] as EChartsOption['series'],
        },
        resolve: (p) => ({ rowIndex: (p.data as { rowIndex?: number } | undefined)?.rowIndex ?? null, columnIndex: x?.index ?? null }),
      };
    }
    case 'radar': {
      const maxv = Math.max(1, ...rows.flatMap((r) => cols.map((x) => val(r.row, x.index) ?? 0)));
      return {
        option: {
          ...base,
          radar: { indicator: categories.map((c) => ({ name: c, max: maxv })), axisName: { color: textColor } },
          series: [
            {
              type: 'radar',
              data: cols.map((x) => ({ name: seriesName(x.c), value: rows.map((r) => val(r.row, x.index) ?? 0), areaStyle: { opacity: 0.15 } })),
            },
          ] as EChartsOption['series'],
        },
        resolve: (p) => ({ rowIndex: null, columnIndex: p.dataIndex !== undefined ? cols[p.dataIndex]?.index ?? null : null }),
      };
    }
    case 'gauge': {
      const x = cols[0];
      const total = rows.reduce((a, r) => a + (x ? val(r.row, x.index) ?? 0 : 0), 0);
      const valueOf = (r: (typeof rows)[number]) => (x ? val(r.row, x.index) ?? 0 : 0);
      // CWBA-859: the row the gauge shows is the largest, so that is the one the label names (the first on a tie)
      const top = rows.reduce<(typeof rows)[number] | undefined>((best, r) => (best === undefined || valueOf(r) > valueOf(best) ? r : best), undefined);
      const maxv = top ? valueOf(top) : 0;
      const target = rows.length > 1 ? total : maxv;
      const shown = rows.length > 1 ? maxv : total;
      return {
        option: {
          ...base,
          series: [
            {
              type: 'gauge',
              max: target > 0 ? Math.ceil(target) : 100,
              progress: { show: true, width: 14 },
              axisLine: { lineStyle: { width: 14 } },
              axisLabel: { color: textColor, formatter: (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(0)}K` : String(v)) },
              detail: { valueAnimation: true, color: textColor, formatter: (v: number) => fmt(v), fontSize: 20 },
              title: { color: textColor },
              data: [{ value: shown, name: rows.length > 1 ? t('chart.topOfTotal', { label: label(top?.row ?? ({} as PivotRow)) }) : x ? seriesName(x.c) : '' }],
            },
          ] as EChartsOption['series'],
        },
        resolve: () => ({ rowIndex: null, columnIndex: x?.index ?? null }),
      };
    }
    default:
      return { option: base, resolve: () => ({ rowIndex: null, columnIndex: null }) };
  }
}

