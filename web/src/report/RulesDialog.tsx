import { ArrowDown, ArrowUp, Bold, Italic, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, IconButton, Modal, inputCls } from '../components/ui';
import { uid } from '../lib/history';
import type { CondRule } from '../lib/types';
import { ruleEffects } from './rules';

const OPS: { value: NonNullable<CondRule['op']>; label: string }[] = [
  { value: 'GT', label: 'greater than' }, { value: 'GTE', label: 'at least' }, { value: 'LT', label: 'less than' }, { value: 'LTE', label: 'at most' },
  { value: 'EQ', label: 'equal to' }, { value: 'NEQ', label: 'not equal to' }, { value: 'BETWEEN', label: 'between' },
];
const SHORT: Record<NonNullable<CondRule['op']>, string> = { GT: 'above', GTE: 'at least', LT: 'below', LTE: 'at most', EQ: 'equal to', NEQ: 'not', BETWEEN: 'between' };
const KINDS: { value: CondRule['kind']; label: string }[] = [
  { value: 'value', label: 'Value is' }, { value: 'rank', label: 'Top / bottom' }, { value: 'scale', label: 'Color scale' }, { value: 'icons', label: 'Arrows' },
];

/** Starting point for each kind of rule. */
export function newRule(kind: CondRule['kind']): CondRule {
  switch (kind) {
    case 'rank': return { id: uid('r'), kind, rank: { dir: 'top', n: 10, percent: true }, style: { bold: true } };
    case 'scale': return { id: uid('r'), kind, scale: { low: '#fde0dc', high: '#c8e6c9' } };
    case 'icons': return { id: uid('r'), kind, icons: 'arrows' };
    default: return { id: uid('r'), kind: 'value', op: 'LT', values: [0], style: { color: '#c62828' } };
  }
}
const STARTS: { label: string; kind: CondRule['kind'] }[] = [
  { label: 'Negatives in red', kind: 'value' }, { label: 'Top 10% bold', kind: 'rank' }, { label: 'Color scale', kind: 'scale' }, { label: 'Arrows', kind: 'icons' },
];

/** "2 rules: below 28, top 3": what a column's setting says. */
export function rulesSummary(rules: CondRule[] | undefined): string {
  if (!rules?.length) return 'None';
  const one = (r: CondRule) => r.kind === 'value' ? `${SHORT[r.op ?? 'GT']} ${(r.values ?? []).join(' and ')}`
    : r.kind === 'rank' ? `${r.rank?.dir ?? 'top'} ${r.rank?.n ?? 10}${r.rank?.percent ? '%' : ''}`
      : r.kind === 'scale' ? 'color scale' : r.kind === 'icons' ? 'arrows' : 'data bar';
  return `${rules.length} ${rules.length === 1 ? 'rule' : 'rules'}: ${rules.map(one).join(', ')}`;
}

/** Why a rule can't be used yet. */
export function ruleProblem(r: CondRule): string | null {
  if (r.kind === 'value') {
    const v = r.values ?? [];
    if (!v.length || v.some((x) => !Number.isFinite(x)) || (r.op === 'BETWEEN' && v.length < 2)) return 'Enter a number.';
    if (r.op === 'BETWEEN' && v[0] > v[1]) return 'The first number must be the smaller one.';
  }
  if (r.kind === 'rank' && !(Number.isInteger(r.rank?.n) && r.rank!.n >= 1 && (!r.rank!.percent || r.rank!.n <= 100))) return r.rank?.percent ? 'Enter a whole number from 1 to 100.' : 'Enter a whole number, at least 1.';
  return null;
}

/** Rows to try the rules on: those that are compared with each other, in the scope that is chosen. */
export interface RuleSample {
  rows: { label: string; value: number | null; text: string }[];
  /** Which rows they are. */
  note?: string;
}
const SHOWN = 8;
/** The server compiles no more for one column (ConditionalFormats.MAX_RULES). */
const MAX_RULES = 10;

/** A named list as wide as its text, so that a rule stays on one line. */
function Choice<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return <select aria-label={label} className={`${inputCls} !w-auto`} value={value} onChange={(e) => onChange(e.target.value as T)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
}

