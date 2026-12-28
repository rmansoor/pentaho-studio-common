/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { CondRule, ReportSpec } from '../lib/types';
import type { ReportLine } from './reportModel';

/**
 * Client-side preview of conditional formatting (CWBA-95) for the live report table. Same semantics as the engine
 * (ConditionalFormats in studio-reporting): per style property the first matching rule wins; ranks, colour scales and
 * icons are evaluated per group (the innermost group that shows summaries, else the whole report).
 */
export interface RuleEffect {
  color?: string;
  background?: string;
  bold?: boolean;
  italic?: boolean;
  icon?: string;
  /** A data bar: its length (0..1) and colour. */
  bar?: { length: number; color: string };
}

const STEPS = 5;
const ICONS = ['▲', '►', '▼'];
const ICON_COLORS = ['#2e7d32', '#b26a00', '#c62828'];

export function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((x, i) => Math.round(x + (pb[i] - x) * t).toString(16).padStart(2, '0')).join('');
}

/** The Nth largest (top) or smallest (bottom) value; N% is a share of the rows, at least one. */
export function threshold(values: number[], top: boolean, n: number, percent: boolean): number {
  const sorted = [...values].sort((a, b) => (top ? b - a : a - b));
  const k = percent ? Math.max(1, Math.ceil((sorted.length * n) / 100)) : Math.min(sorted.length, Math.max(1, Math.round(n)));
  return sorted[k - 1];
}

function valueMatch(r: CondRule, v: number): boolean {
  const [a, b] = r.values ?? [];
  if (a === undefined) return false;
  switch (r.op ?? 'GT') {
    case 'GT': return v > a;
    case 'GTE': return v >= a;
    case 'LT': return v < a;
    case 'LTE': return v <= a;
    case 'EQ': return v === a;
    case 'NEQ': return v !== a;
    case 'BETWEEN': return b !== undefined && v >= a && v <= b;
  }
}

/** The effects of a column's rules on values that are compared with each other (a group's, or the whole report's). */
export function ruleEffects(rules: CondRule[], values: unknown[]): RuleEffect[] {
  const vs = values.filter((v): v is number => typeof v === 'number');
  const st = { min: Math.min(...vs), max: Math.max(...vs), vs };
  return values.map((v) => {
    if (typeof v !== 'number') return {};
    const ratio = st.max === st.min ? 0.5 : (v - st.min) / (st.max - st.min);
    const e: RuleEffect = {};
    const set = <K extends keyof RuleEffect>(key: K, val: RuleEffect[K] | undefined) => { if (val !== undefined && e[key] === undefined) e[key] = val; };
    let scaleBg: string | undefined;
    for (const r of rules) {
      if (r.kind === 'value' || r.kind === 'rank') {
        const hit = r.kind === 'value' ? valueMatch(r, v)
          : (() => { const rk = r.rank ?? { dir: 'top', n: 10, percent: true }; const t = threshold(st.vs, rk.dir !== 'bottom', rk.n, rk.percent); return rk.dir === 'bottom' ? v <= t : v >= t; })();
        if (hit) { set('color', r.style?.color); set('background', r.style?.background); set('bold', r.style?.bold || undefined); set('italic', r.style?.italic || undefined); }
      } else if (r.kind === 'scale' && !scaleBg) {
        const s = r.scale ?? { low: '#fde0dc', high: '#c8e6c9' };
        const step = Math.min(STEPS - 1, Math.floor(ratio * STEPS));
        scaleBg = step === STEPS - 1 ? s.high : mix(s.low, s.high, step / (STEPS - 1));
      } else if (r.kind === 'bar' && !e.bar) {
        // at least a sliver, so the smallest value still shows a bar
        e.bar = { length: Math.max(0.04, st.max > 0 && st.min >= 0 ? v / st.max : ratio), color: r.bar?.color ?? '#9ecae1' };
      } else if (r.kind === 'icons' && !e.icon) {
        const idx = ratio >= 2 / 3 ? 0 : ratio <= 1 / 3 ? 2 : 1;
        e.icon = ICONS[idx];
        set('color', ICON_COLORS[idx]);
      }
    }
    set('background', scaleBg);
    return e;
  });
}

/** How many of the report's groups a value is compared within: up to the innermost that shows totals; 0 for the whole report. */
export function ruleLevel(spec: ReportSpec): number {
  let level = 0;
  spec.groups.forEach((g, i) => { if (g.showSummary) level = i + 1; });
  return level;
}

/** The report's data lines by the group their values are compared within. */
export function ruleGroups(spec: ReportSpec, lines: ReportLine[]): number[][] {
  const level = ruleLevel(spec);
  const path: string[] = [];
  const out = new Map<string, number[]>();
  lines.forEach((l, i) => {
    if (l.kind === 'group-head') { path[l.depth] = l.label ?? ''; path.length = l.depth + 1; }
    else if (l.kind === 'data') {
      const k = path.slice(0, level).join('\u0001');
      if (!out.has(k)) out.set(k, []);
      out.get(k)!.push(i);
    }
  });
  return [...out.values()];
}

/** Effects for every data cell: key `${lineIndex}:${columnIndex}`. */
export function evaluateRules(spec: ReportSpec, lines: ReportLine[]): Map<string, RuleEffect> {
  const out = new Map<string, RuleEffect>();
  const ruled = spec.columns.map((c, ci) => ({ c, ci })).filter(({ c }) => c.rules?.length);
  if (!ruled.length) return out;
  const groups = ruleGroups(spec, lines);
  for (const { c, ci } of ruled) {
    for (const g of groups) {
      ruleEffects(c.rules!, g.map((i) => lines[i].values[ci])).forEach((e, k) => { if (typeof lines[g[k]].values[ci] === 'number') out.set(`${g[k]}:${ci}`, e); });
    }
  }
  return out;
}
