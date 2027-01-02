/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { metaApi, olapApi } from '../lib/api';
import { currentUser, homeFolder } from '../lib/repo';
import {
  alertProblem,
  buildScheduleRequest,
  createSchedule,
  scheduleProblem,
  studioJobParams,
  toggleJobParams,
  toggleShown,
  formatJobParams,
  type AlertField,
  type AlertForm,
  type AlertOp,
  type AlertScope,
  type Repeat,
  type ScheduleForm,
  type ScheduleParamDef,
  type ScheduleToggle,
} from '../lib/schedule';
import type { ParamValue, ScheduleFormat } from '../lib/types';
import { Button, Field, Modal, Select, Spinner, Toggle, cx, inputCls, toast } from './ui';
import { commonTexts as tx } from '../i18n/common';
import { DateInput } from './DateInput';

const DAYS = [
  { v: 2, l: 'mon' },
  { v: 3, l: 'tue' },
  { v: 4, l: 'wed' },
  { v: 5, l: 'thu' },
  { v: 6, l: 'fri' },
  { v: 7, l: 'sat' },
  { v: 1, l: 'sun' },
] as const;
const LIST_OPS = new Set(['IN', 'NOT_IN', 'EQUAL', 'NOT_EQUAL']);
const OPS: { value: AlertOp; label: string }[] = [
  { value: 'GT', label: '>' },
  { value: 'GTE', label: '≥' },
  { value: 'LT', label: '<' },
  { value: 'LTE', label: '≤' },
  { value: 'EQ', label: '=' },
  { value: 'NEQ', label: '≠' },
];

/**
 * Creates a Pentaho schedule for a saved .xview/.xtable/.xboard. The server runs it with the plugin's
 * background action and writes a PDF (or CSV) to the output folder, and emails it if asked.
 * A schedule can set its own filter / parameter values and can be an alert that only delivers when
 * a condition on the data holds.
 */
