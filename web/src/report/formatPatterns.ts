/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { reportEditorTexts as t, type en } from '../i18n/reportEditors';
import type { TextKey } from '../lib/i18n';

/** The format editor's model (RD-2.4, CWBA-242): which kind of pattern an element has, presets and sample values. */
export type FormatKind = 'number' | 'date' | 'message';

export interface FormatPreset { label: string; pattern: string }

/** A preset whose label is read in the user's language (CWBA-54); its pattern stays the same. */
const preset = <K extends FormatKind>(kind: K, key: keyof (typeof en)['presets'][K] & string, pattern: string): FormatPreset =>
  Object.defineProperties({} as FormatPreset, {
    label: { enumerable: true, get: () => t(`presets.${kind}.${key}` as TextKey<typeof en>) },
    pattern: { enumerable: true, writable: true, value: pattern },
  });

export const PRESETS: Record<FormatKind, FormatPreset[]> = {
  number: [
    preset('number', 'whole', '#,##0'),
    preset('number', 'twoDecimals', '#,##0.00'),
    preset('number', 'currency', '$ #,##0.00;($ #,##0.00)'),
    preset('number', 'negativeBrackets', '#,##0;(#,##0)'),
    preset('number', 'percent', '0%'),
    preset('number', 'percentOneDecimal', '0.0%'),
    preset('number', 'unit', "#,##0 'units'"),
    preset('number', 'scientific', '0.00E0'),
  ],
  date: [
    preset('date', 'iso', 'yyyy-MM-dd'),
    preset('date', 'us', 'MM/dd/yyyy'),
    preset('date', 'dayMonthYear', 'dd MMM yyyy'),
    preset('date', 'long', 'MMMM dd, yyyy'),
    preset('date', 'weekday', 'EEEE, MMMM d, yyyy'),
    preset('date', 'time', 'HH:mm'),
    preset('date', 'dateTime', 'yyyy-MM-dd HH:mm:ss'),
    preset('date', 'monthYear', 'MMMM yyyy'),
  ],
  message: [
    preset('message', 'field', '$(FIELD)'),
    preset('message', 'number', '$(FIELD, number, #,##0.00)'),
    preset('message', 'date', '$(FIELD, date, MMMM dd, yyyy)'),
  ],
};

/** A Report Designer message's fields: "$(NAME)" or "$(NAME, date|number|..., format)". */
export function messageFields(message: string): { field: string; type?: string; format?: string }[] {
  const out: { field: string; type?: string; format?: string }[] = [];
  for (const m of message.matchAll(/\$\(\s*([^,)]+?)\s*(?:,\s*([^,)]+?)\s*(?:,\s*([^)]*?))?)?\s*\)/g)) {
    out.push({ field: m[1], type: m[2]?.toLowerCase(), format: m[3]?.trim() || undefined });
  }
  return out;
}

export const today = () => new Date().toISOString().slice(0, 10);

/** Sample values for a message's fields, by the kind each is formatted as (kept when already given). */
export function messageSamples(pattern: string, given: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of messageFields(pattern)) {
    out[f.field] = given[f.field] ?? (f.type === 'number' ? '1234.5' : f.type === 'date' ? today() : f.field);
  }
  return out;
}