/** A number being typed: empty or unfinished text isn't turned into 0. */
function NumberBox({ value, onChange, label, min, className }: { value: number | undefined; onChange: (n: number) => void; label: string; min?: number; className?: string }) {
  const [text, setText] = useState(value === undefined || Number.isNaN(value) ? '' : String(value));
  useEffect(() => { if (value !== undefined && !Number.isNaN(value)) setText((t) => (t !== '' && Number(t) === value ? t : String(value))); }, [value]);
  return <input type="number" step="any" min={min} aria-label={label} className={`${inputCls} ${className ?? '!w-28'}`} value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value === '' ? NaN : Number(e.target.value)); }} />;
}

/**
 * Conditional formatting of a numeric column or field, in both report editors (CWBA-95, RD-2.5; shared since
 * CWBA-382): rules in order, quick starts, what the values are compared within, and a preview. How the rules get into
 * the report is the editor's own.
 */
export function RulesDialog({ open, title, rules: from, onApply, onCancel, scopes, scope, onScope, sample, notice, max = MAX_RULES, busy = false }: {
  open: boolean;
  title: string;
  /** What the column has when the dialog opens. */
  rules: CondRule[];
  onApply: (rules: CondRule[]) => void;
  onCancel: () => void;
  /** What values can be compared within; a single one is only shown. */
  scopes: { value: string; label: string }[];
  scope: string;
  onScope?: (scope: string) => void;
  sample?: RuleSample | null;
  notice?: ReactNode;
  max?: number;
  busy?: boolean;
}) {
  const [rules, setRules] = useState(from);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) setRules(from); }, [open]);
  const patch = (i: number, p: Partial<CondRule>) => setRules(rules.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const move = (i: number, d: number) => { const n = [...rules]; [n[i], n[i + d]] = [n[i + d], n[i]]; setRules(n); };
  const problem = rules.map(ruleProblem).find(Boolean);
  const effects = useMemo(() => (sample ? ruleEffects(rules.filter((r) => !ruleProblem(r)), sample.rows.map((r) => r.value)) : []), [sample, rules]);
  const add = (kind: CondRule['kind']) => setRules([...rules, newRule(kind)]);

  return (
    <Modal open={open} onOpenChange={(o) => { if (!o) onCancel(); }} title={title} width={760}
      description="If two rules set the same style, the upper one wins."
      footer={<>
        {problem && <span role="status" className="mr-auto text-xs text-danger">{problem}</span>}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" disabled={busy || !!problem} onClick={() => onApply(rules)}>{busy ? 'Applying…' : 'Apply'}</Button>
      </>}>
      <div className="mb-3 flex items-center gap-2 text-xs">Compare values across
        {scopes.length > 1 && onScope
          ? <select aria-label="Compare values across" className="h-7 rounded-md border border-line bg-surface px-1" value={scope} onChange={(e) => onScope(e.target.value)}>{scopes.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          : <b>{scopes.find((s) => s.value === scope)?.label ?? scopes[0]?.label}</b>}
      </div>
      {notice && <div role="status" className="mb-3 rounded-md bg-[#fdf3d8] px-2 py-1 text-xs text-[#7a5300]">{notice}</div>}
      <ol aria-label="Rules" className="flex flex-col gap-2">
        {rules.map((r, i) => (
          <li key={r.id} className="space-y-2 rounded-md border border-line p-2 text-xs" data-testid="cf-rule">
            <div className="flex flex-wrap items-center gap-1.5">
              {r.kind === 'bar' ? <span>Data bar</span> : <Choice label="Rule" value={r.kind} onChange={(k) => patch(i, { op: undefined, values: undefined, rank: undefined, scale: undefined, icons: undefined, style: undefined, ...newRule(k), id: r.id })} options={KINDS} />}
              {r.kind === 'value' && <>
                <Choice label="Comparison" value={r.op ?? 'GT'} onChange={(op) => patch(i, { op, values: op === 'BETWEEN' ? [r.values?.[0] ?? 0, r.values?.[1] ?? 100] : [r.values?.[0] ?? 0] })} options={OPS} />
                <NumberBox label="Value" value={r.values?.[0]} onChange={(v) => patch(i, { values: [v, ...(r.values?.slice(1) ?? [])] })} />
                {r.op === 'BETWEEN' && <>and <NumberBox label="And" value={r.values?.[1]} onChange={(v) => patch(i, { values: [r.values?.[0] ?? 0, v] })} /></>}
              </>}
              {r.kind === 'rank' && <>
                <Choice label="Top or bottom" value={r.rank?.dir ?? 'top'} onChange={(dir) => patch(i, { rank: { n: 10, percent: true, ...r.rank, dir } })} options={[{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }]} />
                <NumberBox label="How many" min={1} className="!w-20" value={r.rank?.n} onChange={(n) => patch(i, { rank: { dir: 'top', percent: true, ...r.rank, n } })} />
                <Choice label="Counted in" value={r.rank?.percent ? 'percent' : 'rows'} onChange={(u) => patch(i, { rank: { dir: 'top', n: 10, ...r.rank, percent: u === 'percent' } })} options={[{ value: 'percent', label: '% of the rows' }, { value: 'rows', label: 'rows' }]} />
              </>}
              {r.kind === 'scale' && <>
                <label className="flex items-center gap-1">Low <input type="color" aria-label="Low color" value={r.scale?.low ?? '#fde0dc'} onChange={(e) => patch(i, { scale: { high: r.scale?.high ?? '#c8e6c9', low: e.target.value } })} /></label>
                <label className="flex items-center gap-1">High <input type="color" aria-label="High color" value={r.scale?.high ?? '#c8e6c9'} onChange={(e) => patch(i, { scale: { low: r.scale?.low ?? '#fde0dc', high: e.target.value } })} /></label>
              </>}
              {r.kind === 'icons' && <span className="text-ink-soft">▲ top third, ► middle, ▼ bottom third</span>}
              <span className="ml-auto flex">
                <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={13} /></IconButton>
                <IconButton label="Move down" disabled={i === rules.length - 1} onClick={() => move(i, 1)}><ArrowDown size={13} /></IconButton>
                <IconButton label="Remove rule" onClick={() => setRules(rules.filter((_, j) => j !== i))}><Trash2 size={13} /></IconButton>
              </span>
            </div>
            {(r.kind === 'value' || r.kind === 'rank') && (
              <div className="flex items-center gap-1.5">Show as
                <IconButton label="Bold" active={!!r.style?.bold} onClick={() => patch(i, { style: { ...r.style, bold: !r.style?.bold } })}><Bold size={13} /></IconButton>
                <IconButton label="Italic" active={!!r.style?.italic} onClick={() => patch(i, { style: { ...r.style, italic: !r.style?.italic } })}><Italic size={13} /></IconButton>
                <ColorBox label="Text" name="Text color" start="#1a1d3a" value={r.style?.color} onChange={(color) => patch(i, { style: { ...r.style, color } })} />
                <ColorBox label="Fill" name="Fill color" start="#ffffff" value={r.style?.background} onChange={(background) => patch(i, { style: { ...r.style, background } })} />
              </div>
            )}
          </li>
        ))}
        {!rules.length && <li className="text-xs text-ink-faint">No rules.</li>}
      </ol>
      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs">
        <Button size="sm" disabled={rules.length >= max} onClick={() => add('value')}>Add a rule</Button> or start with
        {STARTS.map((p) => <Button key={p.label} size="sm" variant="ghost" disabled={rules.length >= max} onClick={() => add(p.kind)}>{p.label}</Button>)}
      </div>
      {sample && sample.rows.length > 0 && (
        <section aria-label="Preview with your data" className="mt-3">
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Preview with your data</h3>
          <table className="w-full max-w-sm bg-white text-xs text-[#1a1d3a]">
            <tbody>
              {sample.rows.slice(0, SHOWN).map((row, i) => {
                const e = effects[i] ?? {};
                return <tr key={i} className="border-b border-[#e5e7ef]"><td className="px-2 py-0.5">{row.label}</td>
                  <td className="px-2 py-0.5 text-right tabular-nums" style={{ color: e.color, background: e.background, fontWeight: e.bold ? 700 : undefined, fontStyle: e.italic ? 'italic' : undefined }}>{e.icon && `${e.icon} `}{row.text}</td></tr>;
              })}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-ink-faint">{[sample.note, sample.rows.length > SHOWN ? `${SHOWN} of ${sample.rows.length} rows shown` : null].filter(Boolean).join('; ')}</p>
        </section>
      )}
    </Modal>
  );
}

/** A color that can be left out: the report's own then shows. */
function ColorBox({ label, name, value, start, onChange }: { label: string; name: string; value?: string; start: string; onChange: (c: string | undefined) => void }) {
  return (
    <span className="flex items-center gap-1">
      <label className="flex items-center gap-1">{label} <input type="color" aria-label={name} className={value ? '' : 'opacity-40'} value={value ?? start} onChange={(e) => onChange(e.target.value)} /></label>
      {value && <button type="button" aria-label={`No ${name.toLowerCase()}`} className="text-ink-faint hover:text-ink" onClick={() => onChange(undefined)}>×</button>}
    </span>
  );
}
