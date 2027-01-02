/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, describe, expect, it } from 'vitest';
import { csvStyle, decimalMark, firstDayOfWeek, monthNames, weekdayNames } from './localeFormats';
import { formatNumber, formatValue } from './format';
import { PLAIN_CSV } from './localeFormats';
import { toCsv } from './export';
import { setLanguage } from './i18n';

afterEach(() => {
  setLanguage('en-US');
});

describe('the viewer locale (CWBA-1463)', () => {
  it('first day of the week', () => {
    expect(firstDayOfWeek('en-US')).toBe(0);
    expect(firstDayOfWeek('ja')).toBe(0);
    expect(firstDayOfWeek('de-DE')).toBe(1);
    expect(firstDayOfWeek('de')).toBe(1);
    expect(firstDayOfWeek('fr-FR')).toBe(1);
    expect(firstDayOfWeek('zh-CN')).toBe(1);
    expect(firstDayOfWeek('not a locale')).toBe(0);
  });

  it('month and day names in the language', () => {
    expect(monthNames('ja')[0]).toBe('1月');
    expect(monthNames('de-DE')[2]).toBe('März');
    expect(monthNames('fr-FR')[7]).toBe('août');
    expect(weekdayNames('en-US')[0]).toBe('Sun');
    expect(weekdayNames('de-DE', 'short')[0]).toMatch(/^Mo/);
    expect(weekdayNames('de-DE')).toHaveLength(7);
  });

  it('numbers follow the chosen language, not the browser: 1,234.5 and 1.234,5', () => {
    setLanguage('en-US');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    setLanguage('de-DE');
    expect(formatNumber(1234.5)).toBe('1.234,5');
    expect(formatNumber(1234.5, { category: 'number', decimals: 2 })).toBe('1.234,50');
    expect(formatNumber(0.125, { category: 'percent', decimals: 1 })).toBe('12,5%');
    expect(formatValue('2026-03-05', 'DATE', { date: 'long' } as never)).toBe('5. März 2026');
    setLanguage('ja');
    expect(formatValue('2026-03-05', 'DATE', { date: 'long' } as never)).toBe('2026年3月5日');
  });

  it('CSV: the list separator and decimal mark of the locale', () => {
    expect(decimalMark('de-DE')).toBe(',');
    expect(csvStyle('en-US')).toEqual({ delimiter: ',', decimal: '.' });
    expect(csvStyle('de-DE')).toEqual({ delimiter: ';', decimal: ',' });
    expect(csvStyle('fr-FR')).toEqual({ delimiter: ';', decimal: ',' });
    expect(csvStyle('ja')).toEqual({ delimiter: ',', decimal: '.' });
    setLanguage('de-DE');
    expect(toCsv(['Name', 'Umsatz'], [['A;B', 1234.5], ['C', 7]])).toBe('Name;Umsatz\r\n"A;B";1234,5\r\nC;7');
    expect(toCsv(['a', 'b'], [['x,y', 1.5]], PLAIN_CSV)).toBe('a,b\r\n"x,y",1.5');
    setLanguage('en-US');
    expect(toCsv(['a', 'b'], [['x,y', 1.5]])).toBe('a,b\r\n"x,y",1.5');
  });
});
