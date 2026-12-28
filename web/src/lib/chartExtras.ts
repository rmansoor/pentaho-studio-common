/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { EChartsOption } from 'echarts';
import { analysisTexts as t } from '../i18n/analysis';
import { forecast } from './forecast';
import type { ChartType } from './types';

/*
 * What a chart can carry on top of its data (CWBA-168): a forecast with its band, reference lines and bands (targets),
 * and markers for events on the time axis. Drawn by adding to the chart's ECharts option, so every chart built by
 * buildChart gets them without changes of its own.
 */

export interface ChartExtras {
  /** The next `periods` periods of the first series, with an approximate 95% band; `season` periods per cycle. */
  forecast?: { periods: number; season?: number };
  /** A line at `value`, or a band from `value` to `to`, on the value axis. */
  references?: { label: string; value: number; to?: number; color?: string }[];
  /** A marker at a category (a period) on the category axis, e.g. "Price change" at "2026-03". */
  events?: { at: string; label: string }[];
}

const VERTICAL = new Set<ChartType>(['column', 'stackedColumn', 'pctColumn', 'line', 'area', 'stackedArea', 'combo']);
const HORIZONTAL = new Set<ChartType>(['bar', 'stackedBar', 'pctBar']);
/** Charts a forecast is drawn on: one series continued along the category axis. */
const FORECASTS = new Set<ChartType>(['column', 'line', 'area', 'combo']);

/** Whether a chart type takes extras at all (a value axis and a category axis). */
export const takesExtras = (type: ChartType) => VERTICAL.has(type) || HORIZONTAL.has(type);
export const takesForecast = (type: ChartType) => FORECASTS.has(type);

type Series = { name?: string; type?: string; data?: unknown[]; markLine?: unknown; markArea?: unknown; [k: string]: unknown };
type Axis = { type?: string; data?: unknown[]; [k: string]: unknown };

const first = <T,>(x: T | T[] | undefined): T | undefined => (Array.isArray(x) ? x[0] : x);
const num = (v: unknown) => (typeof v === 'number' ? v : v && typeof v === 'object' && 'value' in v && typeof (v as { value: unknown }).value === 'number' ? (v as { value: number }).value : null);

