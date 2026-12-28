/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { CONTEXT, pluginApi, send } from './api';
import type { FileKind, ParamValue, ScheduleFormat } from './types';
import { commonTexts as t } from '../i18n/common';
import { sharedTexts } from '../i18n/shared';

/**
 * Scheduler plugin REST (v1): POST {ctx}/plugin/scheduler-plugin/api/scheduler/job.
 * Encoding matches what the GWT and Helix schedule dialogs send:
 *  - once / daily  -> simpleJobTrigger { uiPassParam, repeatInterval (s), repeatCount, start* }
 *  - weekly / monthly -> cronJobTrigger { uiPassParam: "CRON", cronString, start* }
 *  Weekdays are Quartz numbers (SUN=1..SAT=7). startYear = year-1900, startMonth = month-1.
 *  Email goes in as _SCH_EMAIL_* job parameters; the owner as ActionAdapterQuartzJob-ActionUser.
 */
export type Repeat = 'once' | 'daily' | 'weekly' | 'monthly';

export interface ScheduleForm {
  name: string;
  repeat: Repeat;
  startDate: string; // yyyy-mm-dd
  time: string; // HH:mm
  weekdays: number[]; // 1..7, Sunday = 1
  dayOfMonth: number;
  outputFolder: string;
  email: { enabled: boolean; to: string; subject: string; message: string };
}

const param = (name: string, value: string) => ({ name, type: 'string', stringValue: [value] });

/**
 * A yes/no choice a document's schedule dialog can add (CWBA-500), e.g. "Plain rows only" for an analysis's CSV.
 * When it is on and shown, the schedule gets the job parameter {@code param} = "true"; the document's background
 * action reads it. Existing schedules have no such parameter, so they keep what they did.
 */
export interface ScheduleToggle {
  param: string;
  label: string;
  hint?: string;
  /** Shown only for these formats; all formats when omitted. */
  formats?: ScheduleFormat[];
}

/** The job parameters of the toggles that are on and shown for {@code format}. */
export function toggleJobParams(toggles: ScheduleToggle[], on: Record<string, boolean>, format: ScheduleFormat | undefined) {
  return toggles.filter((t) => on[t.param] && toggleShown(t, format)).map((t) => param(t.param, 'true'));
}

/** The format this schedule writes, as the job parameter the background actions read before the file's own default. */
export function formatJobParams(format: ScheduleFormat | undefined) {
  return format ? [param('outputFormat', format)] : [];
}

export function toggleShown(t: ScheduleToggle, format: ScheduleFormat | undefined) {
  return !t.formats || (format !== undefined && t.formats.includes(format));
}

/** Where a schedule parameter's choices come from. */
export type ParamSource =
  | { type: 'olap'; catalog: string; cube: string; level: string }
  | { type: 'meta'; domain: string; model: string; column: string }
  | { type: 'static'; values: string[] };

/** A value the schedule may set differently from the saved document (filter or dashboard parameter). */
export interface ScheduleParamDef {
  name: string;
  label: string;
  values: ParamValue[]; // saved defaults
  source?: ParamSource;
  /** Report filter operator: list operators pick values, the others take typed values. */
  op?: string;
  mode?: 'include' | 'exclude';
  /** Dashboard parameters: no values means All. */
  allowAll?: boolean;
  /** CWBA-103: the report prompt's control (date pickers for dates), its cascading parents (param names), */
  control?: string;
  dependsOn?: string[];
  /** a default formula the server evaluates at each run when the schedule keeps the saved value, */
  defaultFormula?: string;
  /** and its validation (a message, or null when the values are fine). */
  validate?: (values: string[]) => string | null;
}

export type AlertOp = 'GT' | 'GTE' | 'LT' | 'LTE' | 'EQ' | 'NEQ';
export type AlertScope = 'any' | 'all' | 'total' | 'rows';
export interface AlertForm {
  enabled: boolean;
  key: string;
  op: AlertOp;
  value: string;
  scope: AlertScope;
}
export interface AlertField {
  key: string;
  label: string;
}

const sameValues = (a: ParamValue[], b: ParamValue[]) => a.length === b.length && a.every((v, i) => v.u === b[i].u && v.c === b[i].c);

/** Job parameters for per-schedule values (only those that differ from the saved defaults) and an alert. */
export function studioJobParams(defs: ScheduleParamDef[], values: Record<string, ParamValue[]>, alert: AlertForm | null, fields: AlertField[]) {
  const changed = Object.fromEntries(defs.filter((d) => values[d.name] && !sameValues(values[d.name], d.values)).map((d) => [d.name, values[d.name]]));
  const out = [];
  if (Object.keys(changed).length) out.push(param('studioParams', JSON.stringify(changed)));
  if (alert?.enabled) {
    const label = alert.scope === 'rows' ? 'Rows' : fields.find((f) => f.key === alert.key)?.label ?? alert.key;
    out.push(param('studioAlert', JSON.stringify({ key: alert.scope === 'rows' ? null : alert.key, label, op: alert.op, value: Number(alert.value), scope: alert.scope })));
  }
  return out;
}

