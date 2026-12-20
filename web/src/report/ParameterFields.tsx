import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Field, Select, Toggle, cx, inputCls } from '../components/ui';
import type { ReportPrompt, ReportPromptControl } from '../lib/types';

/** What a report asks its viewers for, as both report editors have it. */
export interface ParameterSettings {
  label: string;
  /** How the viewer chooses; '' for the viewer's own choice. */
  control: string;
  multi: boolean;
  required: boolean;
  /** Works out the default at each run; '' for the saved default value. */
  formula: string;
}

export const CONTROL_LABEL: Record<ReportPromptControl, string> = {
  dropdown: 'Drop-down', list: 'List', radio: 'Radio buttons', buttons: 'Toggle buttons', checkbox: 'Check boxes',
  text: 'Text', textarea: 'Multi-line text', date: 'Date picker', datetime: 'Date and time',
};

/** Controls to choose from; one that the report has and the editor doesn't know stays in the list. */
export function controlOptions(controls: [value: string, label: string][], current: string): { value: string; label: string }[] {
  const known = controls.map(([value, label]) => ({ value, label }));
  return [{ value: '', label: 'Automatic' }, ...known, ...(current && !known.some((c) => c.value === current) ? [{ value: current, label: current }] : [])];
}

/**
 * The settings of a report parameter, in both report editors (CWBA-103, RD-4.1; shared since CWBA-382): its label,
 * control, whether it takes several values and is required, and its default formula, checked on the server while it is
 * typed. What else a parameter has in one editor goes in as children, in the same two columns.
 */
export function ParameterFields({ value, onChange, controls, canMulti = true, checkFormula, scope, formulaHint, children }: {
  value: ParameterSettings;
  onChange: (p: Partial<ParameterSettings>) => void;
  controls: [value: string, label: string][];
  canMulti?: boolean;
  /** What to say about a formula that can be used; fails with why it can't. */
  checkFormula: (formula: string, signal?: AbortSignal) => Promise<string>;
  /** What else the answer depends on. */
  scope?: unknown;
  formulaHint?: string;
  children?: ReactNode;
}) {
  const formula = value.formula.trim();
  const [debounced, setDebounced] = useState(formula);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(formula), 400);
    return () => clearTimeout(t);
  }, [formula]);
  const check = useQuery({ queryKey: ['parameterFormula', debounced, scope ?? null], queryFn: ({ signal }) => checkFormula(debounced, signal), enabled: !!debounced, retry: false });
  const now = debounced === formula && !!formula;
  return (
    <div className="grid grid-cols-2 gap-x-3">
      <Field label="Label"><input aria-label="Label" className={inputCls} value={value.label} onChange={(e) => onChange({ label: e.target.value })} /></Field>
      <Field label="Control"><Select value={value.control} onChange={(control) => onChange({ control })} options={controlOptions(controls, value.control)} /></Field>
      <div className="col-span-2 mb-3 flex flex-wrap gap-4">
        {canMulti && <Toggle checked={value.multi} onChange={(multi) => onChange({ multi })} label="Several values" />}
        <Toggle checked={value.required} onChange={(required) => onChange({ required })} label="Required" />
      </div>
      <div className="col-span-2">
        <Field label="Default formula" hint={formulaHint}>
          <input aria-label="Default formula" className={cx(inputCls, 'font-mono text-xs')} value={value.formula} spellCheck={false} placeholder="Saved value" onChange={(e) => onChange({ formula: e.target.value })} />
        </Field>
        {now && (check.isError ? <p role="alert" className="-mt-2 mb-3 text-xs text-danger">{check.error.message}</p>
          : check.data ? <p className="-mt-2 mb-3 text-xs text-ink-soft">{check.data}</p> : null)}
      </div>
      {children}
    </div>
  );
}

/** Which values are accepted (a quick report's prompts): a range, a pattern, and what to say about others. */
export function ValueRules({ rules, onChange, dataType }: { rules: NonNullable<ReportPrompt['validation']>; onChange: (r: NonNullable<ReportPrompt['validation']>) => void; dataType: string }) {
  const type = dataType === 'DATE' ? 'date' : 'text';
  const set = (k: 'min' | 'max' | 'pattern' | 'message') => (e: { target: { value: string } }) => onChange({ ...rules, [k]: e.target.value || undefined });
  return (
    <>
      <Field label="Minimum"><input aria-label="Minimum" className={inputCls} type={type} value={rules.min ?? ''} onChange={set('min')} /></Field>
      <Field label="Maximum"><input aria-label="Maximum" className={inputCls} type={type} value={rules.max ?? ''} onChange={set('max')} /></Field>
      {dataType !== 'DATE' && dataType !== 'NUMERIC' && <Field label="Pattern (regex)"><input aria-label="Pattern" className={inputCls} value={rules.pattern ?? ''} onChange={set('pattern')} /></Field>}
      <Field label="Message when invalid"><input aria-label="Message when invalid" className={inputCls} value={rules.message ?? ''} placeholder="Explains what is allowed" onChange={set('message')} /></Field>
    </>
  );
}
