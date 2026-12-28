/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { analysisTexts as t } from '../i18n/analysis';
import type { OlapFilter } from '../lib/types';

/** The first three of a list, then "+n" for the rest. */
const firstThree = (xs: string[]) => `${xs.slice(0, 3).join(', ')}${xs.length > 3 ? ` +${xs.length - 3}` : ''}`;

/** One-line text for an analysis filter (filter chips, PDF subtitles, schedule summaries), in the user's language. */
export function describeFilter(f: OlapFilter, measureCaption: (u: string) => string): string {
  switch (f.kind) {
    case 'members':
      return t(f.mode === 'include' ? 'filter.is' : 'filter.isNot', { caption: f.caption, values: firstThree(f.members.map((m) => m.c)) });
    case 'captions':
      return t(f.mode === 'include' ? 'filter.is' : 'filter.isNot', { caption: f.caption, values: firstThree(f.captions) });
    case 'contains':
      return t(f.negate ? 'filter.excludes' : 'filter.contains', { caption: f.caption, text: f.text });
    case 'topN':
      return t(f.mode === 'top' ? 'filter.top' : 'filter.bottom', { count: String(f.count), caption: f.caption, measure: measureCaption(f.measure) });
    case 'lastN':
      return t(f.from === 'last' ? 'filter.last' : 'filter.first', { count: String(f.count), caption: f.caption });
    case 'relativeDate': {
      const key = f.includeCurrent ? (f.asOf ? 'filter.relativeAsOf' : 'filter.relative') : f.asOf ? 'filter.relativeBeforeCurrentAsOf' : 'filter.relativeBeforeCurrent';
      return t(key, { caption: f.caption, count: String(f.count), date: f.asOf });
    }
    case 'measure': {
      const sym: Record<string, string> = { GT: '>', GTE: '≥', LT: '<', LTE: '≤', EQ: '=', NEQ: '≠' };
      return f.op === 'BETWEEN'
        ? t('filter.measureBetween', { caption: f.caption, measure: measureCaption(f.measure), from: String(f.values[0]), to: String(f.values[1]) })
        : t('filter.measure', { caption: f.caption, measure: measureCaption(f.measure), op: sym[f.op], value: String(f.values[0]) });
    }
  }
}

/** A chart's data as a screen reader is told it: one label per category, and the series (CWBA-167). */
export interface ChartDescriptionInput {
  /** The chart type's name, e.g. "Column chart". */
  type: string;
  title: string;
  labels: string[];
  series: { name: string; values: (number | null)[]; formatted: (string | null)[] }[];
  /** Line and area charts read as a trend: first and last value are told too. */
  trend?: boolean;
}

/**
 * The text a screen reader gets for a chart (CWBA-167), since the drawing itself says nothing: what it is, how many
 * values, the highest and the lowest of the first series, the first and the last for a trend, and the other series'
 * names. Values are written as the chart formats them.
 */
export function describeChart(c: ChartDescriptionInput): string {
  const parts = [t('describe.chart', { type: c.type, title: c.title })];
  const first = c.series[0];
  const points = first ? first.values.map((v, i) => ({ v, label: c.labels[i] ?? '', text: first.formatted[i] ?? (v === null ? '' : String(v)) })).filter((p) => p.v !== null) : [];
  if (!points.length) return [...parts, t('describe.empty')].join(' ');
  parts.push(t('describe.values', { count: points.length, measure: first.name || c.title }));
  if (points.length > 1) {
    const top = points.reduce((a, b) => (b.v! > a.v! ? b : a));
    const bottom = points.reduce((a, b) => (b.v! < a.v! ? b : a));
    parts.push(t('describe.range', { top: top.label, topValue: top.text, bottom: bottom.label, bottomValue: bottom.text }));
    if (c.trend) {
      const [a, z] = [points[0], points[points.length - 1]];
      parts.push(t('describe.trend', { first: a.label, firstValue: a.text, last: z.label, lastValue: z.text }));
    }
  } else {
    parts.push(t('describe.one', { label: points[0].label, value: points[0].text }));
  }
  if (c.series.length > 1) parts.push(t('describe.series', { count: c.series.length, names: firstThree(c.series.map((s) => s.name)) }));
  return parts.join(' ');
}
