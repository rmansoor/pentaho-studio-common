/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useQuery } from '@tanstack/react-query';
import { Play, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx } from '../components/ui';
import { reportTexts as tx } from '../i18n/report';

export interface FormulaFunctionInfo {
  name: string;
  description: string;
  parameters: { name: string; description?: string; mandatory: boolean }[];
  repeats: boolean;
  /** Why it can't be used on the web (it runs data source queries). */
  restricted?: string;
  /** What it reaches outside the report. */
  note?: string;
}
export interface FormulaCatalog {
  categories: { name: string; functions: FormulaFunctionInfo[] }[];
  count: number;
}
export interface FormulaCheck {
  ok: boolean;
  /** Where it fails: from start up to end, counted from 0. */
  error?: { message: string; start?: number; end?: number };
  functions?: string[];
  references?: string[];
  notes?: string[];
}
export interface FormulaResult {
  ok: boolean;
  value?: string | null;
  type?: string;
  error?: string | { message: string };
  /** The first row of the report's data it was evaluated against. */
  row?: Record<string, unknown>;
}
/**
 * How a formula refers to a field (CWBA-823): [name], or ["name"] when the name has brackets or quotes, as an MDX
 * source's fields do ([Measures].[Margin]); written bare, those don't parse.
 */
export function fieldRef(name: string): string {
  return /[[\]"]/.test(name) ? `["${name.replace(/"/g, '""')}"]` : `[${name}]`;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The text with the fields among `names` that need the quoted form, written bare ([Measures].[Margin] or
 * [[Measures].[Margin]]), turned into references that parse. Text strings and quoted references are left as they are.
 */
export function quoteFieldRefs(text: string, names: string[]): string {
  const odd = [...new Set(names.filter((n) => /[[\]"]/.test(n)))].sort((a, b) => b.length - a.length);
  if (!odd.length || !text) return text;
  const any = odd.map(escapeRe).join('|');
  const bare = new RegExp(`\\[(${any})\\]|(${any})`, 'g');
  // strings and references already quoted ("…" and ["…"]) stay as they are
  return text.split(/(\["(?:[^"]|"")*"\]|"(?:[^"]|"")*")/).map((part, i) =>
    i % 2 ? part : part.replace(bare, (_m, wrapped: string | undefined, plain: string | undefined) => fieldRef(wrapped ?? plain!))).join('');
}

/** A field a formula can read as [name]. */
export interface FormulaField {
  name: string;
  /** What people know it by, when that isn't its name. */
  label?: string;
  /** Where it comes from: Report, Calculated, Model… */
  group?: string;
  title?: string;
  look?: 'calculated' | 'parameter' | 'system';
}

export interface FormulaState {
  /** The server's answer for the text as it is now. */
  check?: FormulaCheck;
  checking: boolean;
  /** Why it can't be saved yet; empty when it can. */
  problem: string | null;
}

/** Checks a formula on the server shortly after the typing stops. `scope` is what else the answer depends on. */
export function useFormulaCheck(text: string, open: boolean, check: (formula: string, signal?: AbortSignal) => Promise<FormulaCheck>, scope: unknown = null): FormulaState {
  const [debounced, setDebounced] = useState(text);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(text), 300);
    return () => clearTimeout(t);
  }, [text]);
  const empty = !debounced.trim();
  const q = useQuery({ queryKey: ['formulaCheck', scope, debounced], queryFn: ({ signal }) => check(debounced, signal), enabled: open && !empty, staleTime: Infinity, retry: false });
  const now = debounced === text;
  const answer = now && !empty ? q.data : undefined;
  return {
    check: answer,
    checking: q.isFetching || !now,
    problem: !text.trim() ? tx('formula.enter')
      : answer ? (answer.ok ? null : answer.error?.message ?? tx('formula.invalid'))
        : now && q.error ? tx('formula.notChecked', { error: q.error.message }) : tx('formula.checking'),
  };
}

/** "The formula is valid; uses …; reads …." */
function validText(check: FormulaCheck): string {
  const functions = check.functions?.length ? check.functions.join(', ') : '';
  const fields = check.references?.length ? check.references.map(fieldRef).join(', ') : '';
  if (functions && fields) return tx('formula.validUsesReads', { functions, fields });
  if (functions) return tx('formula.validUses', { functions });
  if (fields) return tx('formula.validReads', { fields });
  return tx('formula.valid');
}

const signature = (f: FormulaFunctionInfo) => `${f.name}(${f.parameters.map((p) => (p.mandatory ? p.name : `[${p.name}]`)).join('; ')}${f.repeats ? '; …' : ''})`;
const LOOK = { calculated: 'border-accent/40', parameter: 'border-[#c9a54a]', system: 'border-dashed border-ink-faint text-ink-soft' };

/**
 * The formula part of both report editors' dialogs (RD-2.2, CWBA-96; shared since CWBA-382): the formula with the
 * failing part marked, the functions by category with their descriptions, and the fields to insert. Which functions
 * and fields there are, and what a valid formula is, the editor's own server decides: functions it refuses can't be
 * inserted, and ones that reach outside the report say so.
 */
export function FormulaPanel({ text, onChange, state, catalog, fields, fieldsError, evaluate, leadingEquals = false, rows = 6 }: {
  text: string;
  onChange: (text: string) => void;
  state: FormulaState;
  catalog?: FormulaCatalog;
  fields: FormulaField[];
  fieldsError?: string | null;
  /** Evaluates against the report's first row, where the editor can. */
  evaluate?: (formula: string) => Promise<FormulaResult>;
  /** The report's formulas start with "="; inserting adds it. */
  leadingEquals?: boolean;
  rows?: number;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [find, setFind] = useState('');
  const [findField, setFindField] = useState('');
  const [cat, setCat] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState<{ text: string; result: FormulaResult } | null>(null);
  const [running, setRunning] = useState(false);
  const { check, checking } = state;

  /** Puts `s` where the cursor is, then the cursor `back` characters before its end. */
  const insert = (s: string, back = 0) => {
    const el = area.current;
    // CWBA-823: a box that doesn't have the focus has its cursor at 0; insert at the end then (after a new formula's "=")
    const focused = !!el && el === document.activeElement;
    const at = focused ? el.selectionStart : text.length;
    const next = text.slice(0, at) + s + text.slice(focused ? el.selectionEnd : text.length);
    const add = leadingEquals && !next.startsWith('=') ? '=' : '';
    onChange(add + next);
    requestAnimationFrame(() => { const p = at + s.length + add.length - back; el?.focus(); el?.setSelectionRange(p, p); });
  };
  const insertFn = (f: FormulaFunctionInfo) => {
    const args = f.parameters.filter((p) => p.mandatory).map(() => '').join('; ');
    insert(`${f.name}(${args})`, args.length + 1);
  };
  const all = useMemo(() => (catalog?.categories ?? []).flatMap((c) => c.functions.map((f) => ({ ...f, category: c.name }))), [catalog]);
  const q = find.trim().toLowerCase();
  const fns = all.filter((f) => (q ? `${f.name}\n${f.description}`.toLowerCase().includes(q) : !cat || f.category === cat));
  const info = all.find((f) => f.name === picked);
  const fq = findField.trim().toLowerCase();
  const shown = fields.filter((f) => !fq || `${f.name}\n${f.label ?? ''}`.toLowerCase().includes(fq));
  const result = done?.text === text ? done.result : null;
  const run = async () => {
    setRunning(true);
    const result = await evaluate!(text).catch((e: Error): FormulaResult => ({ ok: false, error: e.message }));
    setDone({ text, result });
    setRunning(false);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_260px] gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <textarea ref={area} aria-label={tx('formula.formula')} aria-invalid={check?.ok === false} spellCheck={false} rows={rows} value={text} onChange={(e) => onChange(e.target.value)}
          onBlur={() => { const fixed = quoteFieldRefs(text, fields.map((f) => f.name)); if (fixed !== text) onChange(fixed); }}
          className={cx('w-full rounded-md border bg-surface p-2 font-mono text-[13px] leading-5 outline-none focus:ring-2', check?.ok === false ? 'border-danger focus:ring-danger/20' : 'border-line focus:ring-accent/20')} />
        <div aria-live="polite" className="min-h-[2.5rem] text-xs">
          {checking && text.trim() !== '' && <span className="text-ink-faint">{tx('formula.checking')}</span>}
          {check?.error && (
            <div role="alert" className="text-danger" data-testid="formula-error">
              <div>{check.error.message}</div>
              {check.error.start !== undefined && <ErrorMark text={text} start={check.error.start} end={check.error.end ?? check.error.start + 1} />}
            </div>
          )}
          {check?.ok && <span className="text-ok">{validText(check)}</span>}
          {check?.notes?.map((n) => <div key={n} className="text-[#7a5300]">{n}</div>)}
        </div>
        {evaluate && (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" disabled={!check?.ok || running} onClick={() => void run()}><Play size={14} /> {running ? tx('formula.evaluating') : tx('formula.evaluate')}</Button>
          </div>
        )}
        {result && (
          <div className={cx('rounded-md p-2 text-xs', result.ok ? 'bg-sunken' : 'bg-danger/10 text-danger')}>
            {result.ok ? <>{tx('formula.result')} <b className="font-mono">{result.value ?? tx('formula.empty')}</b> <span className="text-ink-faint">{result.type}</span></>
              : typeof result.error === 'string' ? result.error : result.error?.message}
            {result.row && Object.keys(result.row).length > 0 && (
              <details className="mt-1 text-ink-soft"><summary>{tx('formula.rowUsed')}</summary>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3">{Object.entries(result.row).slice(0, 40).map(([k, v]) => <div key={k} className="contents"><dt className="font-mono">{k}</dt><dd className="truncate">{String(v)}</dd></div>)}</dl>
              </details>
            )}
            {result.row && Object.keys(result.row).length === 0 && <div className="mt-1 text-ink-soft">{tx('formula.noRow')}</div>}
          </div>
        )}
        <section aria-label={tx('formula.fields')}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{tx('formula.fields')}</h3>
            {fields.length > 12 && <input aria-label={tx('formula.findField')} placeholder={tx('formula.findField')} value={findField} onChange={(e) => setFindField(e.target.value)} className="h-6 w-40 rounded-md border border-line bg-surface px-2 text-xs" />}
          </div>
          {fieldsError && <div className="text-xs text-danger">{fieldsError}</div>}
          <div className="flex max-h-32 flex-wrap gap-1 overflow-auto">
            {shown.map((f) => (
              <button key={f.name} type="button" title={f.title ?? `${fieldRef(f.name)}${f.group ? ` · ${f.group}` : ''}`} onClick={() => insert(fieldRef(f.name))}
                className={cx('rounded border px-1.5 py-0.5 text-xs hover:bg-sunken', f.label ? '' : 'font-mono', f.look ? LOOK[f.look] : 'border-line')}>
                {f.label ?? f.name}
              </button>
            ))}
            {fq && !shown.length && <span className="text-xs text-ink-faint">{tx('formula.noFieldMatches')}</span>}
          </div>
        </section>
      </div>
      <div className="flex min-h-0 flex-col gap-2">
        <label className="relative block">
          <Search size={13} className="absolute left-2 top-2 text-ink-faint" aria-hidden="true" />
          <input aria-label={tx('formula.findFunction')} placeholder={tx('formula.findFunction')} value={find} onChange={(e) => setFind(e.target.value)} className="h-7 w-full rounded-md border border-line bg-surface pl-7 pr-2 text-xs" />
        </label>
        {!find && (
          <select aria-label={tx('formula.category')} className="h-7 rounded-md border border-line bg-surface px-1 text-xs" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">{tx('formula.allCategories', { count: String(catalog?.count ?? 0) })}</option>
            {(catalog?.categories ?? []).map((k) => <option key={k.name} value={k.name}>{k.name} ({k.functions.length})</option>)}
          </select>
        )}
        <ul role="listbox" aria-label={tx('formula.functions')} className="max-h-56 overflow-auto rounded-md border border-line">
          {fns.map((f) => (
            <li key={`${f.category}-${f.name}`} role="option" aria-selected={picked === f.name} tabIndex={0}
              onClick={() => setPicked(f.name)} onDoubleClick={() => { if (!f.restricted) insertFn(f); }}
              onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); setPicked(f.name); } else if (e.key === 'Enter') { e.preventDefault(); setPicked(f.name); if (!f.restricted) insertFn(f); } }}
              className={cx('cursor-pointer px-2 py-0.5 font-mono text-[12px]', picked === f.name ? 'bg-accent-soft text-accent-strong' : 'hover:bg-sunken', f.restricted && 'text-ink-faint line-through')}>
              {f.name}
            </li>
          ))}
        </ul>
        {info && (
          <div className="rounded-md bg-sunken p-2 text-xs">
            <div className="font-mono font-semibold">{signature(info)}</div>
            <p className="mt-1 text-ink-soft">{info.description}</p>
            {info.restricted && <p className="mt-1 text-danger">{info.restricted}</p>}
            {info.note && <p className="mt-1 text-[#7a5300]">{info.note}</p>}
            {!info.restricted && <Button size="sm" variant="ghost" className="mt-1" onClick={() => insertFn(info)}>{tx('formula.insert')}</Button>}
          </div>
        )}
      </div>
    </div>
  );
}

/** The formula with the failing part marked. */
function ErrorMark({ text, start, end }: { text: string; start: number; end: number }) {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  return (
    <pre aria-hidden="true" className="mt-1 overflow-auto whitespace-pre-wrap rounded bg-sunken p-1 font-mono text-[12px] text-ink">
      {text.slice(0, s)}<mark className="rounded bg-danger/20 text-danger underline decoration-wavy">{text.slice(s, e) || ' '}</mark>{text.slice(e)}
    </pre>
  );
}
