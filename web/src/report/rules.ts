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

/** Effects for every data cell: key `${lineIndex}:${columnIndex}`. */
export function evaluateRules(spec: ReportSpec, lines: ReportLine[]): Map<string, RuleEffect> {
  const out = new Map<string, RuleEffect>();
  const ruled = spec.columns.map((c, ci) => ({ c, ci })).filter(({ c }) => c.rules?.length);
  if (!ruled.length) return out;
  let level = 0;
  spec.groups.forEach((g, i) => { if (g.showSummary) level = i + 1; });
  // group key of every data line
  const path: string[] = [];
  const keyOf = new Map<number, string>();
  lines.forEach((l, i) => {
    if (l.kind === 'group-head') { path[l.depth] = l.label ?? ''; path.length = l.depth + 1; }
    else if (l.kind === 'data') keyOf.set(i, path.slice(0, level).join('\u0001'));
  });
  for (const { c, ci } of ruled) {
    const byGroup = new Map<string, number[]>();
    keyOf.forEach((k, i) => { const v = lines[i].values[ci]; if (typeof v === 'number') byGroup.set(k, [...(byGroup.get(k) ?? []), v]); });
    const stats = new Map([...byGroup].map(([k, vs]) => [k, { min: Math.min(...vs), max: Math.max(...vs), vs }]));
    keyOf.forEach((k, i) => {
      const v = lines[i].values[ci];
      if (typeof v !== 'number') return;
      const st = stats.get(k)!;
      const ratio = st.max === st.min ? 0.5 : (v - st.min) / (st.max - st.min);
      const e: RuleEffect = {};
      const set = <K extends keyof RuleEffect>(key: K, val: RuleEffect[K] | undefined) => { if (val !== undefined && e[key] === undefined) e[key] = val; };
      let scaleBg: string | undefined;
      for (const r of c.rules!) {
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
      out.set(`${i}:${ci}`, e);
    });
  }
  return out;
}