export function alertProblem(a: AlertForm): string | null {
  if (!a.enabled) return null;
  if (a.scope !== 'rows' && !a.key) return t('schedule.problem.alertWhat');
  if (a.value.trim() === '' || !Number.isFinite(Number(a.value))) return t('schedule.problem.alertNumber');
  return null;
}

/**
 * Seven-field Quartz cron (sec min hour day-of-month month day-of-week YEAR). The year field is
 * optional for Quartz, but the 11.1 scheduler's ComplexJobTrigger parser rejects six-field
 * expressions (ERROR_0001), and a bad trigger breaks getJobs for every user.
 */
export function cronFor(f: ScheduleForm): string {
  const [h, m] = f.time.split(':').map(Number);
  if (f.repeat === 'weekly') return `0 ${m} ${h} ? * ${[...new Set(f.weekdays)].sort((a, b) => a - b).join(',')} *`;
  return `0 ${m} ${h} ${f.dayOfMonth} * ? *`;
}

export function buildScheduleRequest(f: ScheduleForm, inputFile: string, owner: string, attachmentName: string, extra: ReturnType<typeof param>[] = []) {
  const [year, month, day] = f.startDate.split('-').map(Number);
  const [hour, minute] = f.time.split(':').map(Number);
  const start = { startHour: hour, startMin: minute, startYear: year - 1900, startMonth: month - 1, startDay: day };
  const trigger =
    f.repeat === 'once' || f.repeat === 'daily'
      ? {
          simpleJobTrigger: {
            uiPassParam: f.repeat === 'once' ? 'RUN_ONCE' : 'DAILY',
            repeatInterval: f.repeat === 'once' ? 0 : 86400,
            repeatCount: f.repeat === 'once' ? 0 : -1,
            ...start,
            endTime: null,
          },
        }
      : { cronJobTrigger: { uiPassParam: 'CRON', cronString: cronFor(f), ...start, endTime: null } };
  const email = f.email.enabled
    ? [
        param('_SCH_EMAIL_TO', f.email.to.trim()),
        param('_SCH_EMAIL_CC', ''),
        param('_SCH_EMAIL_BCC', ''),
        param('_SCH_EMAIL_SUBJECT', f.email.subject.trim() || f.name),
        param('_SCH_EMAIL_MESSAGE', f.email.message.trim()),
        param('_SCH_EMAIL_ATTACHMENT_NAME', attachmentName),
      ]
    : [];
  return {
    jobName: f.name.trim(),
    inputFile,
    outputFile: f.outputFolder,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    ...trigger,
    jobParameters: [...email, ...extra, param('ActionAdapterQuartzJob-ActionUser', owner)],
  };
}

export function scheduleProblem(f: ScheduleForm): string | null {
  if (!f.name.trim()) return t('schedule.problem.name');
  if (/[\\/:*?"<>|]/.test(f.name)) return t('schedule.problem.nameChars');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.startDate) || !/^\d{2}:\d{2}$/.test(f.time)) return t('schedule.problem.start');
  if (f.repeat === 'weekly' && !f.weekdays.length) return t('schedule.problem.weekday');
  if (f.repeat === 'monthly' && !(f.dayOfMonth >= 1 && f.dayOfMonth <= 31)) return t('schedule.problem.dayOfMonth');
  if (!f.outputFolder.startsWith('/')) return t('schedule.problem.folder');
  if (f.email.enabled && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+(\s*[,;]\s*[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+)*$/.test(f.email.to.trim()))
    return t('schedule.problem.email');
  return null;
}

export async function createSchedule(body: unknown): Promise<string> {
  const res = await send('POST', `${CONTEXT}/plugin/scheduler-plugin/api/scheduler/job`, {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Accept: 'text/plain' },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(text && !text.startsWith('<') ? text : sharedTexts('schedule.failed', { status: String(res.status) }));
  return text; // job id
}

/**
 * Downloads a server-rendered export (PDF/CSV) of a Studio document.
 * @param choices the viewer's prompt choices by filter id (CWBA-408), which the server checks; [] means All
 */
export async function serverExport(format: 'pdf' | 'csv', file: { kind: FileKind }, fileName: string, chartPng?: string | null, choices?: Record<string, ParamValue[]>) {
  const res = await send('POST', `${pluginApi(file.kind)}/export/${format}`, {
    body: JSON.stringify({ file, chartPng: chartPng ?? null, ...(choices && Object.keys(choices).length ? { choices } : {}) }),
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    let msg = await res.text();
    try {
      msg = JSON.parse(msg).error ?? msg;
    } catch {
      /* text */
    }
    throw new Error(msg || sharedTexts('schedule.exportFailed', { status: String(res.status) }));
  }
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
