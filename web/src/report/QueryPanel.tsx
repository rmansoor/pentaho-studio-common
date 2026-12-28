/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { Lock, Play } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Button, cx } from '../components/ui';
import { reportEditorTexts as t } from '../i18n/reportEditors';

/** The first rows of a query, or why it couldn't run. */
export interface QueryRowsResult {
  columns?: { name: string; type?: string }[];
  rows?: (string | number | boolean | null)[][];
  /** The query returns more rows than these. */
  more?: boolean;
  notes?: string[];
  error?: string;
}

/** Puts a report parameter in a query: the engine binds its value, it is never pasted into the text. */
export const sqlParameter = (name: string) => `\${${name}}`;
export const mdxParameter = (name: string, numeric: boolean) => `Parameter("${name}", ${numeric ? 'NUMERIC' : 'STRING'}, ${numeric ? '0' : '""'})`;

/** What people without the permission to write report queries are told (the server refuses their queries). */
export function CantWriteQueries() {
  return <p role="note" className="mb-2 flex gap-1 text-xs text-[#7a5300]"><Lock size={12} className="mt-0.5 shrink-0" /> {t('query.cantWrite')}</p>;
}

/** "No connections are approved…": a whole sentence for the kinds the editors have, in the user's language. */
const noneApproved = (what: string) =>
  what === 'connections' ? t('query.noConnections') : what === 'catalogs' ? t('query.noCatalogs') : t('query.noneApproved', { what });

/** The connections or catalogs an administrator approved for reports. One the report has and that isn't approved is shown as such. */
export function ApprovedSourceSelect({ label, value, onChange, approved, loading = false, disabled = false, what, heading = false }: {
  label: string;
  value: string;
  onChange: (name: string) => void;
  approved: { name: string; label?: string }[];
  loading?: boolean;
  disabled?: boolean;
  /** "connections", "catalogs" */
  what: string;
  /** The label looks like the one of a `Field` beside it. */
  heading?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-ink-soft"><span className={heading ? 'font-medium uppercase tracking-wide' : ''}>{label}</span>
      <select aria-label={label} className="h-8 w-full rounded-md border border-line bg-surface px-2 text-sm text-ink disabled:bg-sunken disabled:text-ink-soft" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {!value && <option value="">{t('query.choose')}</option>}
        {approved.map((a) => <option key={a.name} value={a.name}>{a.label || a.name}</option>)}
        {value && !loading && !approved.some((a) => a.name === value) && <option value={value}>{t('query.notApproved', { name: value })}</option>}
        {value && loading && !approved.some((a) => a.name === value) && <option value={value}>{value}</option>}
      </select>
      {!approved.length && !loading && <span className="text-xs text-ink-faint">{noneApproved(what)}</span>}
    </label>
  );
}

/**
 * A query in both report editors (CWBA-104, RD-3.2, RD-3.4; shared since CWBA-382): its text, the report's parameters
 * to insert at the cursor, a run, and the first rows. Where a query may run and as whom is the editor's server's rule.
 */
export function QueryPanel({ language, text, onChange, parameters = [], readOnly = false, rows = 14, placeholder, onRun, running, canRun, runHint, result, children }: {
  /** Names the text box: SQL, MDX, MQL. */
  language: string;
  text: string;
  onChange: (text: string) => void;
  parameters?: { name: string; insert: string }[];
  readOnly?: boolean;
  rows?: number;
  placeholder?: string;
  onRun: () => void;
  running: boolean;
  canRun: boolean;
  runHint?: ReactNode;
  result: QueryRowsResult | null;
  /** Between the text and the run. */
  children?: ReactNode;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const insert = (s: string) => {
    const el = area.current;
    const at = el?.selectionStart ?? text.length;
    onChange(text.slice(0, at) + s + text.slice(el?.selectionEnd ?? at));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + s.length, at + s.length); });
  };
  return (
    <>
      <textarea ref={area} aria-label={language} spellCheck={false} rows={rows} disabled={readOnly} placeholder={placeholder}
        className="w-full rounded-md border border-line bg-surface p-2 font-mono text-xs text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:bg-sunken"
        value={text} onChange={(e) => onChange(e.target.value)} />
      {parameters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-xs text-ink-soft">{t('query.insertParameter')}
          {parameters.map((p) => <button key={p.name} type="button" title={p.insert} disabled={readOnly} className="rounded border border-line px-1.5 py-0.5 font-mono text-xs hover:bg-sunken disabled:opacity-40" onClick={() => insert(p.insert)}>{p.name}</button>)}
        </div>
      )}
      {children}
      <QueryRun onRun={onRun} running={running} canRun={canRun} hint={runHint} />
      <QueryRows result={result} />
    </>
  );
}

export function QueryRun({ onRun, running, canRun, hint }: { onRun: () => void; running: boolean; canRun: boolean; hint?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Button size="sm" disabled={!canRun || running} onClick={onRun}><Play size={13} /> {running ? t('query.running') : t('query.run')}</Button>
      {hint && <span className="text-xs text-ink-faint">{hint}</span>}
    </div>
  );
}

/** A run's rows, notes and error. Empty values are shown as null, so they aren't taken for empty text. */
export function QueryRows({ result, maxHeight = 'max-h-64' }: { result: QueryRowsResult | null | undefined; maxHeight?: string }) {
  if (!result) return null;
  const rows = result.rows ?? [];
  return (
    <>
      {result.error && <p role="alert" className="text-xs text-danger">{result.error}</p>}
      {result.notes?.map((n) => <p key={n} className="text-xs text-[#7a5300]">{n}</p>)}
      {result.columns && !result.error && (
        <>
          <div className={cx(maxHeight, 'overflow-auto rounded border border-line')}>
            <table aria-label={t('query.rows')} className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-sunken"><tr>{result.columns.map((c) => <th key={c.name} className="border-b border-line px-2 py-1 text-left font-semibold" title={c.type}>{c.name}</th>)}</tr></thead>
              <tbody>{rows.map((row, i) => (
                <tr key={i} className="odd:bg-surface even:bg-sunken/40">
                  {row.map((v, j) => <td key={j} title={String(v ?? 'null')} className={cx('max-w-[18rem] truncate border-b border-line px-2 py-0.5', v === null && 'text-ink-faint')}>{String(v ?? 'null')}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="text-xs text-ink-faint">{t(result.more ? 'query.countMore' : 'query.count', { count: rows.length, n: String(rows.length) })}</p>
        </>
      )}
    </>
  );
}
