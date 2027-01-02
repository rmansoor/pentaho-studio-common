/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { commonTexts } from '../i18n/common';
import {
  currentLanguage,
  currentLocale,
  format,
  languageOf,
  loadLanguage,
  missingTexts,
  PSEUDO,
  pseudo,
  placeholderMismatches,
  placeholdersOf,
  resetLanguage,
  texts,
} from './i18n';
import { alertProblem, scheduleProblem } from './schedule';

afterEach(() => {
  resetLanguage('en');
  vi.unstubAllGlobals();
});

describe('the Studio pages in the user’s language (CWBA-451)', () => {
  it('reads the language from a locale; nonsense is English', () => {
    expect(languageOf('de_DE')).toBe('de');
    expect(languageOf('de-AT')).toBe('de');
    expect(languageOf('fr')).toBe('fr');
    expect(languageOf('<html>')).toBe('en');
    expect(languageOf(undefined)).toBe('en');
  });

  it('fills placeholders and plurals, with numbers in the locale', () => {
    expect(format('Hello {name}', { name: 'Ann' })).toBe('Hello Ann');
    expect(format('{count, plural, one {# row} other {# rows}}', { count: 1 })).toBe('1 row');
    expect(format('{count, plural, =0 {No rows} one {# row} other {# rows}}', { count: 0 })).toBe('No rows');
    expect(format('{count, plural, one {# row of {table}} other {# rows of {table}}}', { count: 1200, table: 'Sales' }, 'de-DE')).toBe(
      '1.200 rows of Sales',
    );
    expect(format('missing {x} stays empty')).toBe('missing  stays empty');
  });

  it('shows the language’s text, and English where a language has none', () => {
    const t = texts({ a: 'One', b: { c: 'Two {n}' } }, { de: { a: 'Eins', b: { c: '' } } });
    expect(t('a')).toBe('One');
    resetLanguage('de');
    expect(t('a')).toBe('Eins');
    expect(t('b.c', { n: 2 })).toBe('Two 2');
    resetLanguage('fr-FR');
    expect(t('a')).toBe('One');
    expect(currentLocale()).toBe('fr-FR');
  });

  it('takes the language from the server once, and keeps the current one when the answer isn’t a locale', async () => {
    const fetch = vi.fn(async () => new Response('de_CH'));
    vi.stubGlobal('fetch', fetch);
    resetLanguage('en');
    expect(await loadLanguage()).toBe('de');
    expect(await loadLanguage()).toBe('de');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(currentLocale()).toBe('de-CH');
    expect(document.documentElement.lang).toBe('de');

    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Sign in</html>')));
    resetLanguage('en');
    expect(await loadLanguage()).toBe('en');
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    resetLanguage('de');
    expect(await loadLanguage()).toBe('de');
    expect(currentLanguage()).toBe('de');
  });

  it('finds missing texts and differing placeholders', () => {
    expect(missingTexts({ a: 'x', b: { c: 'y', d: 'z' } }, { a: 'X', b: { c: ' ' } })).toEqual(['b.c', 'b.d']);
    expect(placeholdersOf('{count, plural, one {# of {total}} other {# of {total}}} for {name}')).toEqual(['count', 'name', 'total']);
    expect(placeholderMismatches({ a: 'Hi {name}' }, { a: 'Hallo {nme}' })).toEqual(['a']);
  });

  it('has every shared text in each language, with the same placeholders', () => {
    for (const [language, catalog] of Object.entries(commonTexts.others)) {
      expect(missingTexts(commonTexts.en, catalog), language).toEqual([]);
      expect(placeholderMismatches(commonTexts.en, catalog), language).toEqual([]);
    }
    expect(Object.keys(commonTexts.others).sort()).toEqual(['de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pt-BR', 'zh-CN', 'zh-TW']);
  });

  it('says what is wrong with a schedule in German', () => {
    resetLanguage('de');
    const form = { name: '', repeat: 'weekly' as const, startDate: '2026-12-22', time: '07:00', weekdays: [2], dayOfMonth: 1, outputFolder: '/home', email: { enabled: false, to: '', subject: '', message: '' } };
    expect(scheduleProblem(form)).toBe('Geben Sie dem Zeitplan einen Namen.');
    expect(alertProblem({ enabled: true, key: 'm', op: 'LT', value: 'x', scope: 'any' })).toBe('Der Schwellenwert des Alarms muss eine Zahl sein.');
  });
});

describe('the languages the user chose (CWBA-54)', () => {
  afterEach(() => resetLanguage('en'));

  it('maps Chinese locales to Simplified Chinese, and Traditional Chinese to Traditional Chinese, never Simplified (CWBA-1461)', () => {
    for (const l of ['zh', 'zh_CN', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-CN']) expect(languageOf(l), l).toBe('zh-CN');
    for (const l of ['zh_TW', 'zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-TW']) expect(languageOf(l), l).toBe('zh-TW');
    expect(languageOf('es_MX')).toBe('es');
    expect(languageOf('fr-CA')).toBe('fr');
    for (const l of ['pt', 'pt_BR', 'pt-PT']) expect(languageOf(l), l).toBe('pt-BR');
    resetLanguage('zh_TW');
    expect(currentLanguage()).toBe('zh-TW');
    expect(currentLocale()).toBe('zh-TW');
    expect(commonTexts('ui.close')).toBe('關閉');
    resetLanguage('zh_CN');
    expect(commonTexts('ui.close')).toBe('关闭');
    expect(commonTexts('schedule.selected', { count: 3 })).toBe('已选择 3 项');
  });

  it('shows Spanish and French, with plurals', () => {
    resetLanguage('es_ES');
    expect(commonTexts('schedule.selected', { count: 1 })).toBe('1 seleccionado');
    expect(commonTexts('schedule.selected', { count: 2 })).toBe('2 seleccionados');
    resetLanguage('fr_FR');
    expect(commonTexts('schedule.searchIn', { label: 'Pays' })).toBe('Rechercher dans Pays');
  });

  it('marks every machine translation as not reviewed', async () => {
    for (const language of ['es', 'fr', 'zh-CN', 'ja', 'zh-TW', 'it', 'ko', 'nl', 'pt-BR']) {
      const m = (await import(`../i18n/${language}/common.ts`)) as { reviewed: boolean };
      expect(m.reviewed, language).toBe(false);
    }
  });

  it('makes pseudo-locale texts longer and accented, keeping placeholders and plurals', () => {
    expect(languageOf('qps-ploc')).toBe(PSEUDO);
    expect(pseudo('Close')).toBe('⟦Çľóšé~~⟧');
    expect(pseudo('Search {label}')).toBe('⟦Šéáŕçĥ {label}~~~⟧');
    resetLanguage('qps_PLOC');
    expect(commonTexts('schedule.searchIn', { label: 'Region' })).toBe('⟦Šéáŕçĥ Region~~~⟧');
    const selected = commonTexts('schedule.selected', { count: 2 });
    expect(selected.startsWith('⟦2 šéľéçţéď')).toBe(true);
    expect(selected.endsWith('~⟧')).toBe(true);
  });
});