/** The option with the extras drawn in; the same option when there are none or the chart type takes none. */
export function withExtras(option: EChartsOption, type: ChartType, extras: ChartExtras | undefined, palette: string[]): EChartsOption {
  if (!extras || !takesExtras(type)) return option;
  const horizontal = HORIZONTAL.has(type);
  const series = ((Array.isArray(option.series) ? option.series : option.series ? [option.series] : []) as Series[]).map((s) => ({ ...s }));
  if (!series.length) return option;
  const catKey = horizontal ? 'yAxis' : 'xAxis';
  const valKey = horizontal ? 'xAxis' : 'yAxis';
  const catAxis = first(option[catKey] as Axis | Axis[] | undefined);
  let categories = (catAxis?.data ?? []) as unknown[];
  const out: EChartsOption = { ...option };

  const lines: unknown[] = [];
  const areas: unknown[] = [];
  for (const r of extras.references ?? []) {
    if (!Number.isFinite(r.value)) continue;
    const color = r.color ?? '#b42318';
    if (r.to !== undefined && Number.isFinite(r.to)) {
      areas.push([
        { name: r.label, [valKey]: Math.min(r.value, r.to), itemStyle: { color, opacity: 0.12 }, label: { color, position: horizontal ? 'insideTop' : 'insideTopLeft' } },
        { [valKey]: Math.max(r.value, r.to) },
      ]);
    } else {
      lines.push({ name: r.label, [valKey]: r.value, lineStyle: { color, type: 'dashed', width: 2 }, label: { formatter: r.label, color, position: horizontal ? 'end' : 'insideEndTop' } });
    }
  }
  for (const e of extras.events ?? []) {
    if (!categories.some((c) => String(c) === e.at)) continue;
    lines.push({ name: e.label, [catKey]: e.at, lineStyle: { color: '#6b7280', type: 'dotted', width: 1.5 }, label: { formatter: e.label, color: '#4b5563', position: horizontal ? 'insideEndTop' : 'insideEndTop', rotate: horizontal ? 0 : 90 } });
  }

  // forecast: the first series continued, dashed, inside its band; the category axis gets the future periods
  const fc = extras.forecast;
  if (fc && fc.periods > 0 && FORECASTS.has(type) && !horizontal) {
    const s0 = series[0];
    const values = (s0.data ?? []).map(num);
    const f = forecast(values, Math.min(36, Math.round(fc.periods)), fc.season);
    if (f) {
      const n = values.length;
      const future = f.mean.map((_, i) => t('chart.forecastStep', { n: i + 1 }));
      categories = [...categories.slice(0, n), ...future];
      const axes = Array.isArray(option[catKey]) ? (option[catKey] as Axis[]) : [option[catKey] as Axis];
      const nextAxes = axes.map((a, i) => (i === 0 ? { ...a, data: categories } : a));
      (out as Record<string, unknown>)[catKey] = Array.isArray(option[catKey]) ? nextAxes : nextAxes[0];
      const pad = <T,>(xs: T[]) => [...new Array(n).fill(null), ...xs];
      const color = palette[0] ?? '#3451d1';
      const name = t('chart.forecastOf', { name: s0.name ?? '' });
      series.push(
        { id: '__band-low', name: `${name} · ${t('chart.forecastLow')}`, type: 'line', data: pad(f.lower), stack: '__band', lineStyle: { opacity: 0 }, symbol: 'none', silent: true, tooltip: { show: false }, legendHoverLink: false, z: 1 },
        {
          id: '__band',
          name: `${name} · ${t('chart.forecastBand')}`,
          type: 'line',
          data: pad(f.upper.map((u, i) => u - f.lower[i])),
          stack: '__band',
          lineStyle: { opacity: 0 },
          areaStyle: { color, opacity: 0.15 },
          symbol: 'none',
          silent: true,
          tooltip: { show: false },
          z: 1,
        },
        { name, type: 'line', data: [...new Array(n - 1).fill(null), values[n - 1], ...f.mean], lineStyle: { type: 'dashed', width: 2, color }, itemStyle: { color }, symbol: 'circle', symbolSize: 4, z: 3 },
      );
      // the band's series stay out of the legend: only the forecast is listed
      const legend = first(option.legend as Record<string, unknown> | Record<string, unknown>[] | undefined);
      if (legend && legend.show !== false) {
        const names = series.filter((s) => !String(s.id ?? '').startsWith('__band')).map((s) => String(s.name ?? ''));
        out.legend = { ...legend, data: names };
      }
    }
  }

  if (lines.length || areas.length) {
    series[0] = {
      ...series[0],
      ...(lines.length ? { markLine: { symbol: 'none', silent: false, data: lines, emphasis: { disabled: true } } } : {}),
      ...(areas.length ? { markArea: { silent: false, data: areas } } : {}),
    };
  }
  // the value axis reaches every reference, so a target above the data is still seen
  const refs = (extras.references ?? []).flatMap((r) => [r.value, r.to]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (refs.length) {
    const hi = Math.max(...refs);
    const lo = Math.min(...refs);
    const stretch = (a: Axis) => ({ ...a, max: (e: { max: number }) => Math.max(e.max, hi), min: (e: { min: number }) => Math.min(e.min, lo, 0) });
    const v = option[valKey] as Axis | Axis[] | undefined;
    if (v) (out as Record<string, unknown>)[valKey] = Array.isArray(v) ? v.map((a, i) => (i === 0 ? stretch(a) : a)) : stretch(v);
  }
  out.series = series as EChartsOption['series'];
  return out;
}
