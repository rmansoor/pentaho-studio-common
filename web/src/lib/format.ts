/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { CondFormat, MetaModel, NumberFormat, ReportSpec } from './types';
import { analysisTexts } from '../i18n/analysis';
import { sharedTexts } from '../i18n/shared';
import { currentLocale } from './i18n';

const SCALE: Record<string, [number, string]> = { none: [1, ''], K: [1e3, 'K'], M: [1e6, 'M'], B: [1e9, 'B'] };

export function formatNumber(v: number | null | undefined, f?: NumberFormat, fallback?: string | null): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  if (!f || f.category === 'default') {
    if (fallback) return fallback;
    // CWBA-1463: the language the person chose (its locale), not the browser's
    return Number.isInteger(v)
      ? v.toLocaleString(currentLocale())
      : v.toLocaleString(currentLocale(), { maximumFractionDigits: 2, minimumFractionDigits: 0 });
  }
  const [div, suffix] = SCALE[f.scale ?? 'none'] ?? SCALE.none;
  const d = Math.min(10, Math.max(0, f.decimals ?? 0));
  const most = Math.min(10, Math.max(d, f.maxDecimals ?? d));
  const useGrouping = f.grouping !== false;
  if (f.category === 'percent') {
    return (v * 100).toLocaleString(currentLocale(), { minimumFractionDigits: d, maximumFractionDigits: most, useGrouping }) + '%';
  }
  const s = (v / div).toLocaleString(currentLocale(), { minimumFractionDigits: d, maximumFractionDigits: most, useGrouping }) + suffix;
  if (f.category === 'currency') {
    const sym = f.currencySymbol ?? '$';
    return v < 0 ? `-${sym}${s.replace('-', '')}` : `${sym}${s}`;
  }
  return s;
}

/**
 * CWBA-1040: a metadata model column's number mask as a NumberFormat: "$#,##0.00" -> currency with 2 decimals, "0.0%"
 * -> percent with 1, "#,##0" -> a whole number, "#,###.##" -> up to 2 decimals. Undefined without a mask, or for one
 * that isn't a number pattern (dates); then the default applies (whole numbers as they are, others up to 2 decimals).
 * CWBA-1051: a whole-number mask without a thousands separator ("0", "#", "#0") shows the number as it is, without
 * one, as printed output does: ids, codes and years. Decimal masks without one ("0.00") keep the grouping.
 */