export function ScheduleDialog({
  open,
  onClose,
  path,
  title,
  format,
  formats = [{ value: 'pdf', label: 'PDF' }, { value: 'csv', label: 'CSV' }],
  params = [],
  alertFields,
  toggles = [],
}: {
  open: boolean;
  onClose: () => void;
  path: string | null;
  title: string;
  /**
   * The format the dialog starts on (the file's saved default); omitted for dashboards, which are always PDF. The
   * choice belongs to this schedule only: it is sent as the job's "outputFormat" and never changes the file (CWBA-858).
   */
  format?: ScheduleFormat;
  /** @deprecated No longer called: choosing a format no longer changes the file. Kept so older callers compile. */
  onFormat?: (f: ScheduleFormat) => void;
  /** Formats to offer (default PDF and CSV). */
  formats?: { value: ScheduleFormat; label: string }[];
  params?: ScheduleParamDef[];
  /** Measures / numeric columns an alert may test; omitted when alerts are not available. */
  alertFields?: AlertField[];
  /** Yes/no choices for this schedule, off at first (CWBA-500). */
  toggles?: ScheduleToggle[];
}) {
  const today = new Date();
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [f, setF] = useState<ScheduleForm>({
    name: title,
    repeat: 'weekly',
    startDate: iso(today),
    time: '07:00',
    weekdays: [2],
    dayOfMonth: 1,
    outputFolder: '/home',
    email: { enabled: false, to: '', subject: '', message: '' },
  });
  const [values, setValues] = useState<Record<string, ParamValue[]>>({});
  const [alert, setAlert] = useState<AlertForm>({ enabled: false, key: '', op: 'LT', value: '', scope: 'any' });
  // The empty-threshold message waits until the field has been visited (Create stays disabled meanwhile).
  const [valueTouched, setValueTouched] = useState(false);
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [chosen, setChosen] = useState<ScheduleFormat | undefined>(format);
  const paramKey = params.map((p) => p.name).join('|');
  useEffect(() => {
    if (!open) return;
    setChosen(format);
    homeFolder().then((h) => setF((x) => ({ ...x, name: title, outputFolder: h })));
    setValueTouched(false);
    setOn({});
    setValues(Object.fromEntries(params.map((p) => [p.name, p.values])));
    setAlert((a) => ({ ...a, key: a.key && alertFields?.some((x) => x.key === a.key) ? a.key : alertFields?.[0]?.key ?? '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, title, paramKey]);
  const emptyParam = params.find((p) => !p.allowAll && !(values[p.name] ?? p.values).length);
  const invalidParam = params.map((p) => p.validate?.((values[p.name] ?? p.values).map((v) => v.u)) ?? null).find(Boolean) ?? null;
  const problem = !path
    ? tx('schedule.saveFirst')
    : scheduleProblem(f) ?? (emptyParam ? tx('schedule.pickValue', { label: emptyParam.label }) : null) ?? invalidParam ?? (alertFields ? alertProblem(alert) : null);
  const alertValueUntouched = !valueTouched && alert.enabled && alert.value.trim() === '' && problem === (alertFields ? alertProblem(alert) : null);
  const shownProblem = alertValueUntouched ? null : problem;
  const set = (p: Partial<ScheduleForm>) => setF((x) => ({ ...x, ...p }));
  const ext = chosen ?? 'pdf';

  const submit = async () => {
    if (problem || !path) return;
    setBusy(true);
    try {
      const owner = await currentUser();
      const extra = [...studioJobParams(params, values, alertFields ? alert : null, alertFields ?? []), ...toggleJobParams(toggles, on, chosen), ...formatJobParams(chosen)];
      const body = buildScheduleRequest(f, path, owner, `${f.name}.${ext}`, extra);
      await createSchedule(body);
      toast(
        tx(alert.enabled && alertFields
          ? (f.email.enabled ? 'schedule.alertCreatedEmail' : 'schedule.alertCreated')
          : (f.email.enabled ? 'schedule.scheduledEmail' : 'schedule.scheduled'), { name: f.name, folder: f.outputFolder }),
      );
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={tx('schedule.title')}
      description={tx('schedule.description')}
      width={600}
      footer={
        <>
          <span className="mr-auto self-center text-xs text-danger">{shownProblem}</span>
          <Button onClick={onClose}>{tx('schedule.cancel')}</Button>
          <Button variant="primary" disabled={!!problem || busy} onClick={submit}>{busy ? tx('schedule.scheduling') : alert.enabled && alertFields ? tx('schedule.createAlert') : tx('schedule.create')}</Button>
        </>
      }
    >
      <Field label={tx('schedule.name')}><input className={inputCls} value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label={tx('schedule.repeat')}>
          <Select value={f.repeat} onChange={(repeat: Repeat) => set({ repeat })} options={[{ value: 'once', label: tx('schedule.once') }, { value: 'daily', label: tx('schedule.daily') }, { value: 'weekly', label: tx('schedule.weekly') }, { value: 'monthly', label: tx('schedule.monthly') }]} />
        </Field>
        <Field label={f.repeat === 'once' ? tx('schedule.date') : tx('schedule.starting')}><DateInput value={f.startDate} onChange={(startDate) => set({ startDate })} label={f.repeat === 'once' ? tx('schedule.date') : tx('schedule.starting')} /></Field>
        <Field label={tx('schedule.time')}><input className={inputCls} type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} /></Field>
      </div>
      {f.repeat === 'weekly' && (
        <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label={tx('schedule.days')}>
          {DAYS.map((d) => (
            <button key={d.v} className={cx('rounded-full border px-3 py-1 text-xs font-medium', f.weekdays.includes(d.v) ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:bg-sunken')} onClick={() => set({ weekdays: f.weekdays.includes(d.v) ? f.weekdays.filter((x) => x !== d.v) : [...f.weekdays, d.v] })}>
              {tx(`schedule.weekday.${d.l}`)}
            </button>
          ))}
        </div>
      )}
      {f.repeat === 'monthly' && <Field label={tx('schedule.dayOfMonth')}><input className={cx(inputCls, 'w-24')} inputMode="numeric" value={f.dayOfMonth} onChange={(e) => set({ dayOfMonth: Number(e.target.value) || 0 })} /></Field>}
      <div className={cx('grid gap-2', chosen ? 'grid-cols-[1fr_140px]' : 'grid-cols-1')}>
        <Field label={tx('schedule.outputFolder')}><input className={cx(inputCls, 'font-mono text-xs')} value={f.outputFolder} onChange={(e) => set({ outputFolder: e.target.value })} /></Field>
        {chosen && <Field label={tx('schedule.format')}><Select value={chosen} onChange={setChosen} options={formats} /></Field>}
      </div>
      {toggles.filter((t) => toggleShown(t, chosen)).map((t) => (
        <div key={t.param} className="mb-3">
          <Toggle checked={!!on[t.param]} onChange={(v) => setOn((x) => ({ ...x, [t.param]: v }))} label={t.label} />
          {t.hint && <p className="mt-1 text-xs text-ink-soft">{t.hint}</p>}
        </div>
      ))}

      {params.length > 0 && (
        <section className="mb-3 rounded-lg border border-line p-3" aria-label={tx('schedule.parameters')}>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-ink-soft">{tx('schedule.valuesForSchedule')}</span>
            <button className="text-xs text-ink-soft hover:text-accent" onClick={() => setValues(Object.fromEntries(params.map((p) => [p.name, p.values])))}>{tx('schedule.resetToSaved')}</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {params.map((p) => (
              <ParamPicker key={p.name} def={p} value={values[p.name] ?? p.values}
                where={(p.dependsOn ?? []).flatMap((d) => { const parent = params.find((x) => x.name === d); const vs = (values[d] ?? parent?.values ?? []).map((v) => v.u); return parent?.source?.type === 'meta' && vs.length ? [{ column: parent.source.column, values: vs }] : []; })}
                onChange={(v) => setValues((x) => {
                  // cascading: prompts that depend on this one go back to their saved values
                  const reset = Object.fromEntries(params.filter((q) => q.dependsOn?.includes(p.name)).map((q) => [q.name, q.values]));
                  return { ...x, ...reset, [p.name]: v };
                })} />
            ))}
          </div>
        </section>
      )}

      {alertFields && (
        <section className="mb-3 rounded-lg border border-line p-3" aria-label={tx('schedule.alert')}>
          <Toggle checked={alert.enabled} onChange={(enabled) => setAlert((a) => ({ ...a, enabled }))} label={tx('schedule.alertToggle')} />
          {alert.enabled && (
            <>
              <div className="mt-2 grid grid-cols-[1.4fr_1.2fr_70px_1fr] gap-2">
                <Field label={tx('schedule.check')}>
                  <Select value={alert.scope} onChange={(scope: AlertScope) => setAlert((a) => ({ ...a, scope }))} options={[{ value: 'any', label: tx('schedule.anyRow') }, { value: 'all', label: tx('schedule.everyRow') }, { value: 'total', label: tx('schedule.grandTotal') }, { value: 'rows', label: tx('schedule.numberOfRows') }]} />
                </Field>
                {alert.scope !== 'rows' ? (
                  <Field label={tx('schedule.of')}>
                    <Select value={alert.key} onChange={(key: string) => setAlert((a) => ({ ...a, key }))} options={alertFields.map((x) => ({ value: x.key, label: x.label }))} />
                  </Field>
                ) : (
                  <div />
                )}
                <Field label={tx('schedule.is')}><Select value={alert.op} onChange={(op: AlertOp) => setAlert((a) => ({ ...a, op }))} options={OPS} /></Field>
                <Field label={tx('schedule.value')}><input className={inputCls} inputMode="decimal" value={alert.value} onChange={(e) => setAlert((a) => ({ ...a, value: e.target.value }))} onBlur={() => setValueTouched(true)} placeholder="0" /></Field>
              </div>
              <p className="text-xs text-ink-faint">{tx('schedule.alertExplained')}</p>
            </>
          )}
        </section>
      )}

      <div className="rounded-lg border border-line p-3">
        <Toggle checked={f.email.enabled} onChange={(enabled) => set({ email: { ...f.email, enabled } })} label={tx('schedule.emailToggle')} />
        {f.email.enabled && (
          <div className="mt-2">
            <Field label={tx('schedule.to')} hint={tx('schedule.toHint')}><input className={inputCls} value={f.email.to} onChange={(e) => set({ email: { ...f.email, to: e.target.value } })} placeholder="team@example.com" /></Field>
            <Field label={tx('schedule.subject')}><input className={inputCls} value={f.email.subject} onChange={(e) => set({ email: { ...f.email, subject: e.target.value } })} placeholder={f.name} /></Field>
            <Field label={tx('schedule.message')}><textarea className={cx(inputCls, 'h-16 py-1.5')} value={f.email.message} onChange={(e) => set({ email: { ...f.email, message: e.target.value } })} /></Field>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Picks the values of one parameter: a searchable checklist when the choices are known, else typed values. */
function ParamPicker({ def, value, onChange, where }: { def: ScheduleParamDef; value: ParamValue[]; onChange: (v: ParamValue[]) => void; where?: { column: string; values: string[] }[] }) {
  const src = def.source;
  const listOp = !def.op || LIST_OPS.has(def.op);
  const message = def.validate?.(value.map((v) => v.u)) ?? null;
  const formulaNote = def.defaultFormula ? <span className="mt-1 block text-xs text-ink-faint">{tx('schedule.defaultFormula', { formula: def.defaultFormula })}</span> : null;
  if (def.control === 'date' || def.control === 'datetime') {
    return (
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink">{def.label}</span>
        {def.control === 'date' ? (
          <DateInput value={value[0]?.u ?? ''} label={def.label} onChange={(d) => onChange(d ? [{ u: d, c: d }] : [])} />
        ) : (
          <input className={inputCls} type="datetime-local" aria-invalid={!!message} value={value[0]?.u ?? ''}
            onChange={(e) => onChange(e.target.value ? [{ u: e.target.value, c: e.target.value }] : [])} />
        )}
        {message ? <span className="mt-1 block text-xs text-danger">{message}</span> : formulaNote}
      </label>
    );
  }
  const [q, setQ] = useState('');
  const choices = useQuery({
    queryKey: ['schedule-choices', src, JSON.stringify(where ?? [])],
    queryFn: async (): Promise<ParamValue[]> => {
      if (!src) return [];
      if (src.type === 'static') return src.values.map((v) => ({ u: v, c: v }));
      if (src.type === 'olap') return (await olapApi.members(src.catalog, src.cube, src.level, undefined, 1000)).members.map((m) => ({ u: m.u, c: m.c }));
      return (await metaApi.values(src.domain, src.model, src.column, undefined, 1000, where)).values.map((v) => ({ u: String(v), c: String(v) }));
    },
    enabled: !!src && listOp,
    staleTime: 10 * 60_000,
  });
  const label = def.mode === 'exclude' ? tx('schedule.excluded', { label: def.label }) : def.label;
  const all = useMemo(() => {
    // keep saved / chosen values visible even if the member list no longer has them
    const list = [...(choices.data ?? [])];
    for (const v of value) if (!list.some((x) => x.u === v.u)) list.unshift(v);
    return list;
  }, [choices.data, value]);
  const shown = q ? all.filter((v) => v.c.toLowerCase().includes(q.toLowerCase())) : all;

  if (!src || !listOp) {
    return (
      <div>
        <span className="mb-1 block text-xs font-medium text-ink">{label}</span>
        <input
          className={inputCls}
          value={value.map((v) => v.c).join(', ')}
          onChange={(e) => onChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean).map((s) => ({ u: s, c: s })))}
          placeholder={def.allowAll ? tx('schedule.all') : tx('schedule.commaSeparated')}
          aria-label={label}
        />
      </div>
    );
  }
  const has = (v: ParamValue) => value.some((x) => x.u === v.u);
  return (
    <div>
      <span className="mb-1 flex items-baseline justify-between text-xs font-medium text-ink">
        {label}
        <span className="font-normal text-ink-faint">{value.length ? tx('schedule.selected', { count: value.length }) : def.allowAll ? tx('schedule.all') : tx('schedule.none')}</span>
      </span>
      <div className="rounded-md border border-line">
        {all.length > 8 && <input className="w-full border-b border-line bg-transparent px-2 py-1 text-xs outline-none" placeholder={tx('schedule.search')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tx('schedule.searchIn', { label: def.label })} />}
        <div className="max-h-32 overflow-auto px-2 py-1">
          {choices.isLoading && <Spinner />}
          {def.allowAll && (
            <label className="flex cursor-pointer items-center gap-2 py-0.5 text-xs"><input type="checkbox" checked={!value.length} onChange={() => onChange([])} /> {tx('schedule.all')}</label>
          )}
          {shown.map((v) => (
            <label key={v.u} className="flex cursor-pointer items-center gap-2 py-0.5 text-xs">
              <input type="checkbox" checked={has(v)} onChange={() => onChange(has(v) ? value.filter((x) => x.u !== v.u) : [...value, v])} /> <span className="truncate">{v.c}</span>
            </label>
          ))}
          {choices.error && <span className="text-xs text-danger">{(choices.error as Error).message}</span>}
        </div>
      </div>
    </div>
  );
}
