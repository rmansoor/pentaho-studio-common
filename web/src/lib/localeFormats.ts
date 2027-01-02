/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { currentLocale } from './i18n';

/**
 * CWBA-1463: what follows the viewer's locale besides the texts: the first day of the week, month and day names, and
 * how a CSV file separates values and writes decimals. Numbers, dates and names use the viewer's locale; report texts
 * stay as the author wrote them.
 */

/** Regions whose week starts on Sunday (CLDR), for browsers without Intl.Locale weekInfo. */
const SUNDAY = new Set(['US', 'CA', 'MX', 'BR', 'JP', 'KR', 'TW', 'HK', 'IL', 'IN', 'PH', 'SA', 'ZA', 'AU', 'CO', 'PE', 'VE', 'GT', 'DO', 'PR', 'TH', 'ID']);
const SATURDAY = new Set(['AE', 'AF', 'BH', 'DJ', 'DZ', 'EG', 'IQ', 'IR', 'JO', 'KW', 'LY', 'OM', 'QA', 'SD', 'SY']);

/** The locale with its likely region ("de" -> "de-DE", "ja" -> "ja-JP"). */
function withRegion(locale: string): Intl.Locale {
  try {
    return new Intl.Locale(locale).maximize();
  } catch {
    return new Intl.Locale('en-US');
  }
}

/** The first day of the week: 0 Sunday … 6 Saturday. de-DE, fr-FR, zh-CN: Monday; en-US, ja-JP: Sunday. */
export function firstDayOfWeek(locale: string = currentLocale()): number {
  const l = withRegion(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
  const info = typeof l.getWeekInfo === 'function' ? l.getWeekInfo() : l.weekInfo;
  if (info && typeof info.firstDay === 'number') return info.firstDay % 7; // 7 = Sunday
  const region = l.region ?? '';
  return SUNDAY.has(region) ? 0 : SATURDAY.has(region) ? 6 : 1;
}

/** The twelve month names in the locale: January … December ("1月" … in Japanese). */
export function monthNames(locale: string = currentLocale(), width: 'long' | 'short' = 'long'): string[] {
  const f = new Intl.DateTimeFormat(locale, { month: width, timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, m) => f.format(Date.UTC(2021, m, 1)));
}

/** The seven day names, the locale's first day first. */
export function weekdayNames(locale: string = currentLocale(), width: 'long' | 'short' | 'narrow' = 'short'): string[] {
  const f = new Intl.DateTimeFormat(locale, { weekday: width, timeZone: 'UTC' });
  const first = firstDayOfWeek(locale);
  // 2021-01-03 was a Sunday
  return Array.from({ length: 7 }, (_, i) => f.format(Date.UTC(2021, 0, 3 + ((first + i) % 7))));
}

/** The locale's decimal mark: "." (en-US, ja-JP, zh-CN) or "," (de-DE, fr-FR, es-ES). */
export function decimalMark(locale: string = currentLocale()): string {
  return new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.';
}

export interface CsvStyle {
  /** Between values: "," or, where the decimal mark is a comma, ";" (what spreadsheets there expect). */
  delimiter: ',' | ';';
  /** The decimal mark numbers are written with. */
  decimal: '.' | ',';
}

/** How a CSV file for this locale separates values and writes decimals. */
export function csvStyle(locale: string = currentLocale()): CsvStyle {
  return decimalMark(locale) === ',' ? { delimiter: ';', decimal: ',' } : { delimiter: ',', decimal: '.' };
}

/** The neutral CSV style, for files meant for another program rather than a person's spreadsheet. */
export const PLAIN_CSV: CsvStyle = { delimiter: ',', decimal: '.' };