export function maskFormat(mask?: string | null): NumberFormat | undefined {
  const positive = (mask ?? '').split(';')[0]!.trim();
  if (!positive || !/[#0]/.test(positive) || /[yMdHhmsa]/.test(positive.replace(/'[^']*'/g, ''))) return undefined;
  const fraction = positive.split('.')[1]?.match(/^[0#]+/)?.[0] ?? '';
  const decimals = fraction.match(/^0*/)![0].length;
  const optional = fraction.length > decimals ? { maxDecimals: fraction.length } : {};
  if (positive.includes('%')) return { category: 'percent', decimals, ...optional };
  const cur = positive.match(/[$€£¥]/)?.[0];
  if (cur) return { category: 'currency', decimals, ...optional, currencySymbol: cur };
  const asIs = !positive.includes(',') && !positive.includes('.') && /^[#0]+$/.test(positive) ? { grouping: false } : {};
  return { category: 'number', decimals, ...optional, ...asIs };
}

/** CWBA-1040: the default number format of a model's field: its mask's, for numbers; undefined otherwise. */
export function modelFormat(column: { dataType?: string; mask?: string | null } | undefined): NumberFormat | undefined {
  return column && column.dataType === 'NUMERIC' ? maskFormat(column.mask) : undefined;
}

/**
 * CWBA-1040: the report as shown: a number column without a format of its own takes its model field's mask, so a
 * dataset's numbers read the same in Quick, dashboards and analyses. An author's own format always wins; nothing is
 * stored.
 */
export function withModelFormats(spec: ReportSpec, model: MetaModel | null | undefined): ReportSpec {
  if (!model) return spec;
  const fields = new Map(model.categories.flatMap((c) => c.columns.map((f) => [f.id, f] as const)));
  let changed = false;
  const columns = spec.columns.map((c) => {
    if (c.format || c.calc) return c;
    const f = modelFormat(fields.get(c.column));
    if (!f) return c;
    changed = true;
    return { ...c, format: f };
  });
  return changed ? { ...spec, columns } : spec;
}

/** Guesses a NumberFormat from a server-formatted sample like "$1,234.50" or "12.3%". */
export function inferFormat(sample: string | null | undefined): NumberFormat | undefined {
  if (!sample) return undefined;
  const dec = (sample.match(/\.(\d+)/)?.[1] ?? '').length;
  if (/%\s*$/.test(sample)) return { category: 'percent', decimals: dec };
  const cur = sample.match(/^-?\s*([$€£¥])/);
  if (cur) return { category: 'currency', decimals: dec, currencySymbol: cur[1] };
  return { category: 'number', decimals: dec };
}

export function formatValue(v: unknown, dataType?: string, f?: NumberFormat & { date?: string }): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return formatNumber(v, f);
  if (typeof v === 'boolean') return sharedTexts(v ? 'value.yes' : 'value.no');
  const s = String(v);
  if (dataType === 'DATE' && /^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      if (f?.date === 'iso') return s.substring(0, 10);
      // a date alone ("2026-03-05") is read as UTC midnight: shown in UTC so it stays that day everywhere
      const zone = s.length === 10 ? { timeZone: 'UTC' } : {};
      if (f?.date === 'long') return d.toLocaleDateString(currentLocale(), { dateStyle: 'long', ...zone });
      return d.toLocaleDateString(currentLocale(), zone);
    }
  }
  return s;
}

// ---------- conditional formatting ----------
const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
function mix(c1: number[], c2: number[], t: number) {
  return `rgb(${lerp(c1[0], c2[0], t)}, ${lerp(c1[1], c2[1], t)}, ${lerp(c1[2], c2[2], t)})`;
}
const GREEN = [99, 190, 123];
const YELLOW = [255, 235, 132];
const RED = [248, 105, 107];
const BLUE = [90, 138, 198];

export interface CondStyle {
  background?: string;
  bar?: { color: string; pct: number };
  arrow?: 'up' | 'down' | 'flat';
  arrowColor?: string;
}

export function conditionalStyle(kind: CondFormat | undefined, v: number | null, min: number, max: number): CondStyle {
  if (!kind || kind === 'none' || v === null) return {};
  const t = max === min ? 0.5 : (v - min) / (max - min);
  const three = (lo: number[], mid: number[], hi: number[]) =>
    t < 0.5 ? mix(lo, mid, t * 2) : mix(mid, hi, (t - 0.5) * 2);
  switch (kind) {
    case 'scale-gyr':
      return { background: three(GREEN, YELLOW, RED) };
    case 'scale-ryg':
      return { background: three(RED, YELLOW, GREEN) };
    case 'scale-byr':
      return { background: three(BLUE, YELLOW, RED) };
    case 'scale-ryb':
      return { background: three(RED, YELLOW, BLUE) };
    case 'bar-red':
    case 'bar-green':
    case 'bar-blue': {
      const color = kind === 'bar-red' ? '#f2a7a7' : kind === 'bar-green' ? '#a8dbb5' : '#a9c4ea';
      const lo = Math.min(0, min);
      const pct = max === lo ? 0 : Math.max(0, Math.min(100, ((v - lo) / (max - lo)) * 100));
      return { bar: { color, pct } };
    }
    case 'arrow-gr':
    case 'arrow-rg': {
      const arrow = v > 0 ? 'up' : v < 0 ? 'down' : 'flat';
      const good = kind === 'arrow-gr' ? arrow === 'up' : arrow === 'down';
      return { arrow, arrowColor: arrow === 'flat' ? '#888' : good ? '#2e9d57' : '#d14343' };
    }
  }
  return {};
}

/** Names of the conditional formats, in the user's language (CWBA-54); the keys, which files save, stay the same. */
export const COND_LABELS: Record<CondFormat, string> = {} as Record<CondFormat, string>;
for (const k of Object.keys(analysisTexts.en.conditional) as CondFormat[])
  Object.defineProperty(COND_LABELS, k, { enumerable: true, get: () => analysisTexts(`conditional.${k}`) });

/** The text colour for Mondrian's style=… (CWBA-476): the theme's red, green and yellow, else a plain CSS colour. */
export function styleColor(style: string | null | undefined): string | undefined {
  const s = plainColor(style);
  if (s === 'red') return 'var(--color-danger-fg)';
  if (s === 'green') return 'var(--color-success-fg)';
  if (s === 'yellow' || s === 'orange') return 'var(--color-warning-fg)';
  return s;
}

/** A style that is nothing but a color, in lower case. */
export function plainColor(style: string | null | undefined): string | undefined {
  const s = style?.trim().toLowerCase();
  return s && /^(#[0-9a-f]{3,8}|[a-z]+)$/.test(s) ? s : undefined;
}
