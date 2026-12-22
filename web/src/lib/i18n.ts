import { CONTEXT } from './api';

/*
 * CWBA-451: the Studio pages in the language the user chose in the Helix console.
 *
 * The language is the user's Pentaho locale (GET /api/system/locale), as in the console. A plugin awaits
 * loadLanguage() once before it renders; until then, and when the server can't be asked, the texts are English.
 *
 * Texts are plain objects, English first, then one object per other language ({de: …}, later more), each with the
 * English one's shape: the compiler says when a text is missing, and missingTexts() lets a test say it too. A
 * language with no texts shows English. A text may hold {name} placeholders and
 * {count, plural, one {…} other {…}} with # for the number.
 */

/** A language code: "en", "de", … (the first part of a locale, lower case). */
export type Language = string;

/** Nested texts: every leaf is a string. */
export type Catalog = { readonly [key: string]: string | Catalog };
/** The same keys as T, with any strings. */
export type Shape<T> = { readonly [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
/** "a.b.c" for every leaf of T. */
export type TextKey<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${TextKey<T[K]>}`;
}[keyof T & string];
export type Values = Record<string, string | number | null | undefined>;

const LOCALE = /^[a-z]{2,3}([_-][A-Za-z0-9]+)*$/i;

/** "de-DE", "de_AT", "de" -> "de"; "" or nonsense -> "en". */
export function languageOf(locale: string | null | undefined): Language {
  const l = (locale ?? '').trim();
  return LOCALE.test(l) ? l.split(/[-_]/)[0]!.toLowerCase() : 'en';
}

let language: Language = 'en';
let locale = 'en-US';

/** The language the Studio pages show texts in when they have them. */
export const currentLanguage = (): Language => language;
/** The BCP 47 locale for Intl formatters ("de-DE"). */
export const currentLocale = (): string => locale;

/** Sets the language from a locale (loadLanguage, and tests). */
export function setLanguage(next: string): Language {
  language = languageOf(next);
  const normalized = next.trim().replace(/_/g, '-');
  let resolved = language;
  try {
    resolved = Intl.getCanonicalLocales(LOCALE.test(normalized) ? normalized : language)[0] ?? language;
  } catch {
    // keep the language alone
  }
  locale = resolved.includes('-') ? resolved : (new Intl.Locale(resolved).maximize().toString() || resolved);
  if (typeof document !== 'undefined') document.documentElement.lang = language;
  return language;
}

// English until a page calls loadLanguage(): a page that doesn't yet has no texts in other languages, and shouldn't
// show its shared parts in one

let loading: Promise<Language> | null = null;

/** Reads the user's language from the server, once; keeps the current one (English at first) when that fails. */
export function loadLanguage(): Promise<Language> {
  loading ??= fetch(`${CONTEXT}/api/system/locale`, { credentials: 'same-origin' })
    .then(async (r) => (r.ok ? (await r.text()).trim() : ''))
    .then((l) => (LOCALE.test(l) ? setLanguage(l) : language))
    .catch(() => language);
  return loading;
}

/** For tests: forget the loaded language and set one. */
export function resetLanguage(next = 'en') {
  loading = null;
  setLanguage(next);
}

function lookup(catalog: Catalog | undefined, key: string): string | undefined {
  let node: string | Catalog | undefined = catalog;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' && node ? node : undefined;
}

/** The end of the {…} group that starts at `open`. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/** Fills {name} and {count, plural, one {…} other {…}} (also =0 {…}); # is the number. */
export function format(text: string, values: Values = {}, forLocale = locale): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) {
      out += text.slice(i);
      break;
    }
    out += text.slice(i, open);
    const end = closing(text, open);
    if (end < 0) {
      out += text.slice(open);
      break;
    }
    const inner = text.slice(open + 1, end);
    const plural = /^\s*(\w+)\s*,\s*plural\s*,/.exec(inner);
    if (plural) {
      const n = Number(values[plural[1]!] ?? 0);
      const branches = new Map<string, string>();
      let rest = inner.slice(plural[0].length);
      for (;;) {
        const m = /^\s*(=\d+|zero|one|two|few|many|other)\s*\{/.exec(rest);
        if (!m) break;
        const start = m[0].length - 1;
        const stop = closing(rest, start);
        if (stop < 0) break;
        branches.set(m[1]!, rest.slice(start + 1, stop));
        rest = rest.slice(stop + 1);
      }
      const chosen = branches.get(`=${n}`) ?? branches.get(new Intl.PluralRules(forLocale).select(n)) ?? branches.get('other') ?? '';
      out += format(chosen.replace(/#/g, new Intl.NumberFormat(forLocale).format(n)), values, forLocale);
    } else {
      const value = values[inner.trim()];
      out += value == null ? '' : typeof value === 'number' ? new Intl.NumberFormat(forLocale).format(value) : value;
    }
    i = end + 1;
  }
  return out;
}

/**
 * The texts of one part of a page: t(key, values) in the current language, English where that language has no text.
 * `others` holds one object per language ({de: …}), each with the English one's shape.
 */
export function texts<T extends Catalog>(en: T, others: { readonly [language: string]: Shape<T> }) {
  const t = (key: TextKey<T>, values?: Values): string =>
    format(lookup(others[language] as Catalog | undefined, key) ?? lookup(en, key) ?? key, values);
  return Object.assign(t, { en: en as Catalog, others: others as { readonly [language: string]: Catalog } });
}

/** The keys with an English text but none in `other` (missing or empty). */
export function missingTexts(en: Catalog, other: Catalog, prefix = ''): string[] {
  const missing: string[] = [];
  for (const [k, v] of Object.entries(en)) {
    const key = prefix ? `${prefix}.${k}` : k;
    const o = other[k];
    if (typeof v === 'string') {
      if (typeof o !== 'string' || !o.trim()) missing.push(key);
    } else if (o === undefined || typeof o === 'string') {
      missing.push(key);
    } else {
      missing.push(...missingTexts(v, o, key));
    }
  }
  return missing;
}

/** The placeholders of a text: {name} and a plural's variable. */
export function placeholdersOf(text: string): string[] {
  const names = new Set<string>();
  for (const m of text.matchAll(/\{\s*(\w+)\s*(?=[,}])/g)) names.add(m[1]!);
  return [...names].sort();
}

/** Keys whose text in `other` uses other placeholders than the English one. */
export function placeholderMismatches(en: Catalog, other: Catalog, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(en)) {
    const key = prefix ? `${prefix}.${k}` : k;
    const o = other[k];
    if (typeof v === 'string') {
      if (typeof o === 'string' && placeholdersOf(v).join() !== placeholdersOf(o).join()) out.push(key);
    } else if (o !== undefined && typeof o !== 'string') {
      out.push(...placeholderMismatches(v, o, key));
    }
  }
  return out;
}
