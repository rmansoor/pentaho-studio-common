import { afterEach, describe, expect, it, vi } from 'vitest';
import { commonTexts } from '../i18n/common';
import {
  currentLanguage,
  currentLocale,
  format,
  languageOf,
  loadLanguage,
  missingTexts,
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

  it('has every shared text in German, with the same placeholders', () => {
    for (const [language, catalog] of Object.entries(commonTexts.others)) {
      expect(missingTexts(commonTexts.en, catalog), language).toEqual([]);
      expect(placeholderMismatches(commonTexts.en, catalog), language).toEqual([]);
    }
    expect(Object.keys(commonTexts.others)).toContain('de');
  });

  it('says what is wrong with a schedule in German', () => {
    resetLanguage('de');
    const form = { name: '', repeat: 'weekly' as const, startDate: '2026-12-22', time: '07:00', weekdays: [2], dayOfMonth: 1, outputFolder: '/home', email: { enabled: false, to: '', subject: '', message: '' } };
    expect(scheduleProblem(form)).toBe('Geben Sie dem Zeitplan einen Namen.');
    expect(alertProblem({ enabled: true, key: 'm', op: 'LT', value: 'x', scope: 'any' })).toBe('Der Schwellenwert des Alarms muss eine Zahl sein.');
  });
});
