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

const DAYS = [
  { v: 2, l: 'Mon' },
  { v: 3, l: 'Tue' },
  { v: 4, l: 'Wed' },
  { v: 5, l: 'Thu' },
  { v: 6, l: 'Fri' },
  { v: 7, l: 'Sat' },
  { v: 1, l: 'Sun' },
];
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
  onFormat,
  formats = [{ value: 'pdf', label: 'PDF' }, { value: 'csv', label: 'CSV' }],
  params = [],
  alertFields,
  toggles = [],
}: {
  open: boolean;
  onClose: () => void;
  path: string | null;
  title: string;
  /** Omitted for dashboards, which are always PDF. */
  format?: ScheduleFormat;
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
  const paramKey = params.map((p) => p.name).join('|');
  useEffect(() => {
    if (!open) return;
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
    ? 'Save the file first: schedules run the saved version.'
    : scheduleProblem(f) ?? (emptyParam ? `Pick at least one value for ${emptyParam.label}.` : null) ?? invalidParam ?? (alertFields ? alertProblem(alert) : null);
  const alertValueUntouched = !valueTouched && alert.enabled && alert.value.trim() === '' && problem === (alertFields ? alertProblem(alert) : null);
  const shownProblem = alertValueUntouched ? null : problem;
  const set = (p: Partial<ScheduleForm>) => setF((x) => ({ ...x, ...p }));
  const ext = format ?? 'pdf';

  const submit = async () => {
    if (problem || !path) return;
    setBusy(true);
    try {
      const owner = await currentUser();
      const extra = [...studioJobParams(params, values, alertFields ? alert : null, alertFields ?? []), ...toggleJobParams(toggles, on, format)];
      const body = buildScheduleRequest(f, path, owner, `${f.name}.${ext}`, extra);
      await createSchedule(body);
      toast(
        alert.enabled && alertFields
          ? `Alert “${f.name}” created. It delivers to ${f.outputFolder}${f.email.enabled ? ' and by email' : ''} only when the condition holds.`
          : `Scheduled “${f.name}”. Output goes to ${f.outputFolder}${f.email.enabled ? ' and by email' : ''}.`,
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
      title="Schedule"
      description="Runs this file on the server on a timetable and saves the result, optionally emailing it. Manage schedules in the console’s Schedules page."
      width={600}
      footer={
        <>
          <span className="mr-auto self-center text-xs text-danger">{shownProblem}</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!!problem || busy} onClick={submit}>{busy ? 'Scheduling…' : alert.enabled && alertFields ? 'Create alert' : 'Create schedule'}</Button>
        </>
      }
    >
      <Field label="Schedule name"><input className={inputCls} value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Repeat">
          <Select value={f.repeat} onChange={(repeat: Repeat) => set({ repeat })} options={[{ value: 'once', label: 'Once' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} />
        </Field>
        <Field label={f.repeat === 'once' ? 'Date' : 'Starting'}><input className={inputCls} type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field>
        <Field label="Time"><input className={inputCls} type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} /></Field>
      </div>
      {f.repeat === 'weekly' && (
        <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label="Days of the week">
          {DAYS.map((d) => (
            <button key={d.v} className={cx('rounded-full border px-3 py-1 text-xs font-medium', f.weekdays.includes(d.v) ? 'border-accent bg-accent text-white' : 'border-line hover:bg-sunken')} onClick={() => set({ weekdays: f.weekdays.includes(d.v) ? f.weekdays.filter((x) => x !== d.v) : [...f.weekdays, d.v] })}>
              {d.l}
            </button>
          ))}
        </div>
      )}
      {f.repeat === 'monthly' && <Field label="Day of month"><input className={cx(inputCls, 'w-24')} inputMode="numeric" value={f.dayOfMonth} onChange={(e) => set({ dayOfMonth: Number(e.target.value) || 0 })} /></Field>}
      <div className={cx('grid gap-2', format && onFormat ? 'grid-cols-[1fr_140px]' : 'grid-cols-1')}>
        <Field label="Save output to folder"><input className={cx(inputCls, 'font-mono text-xs')} value={f.outputFolder} onChange={(e) => set({ outputFolder: e.target.value })} /></Field>
        {format && onFormat && <Field label="Format"><Select value={format} onChange={onFormat} options={formats} /></Field>}
      </div>
      {toggles.filter((t) => toggleShown(t, format)).map((t) => (
        <div key={t.param} className="mb-3">
          <Toggle checked={!!on[t.param]} onChange={(v) => setOn((x) => ({ ...x, [t.param]: v }))} label={t.label} />
          {t.hint && <p className="mt-1 text-xs text-ink-soft">{t.hint}</p>}
        </div>
      ))}

      {params.length > 0 && (
        <section className="mb-3 rounded-lg border border-line p-3" aria-label="Parameters">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-medium uppercase tracking-wide text-ink-soft">Values for this schedule</span>
            <button className="text-xs text-ink-soft hover:text-accent" onClick={() => setValues(Object.fromEntries(params.map((p) => [p.name, p.values])))}>Reset to saved</button>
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
        <section className="mb-3 rounded-lg border border-line p-3" aria-label="Alert">
          <Toggle checked={alert.enabled} onChange={(enabled) => setAlert((a) => ({ ...a, enabled }))} label="Only deliver when a condition is met (alert)" />
          {alert.enabled && (
            <>
              <div className="mt-2 grid grid-cols-[1.4fr_1.2fr_70px_1fr] gap-2">
                <Field label="Check">
                  <Select value={alert.scope} onChange={(scope: AlertScope) => setAlert((a) => ({ ...a, scope }))} options={[{ value: 'any', label: 'Any row' }, { value: 'all', label: 'Every row' }, { value: 'total', label: 'Grand total' }, { value: 'rows', label: 'Number of rows' }]} />
                </Field>
                {alert.scope !== 'rows' ? (
                  <Field label="Of">
                    <Select value={alert.key} onChange={(key: string) => setAlert((a) => ({ ...a, key }))} options={alertFields.map((x) => ({ value: x.key, label: x.label }))} />
                  </Field>
                ) : (
                  <div />
                )}
                <Field label="Is"><Select value={alert.op} onChange={(op: AlertOp) => setAlert((a) => ({ ...a, op }))} options={OPS} /></Field>
                <Field label="Value"><input className={inputCls} inputMode="decimal" value={alert.value} onChange={(e) => setAlert((a) => ({ ...a, value: e.target.value }))} onBlur={() => setValueTouched(true)} placeholder="0" /></Field>
              </div>
              <p className="text-xs text-ink-faint">
                Each run checks the data first. When the condition is not met, nothing is saved or emailed. When it is, the result is delivered as usual
                and the email starts with which rows matched.
              </p>
            </>
          )}
        </section>
      )}

      <div className="rounded-lg border border-line p-3">
        <Toggle checked={f.email.enabled} onChange={(enabled) => set({ email: { ...f.email, enabled } })} label="Also email the result" />
        {f.email.enabled && (
          <div className="mt-2">
            <Field label="To" hint="Separate several addresses with commas. Uses the server’s mail settings."><input className={inputCls} value={f.email.to} onChange={(e) => set({ email: { ...f.email, to: e.target.value } })} placeholder="team@example.com" /></Field>
            <Field label="Subject"><input className={inputCls} value={f.email.subject} onChange={(e) => set({ email: { ...f.email, subject: e.target.value } })} placeholder={f.name} /></Field>
            <Field label="Message"><textarea className={cx(inputCls, 'h-16 py-1.5')} value={f.email.message} onChange={(e) => set({ email: { ...f.email, message: e.target.value } })} /></Field>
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
  const formulaNote = def.defaultFormula ? <span className="mt-1 block text-[11px] text-ink-faint">Default: {def.defaultFormula} — evaluated at each run unless you set a value here.</span> : null;
  if (def.control === 'date' || def.control === 'datetime') {
    return (
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink">{def.label}</span>
        <input className={inputCls} type={def.control === 'datetime' ? 'datetime-local' : 'date'} aria-invalid={!!message} value={value[0]?.u ?? ''}
          onChange={(e) => onChange(e.target.value ? [{ u: e.target.value, c: e.target.value }] : [])} />
        {message ? <span className="mt-1 block text-[11px] text-danger">{message}</span> : formulaNote}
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
  const label = `${def.label}${def.mode === 'exclude' ? ' (excluded)' : ''}`;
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
          placeholder={def.allowAll ? 'All' : 'Comma-separated values'}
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
        <span className="font-normal text-ink-faint">{value.length ? `${value.length} selected` : def.allowAll ? 'All' : 'none'}</span>
      </span>
      <div className="rounded-md border border-line">
        {all.length > 8 && <input className="w-full border-b border-line bg-transparent px-2 py-1 text-xs outline-none" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Search ${def.label}`} />}
        <div className="max-h-32 overflow-auto px-2 py-1">
          {choices.isLoading && <Spinner />}
          {def.allowAll && (
            <label className="flex cursor-pointer items-center gap-2 py-0.5 text-xs"><input type="checkbox" checked={!value.length} onChange={() => onChange([])} /> All</label>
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
