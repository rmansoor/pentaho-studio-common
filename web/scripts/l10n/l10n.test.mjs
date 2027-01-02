/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hashText, placeholders, readCatalog, setReviewed, textsOf, writeTexts } from './catalog.mjs';
import { readBundle, setBundleReviewed, writeBundle } from './properties.mjs';
import { buildMemory, check, exportRows, fromCsv, glossaryNotes, importRows, init, loadConfig, loadState, main, readProperties, toCsv } from './l10n.mjs';

const texts = (src) => Object.fromEntries(textsOf(src));

describe('readCatalog (CWBA-1458)', () => {
  it('reads nested texts in every quoting style, and leaves what is not a text', () => {
    const src = `/* licence */
import type { X } from '../x';
// a comment with export const nope = { a: 'b' }
export const en = {
  title: 'Title',
  "quoted key": "It's \\"here\\"",
  nested: { deep: { a: \`Template\`, b: 'a' + 'b' }, c: 'C' /* trailing */ },
  escape: 'Line\\nnext \\u00e9 \\\\',
  count: '{count, plural, one {# row} other {# rows}}',
  computed: someFunction('x'),
  ...spread,
  dynamic: \`Hi \${name}\`,
  num: 3,
};
export const other = texts(en, {});
`;
    const cat = readCatalog(src);
    expect(cat.export).toBe('en');
    expect(texts(src)).toEqual({
      title: 'Title',
      'quoted key': 'It\'s "here"',
      'nested.deep.a': 'Template',
      'nested.deep.b': 'ab',
      'nested.c': 'C',
      escape: 'Line\nnext é \\',
      count: '{count, plural, one {# row} other {# rows}}',
    });
    expect(cat.other.sort()).toEqual(['...', 'computed', 'dynamic', 'num']);
    expect(cat.reviewed).toBeNull();
  });

  it('takes the export named en, else the first, past a type annotation', () => {
    const src = `export const common: Shape<typeof en> & Record<'a', string> = { a: 'A' };\nexport const reviewed = false;\n`;
    expect(texts(src)).toEqual({ a: 'A' });
    expect(readCatalog(src).reviewed).toBe(false);
    expect(readCatalog(src).export).toBe('common');
  });
});

describe('writeTexts', () => {
  const base = `export const de = {
  a: 'A',
  group: {
    b: 'B', // a comment
  },
  last: 'L' // no comma
};
`;

  it('replaces texts in place and keeps comments and layout', () => {
    const out = writeTexts(base, new Map([['a', "l'A"], ['group.b', 'Bé']])).source;
    expect(out).toBe(base.replace("a: 'A'", "a: 'l\\'A'").replace("b: 'B'", "b: 'Bé'"));
  });

  it('adds missing texts to their object, and new objects, in the English order', () => {
    const order = ['a', 'group.b', 'group.c', 'fresh.x', 'fresh.y.z', 'last', 'zz'];
    const out = writeTexts(base, new Map([['zz', 'Z'], ['group.c', 'C'], ['fresh.y.z', 'Z2'], ['fresh.x', 'X']]), order).source;
    expect(texts(out)).toEqual({ a: 'A', 'group.b': 'B', 'group.c': 'C', last: 'L', 'fresh.x': 'X', 'fresh.y.z': 'Z2', zz: 'Z' });
    expect(out).toContain("    b: 'B', // a comment\n    c: 'C',\n  },");
    expect(out).toContain("last: 'L', // no comma");
  });

  it('adds to one-line and empty objects', () => {
    expect(texts(writeTexts(`export const x = { a: 'A' };`, new Map([['b', 'B']])).source)).toEqual({ a: 'A', b: 'B' });
    expect(texts(writeTexts(`export const x = { a: 'A', };`, new Map([['b', 'B']])).source)).toEqual({ a: 'A', b: 'B' });
    expect(texts(writeTexts(`export const x = {};`, new Map([['b.c', 'C'], ['d', 'D']])).source)).toEqual({ 'b.c': 'C', d: 'D' });
  });

  it('does not write where the file has a text instead of an object', () => {
    const out = writeTexts(`export const x = { a: 'A' };`, new Map([['a.b', 'B']]));
    expect(out.skipped).toEqual(['a.b']);
  });
});

describe('placeholders and markers', () => {
  it('finds arguments, also inside plural branches, and not quoted braces', () => {
    expect(placeholders('{count, plural, one {# row in {table}} other {# rows}} by {user}')).toEqual(['count', 'table', 'user']);
    expect(placeholders("Use '{' and '}' as is", { icu: true })).toEqual([]);
    // Studio's format() has no quoting
    expect(placeholders("'{value}' is not a number")).toEqual(['value']);
    expect(placeholders('No args')).toEqual([]);
  });

  it('marks a file a machine draft and clears the mark', () => {
    const src = `/* licence */\n\nimport type { X } from 'x';\n\nexport const de = { a: 'A' };\n`;
    const draft = setReviewed(src, false, 'Machine draft.');
    expect(draft).toContain('// Machine draft.');
    expect(draft).toMatch(/export const reviewed = false;\n$/);
    expect(readCatalog(draft).reviewed).toBe(false);
    expect(setReviewed(draft, true)).toBe(src);
  });

  it('hashes texts stably', () => {
    expect(hashText('Save')).toBe(hashText('Save'));
    expect(hashText('Save')).not.toBe(hashText('Save '));
    expect(hashText('保存')).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('the workflow on a small repository', () => {
  let dir;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function repo() {
    dir = mkdtempSync(join(tmpdir(), 'l10n-'));
    const i18n = join(dir, 'src/i18n');
    mkdirSync(join(i18n, 'de'), { recursive: true });
    writeFileSync(join(i18n, 'common.ts'), `import { texts } from '../lib';\nimport { common as de } from './de/common';\n\nexport const en = {\n  save: 'Save',\n  rows: '{count, plural, one {# row} other {# rows}}',\n  dialog: { title: 'Open "{name}"', cancel: 'Cancel' },\n};\nexport const commonTexts = texts(en, { de });\n`);
    writeFileSync(join(i18n, 'de/common.ts'), `import type { Shape } from '../../lib';\nimport type { en } from '../common';\n\n/** Deutsch. */\nexport const common: Shape<typeof en> = {\n  save: 'Speichern',\n  rows: '{count, plural, one {# Zeile} other {# Zeilen}}',\n  dialog: { title: '„{name}“ öffnen', cancel: 'Abbrechen' },\n};\n`);
    writeFileSync(join(i18n, 'index.ts'), `export const notACatalog = { a: 'A' };\n`);
    writeFileSync(join(dir, 'l10n.config.json'), JSON.stringify({ english: 'src/i18n/*.ts', translations: 'src/i18n/{lang}/{file}', languages: { de: 'complete', ja: 'preview' } }));
    return loadConfig(join(dir, 'l10n.config.json'));
  }

  it('passes a complete language, and fails it on one missing key', () => {
    const config = repo();
    expect(check(config).errors).toEqual([]);
    const de = join(dir, 'src/i18n/de/common.ts');
    writeFileSync(de, readFileSync(de, 'utf8').replace("  save: 'Speichern',\n", ''));
    const { errors } = check(config);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ lang: 'de', msg: 'missing: save' });
    const log = [];
    expect(main(['check', '--config', join(dir, 'l10n.config.json')], { log: (l) => log.push(l), error: (l) => log.push(l) })).toBe(1);
    expect(log.join('\n')).toMatch(/\bde\b.*missing: save/); // plain, or a GitHub annotation in CI
  });

  it('as a command through a link (a plugin runs it from node_modules/@studio/common), exits 1 on an error', () => {
    const config = repo();
    const link = join(dir, 'common');
    symlinkSync(resolve(__dirname, '../..'), link);
    const run = () => spawnSync(process.execPath, [join(link, 'scripts/l10n/l10n.mjs'), 'check'], { cwd: dir, encoding: 'utf8' });
    expect(run().status).toBe(0);
    expect(run().stdout).toContain('l10n check: no errors');
    const de = join(dir, 'src/i18n/de/common.ts');
    writeFileSync(de, readFileSync(de, 'utf8').replace("  save: 'Speichern',\n", ''));
    const failed = run();
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('missing: save');
    expect(config.languages.de).toBe('complete');
  });

  it('only warns for a preview language, and always fails differing placeholders', () => {
    const config = repo();
    const { warnings, summary } = check(config);
    expect(warnings.some((w) => w.lang === 'ja' && /no file: 4 texts missing/.test(w.msg))).toBe(true);
    expect(summary.find((s) => s.lang === 'ja')).toMatchObject({ level: 'preview', total: 4, missing: 4 });
    const de = join(dir, 'src/i18n/de/common.ts');
    writeFileSync(de, readFileSync(de, 'utf8').replace('„{name}“', '„{nom}“'));
    expect(check(config).errors.map((e) => e.msg)).toEqual(['dialog.title: placeholders {name} in English, {nom} here']);
  });

  it('round trip: exporting everything and importing it back changes nothing', () => {
    const config = repo();
    init(config);
    const before = readFileSync(join(dir, 'src/i18n/de/common.ts'), 'utf8');
    const rows = fromCsv(toCsv(exportRows(config, 'de', 'all')));
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.reviewed === 'yes' && r.status === 'done')).toBe(true);
    const { written, rejected } = importRows(config, 'de', rows);
    expect(rejected).toEqual([]);
    expect(written).toEqual(['src/i18n/de/common.ts']);
    expect(readFileSync(join(dir, 'src/i18n/de/common.ts'), 'utf8')).toBe(before);
  });

  it('a new language: export the new texts, import a machine draft, then the review', () => {
    const config = repo();
    const rows = exportRows(config, 'ja');
    expect(rows.map((r) => [r.key, r.status])).toEqual([['save', 'new'], ['rows', 'new'], ['dialog.title', 'new'], ['dialog.cancel', 'new']]);
    expect(rows.find((r) => r.key === 'dialog.title').notes).toBe('keep {name}');
    const ja = { save: '保存', rows: '{count, plural, other {# 行}}', 'dialog.title': '「{name}」を開く', 'dialog.cancel': 'キャンセル' };
    const filled = rows.map((r) => ({ ...r, translation: ja[r.key] }));
    expect(importRows(config, 'ja', fromCsv(toCsv(filled)), { draft: true }).rejected).toEqual([]);
    const file = readFileSync(join(dir, 'src/i18n/ja/common.ts'), 'utf8');
    expect(texts(file)).toEqual(ja);
    expect(file).toContain("import type { en } from '../common';"); // the shape of the German file
    expect(file).toContain('export const common: Shape<typeof en> = {');
    expect(readCatalog(file).reviewed).toBe(false);
    expect(check(config).errors).toEqual([]);
    expect(check(config).summary.find((s) => s.lang === 'ja')).toMatchObject({ missing: 0, drafts: 4 });
    // nothing new now; the review export has the four drafts
    expect(exportRows(config, 'ja')).toEqual([]);
    const review = exportRows(config, 'ja', 'review');
    expect(review).toHaveLength(4);
    // the reviewer fixes one text and marks all reviewed: the file loses its draft mark
    const reviewed = review.map((r) => ({ ...r, reviewed: 'yes', translation: r.key === 'save' ? '保存する' : r.translation }));
    importRows(config, 'ja', reviewed);
    const after = readFileSync(join(dir, 'src/i18n/ja/common.ts'), 'utf8');
    expect(readCatalog(after).reviewed).toBeNull();
    expect(texts(after).save).toBe('保存する');
    expect(Object.values(loadState(config, 'ja')['common.ts']).every((h) => !h.endsWith('*'))).toBe(true);
  });

  it('a changed English text is exported again and warned about; an outdated row is not imported', () => {
    const config = repo();
    init(config);
    const en = join(dir, 'src/i18n/common.ts');
    const old = exportRows(config, 'de', 'all').find((r) => r.key === 'save');
    writeFileSync(en, readFileSync(en, 'utf8').replace("save: 'Save'", "save: 'Save all'"));
    expect(exportRows(config, 'de').map((r) => [r.key, r.status, r.translation])).toEqual([['save', 'changed', 'Speichern']]);
    expect(check(config).warnings.some((w) => /save: the English changed/.test(w.msg))).toBe(true);
    const { rejected } = importRows(config, 'de', [{ ...old, translation: 'Alles speichern' }]);
    expect(rejected[0].why).toBe('the English changed since the export');
    expect(importRows(config, 'de', [{ ...old, english: 'Save all', translation: 'Alles speichern', reviewed: 'yes' }]).rejected).toEqual([]);
    expect(check(config).warnings.filter((w) => w.lang === 'de')).toEqual([]);
  });

  it('refuses a translation with other placeholders', () => {
    const config = repo();
    const row = exportRows(config, 'ja').find((r) => r.key === 'dialog.title');
    expect(importRows(config, 'ja', [{ ...row, translation: '開く' }]).rejected[0].why).toBe('placeholders {name} expected');
  });
});

describe('.properties bundles (CWBA-1507)', () => {
  const EN = '# SPDX-FileCopyrightText: 2026 CrossWalk Data\n# The New menu labels\nnewReport=Report\nnewDashboard=Dashboard for {0}\nrefresh=Refresh\n';
  const DE = '# SPDX-FileCopyrightText: 2026 CrossWalk Data\n# The New menu labels\nnewReport=Bericht\nnewDashboard=Dashboard f\\u00fcr {0}\nrefresh=Aktualisieren\n';
  let dir;
  afterEach(() => dir && rmSync(dir, { recursive: true, force: true }));

  /** A plugin: one TS catalog, and plugin/resources/messages*.properties next to frontend/. */
  function plugin({ fr = null } = {}) {
    dir = mkdtempSync(join(tmpdir(), 'l10n-props-'));
    mkdirSync(join(dir, 'frontend/src/i18n/de'), { recursive: true });
    mkdirSync(join(dir, 'plugin/resources'), { recursive: true });
    writeFileSync(join(dir, 'frontend/src/i18n/common.ts'), "export const en = { save: 'Save' };\n");
    writeFileSync(join(dir, 'frontend/src/i18n/de/common.ts'), "export const common = { save: 'Speichern' };\n");
    writeFileSync(join(dir, 'plugin/resources/messages.properties'), EN);
    writeFileSync(join(dir, 'plugin/resources/messages_de.properties'), DE);
    if (fr) writeFileSync(join(dir, 'plugin/resources/messages_fr.properties'), fr);
    writeFileSync(
      join(dir, 'frontend/l10n.config.json'),
      JSON.stringify({
        english: 'src/i18n/*.ts',
        translations: 'src/i18n/{lang}/{file}',
        languages: { de: 'complete', 'zh-CN': 'preview' },
        properties: [{ english: '../plugin/resources/messages.properties', translations: '../plugin/resources/messages_{locale}.properties' }],
      }),
    );
    return loadConfig(join(dir, 'frontend/l10n.config.json'));
  }

  it('reads entries with escapes, continuations and where each one ends', () => {
    const src = '# c\r\nA=Hello\\u00e9\r\nB : two \\\r\n  lines\r\n! bang\r\nC=a\\=b';
    const { texts } = readBundle(src);
    expect(Object.fromEntries([...texts].map(([k, v]) => [k, v.value]))).toEqual({ A: 'Helloé', B: 'two lines', C: 'a=b' });
    expect(src.slice(texts.get('B').start, texts.get('B').end)).toBe('B : two \\\r\n  lines\r\n');
  });

  it('writes in place: a changed value, a new key after its English neighbour, non-ASCII as \\u escapes', () => {
    const src = '# licence\r\na=A\r\nc=C\r\n';
    const out = writeBundle(src, new Map([['c', 'Ç'], ['b', 'B b'], ['d', ' lead']]), ['a', 'b', 'c', 'd']).source;
    expect(out).toBe('# licence\r\na=A\r\nb=B b\r\nc=\\u00c7\r\nd=\\ lead\r\n');
    expect(Object.fromEntries([...readBundle(out).texts].map(([k, v]) => [k, v.value]))).toEqual({ a: 'A', b: 'B b', c: 'Ç', d: ' lead' });
    const draft = setBundleReviewed(src, false, 'Machine draft, not reviewed yet');
    expect(draft).toBe('# licence\r\n# Machine draft, not reviewed yet\r\na=A\r\nc=C\r\n');
    expect(readBundle(draft).reviewed).toBe(false);
    expect(setBundleReviewed(draft, true)).toBe(src);
    // an older note in the middle of a stock bundle counts too (CWBA-1457's sign-in texts)
    const older = '# stock\nx=X\n# [helix] sign-in page (CWBA-1457): machine draft, to be reviewed (CWBA-734)\ny=Y\n';
    expect(readBundle(older).reviewed).toBe(false);
    expect(setBundleReviewed(older, true)).toBe('# stock\nx=X\ny=Y\n');
  });

  it('are checked with the catalogs: a missing key fails a complete language, MessageFormat placeholders must match', () => {
    const config = plugin();
    const bundle = '../plugin/resources/messages.properties';
    expect(check(config).errors).toEqual([]);
    expect(check(config).summary.find((s) => s.lang === 'de')).toMatchObject({ total: 4, missing: 0 });
    expect(check(config).warnings.some((w) => w.lang === 'zh-CN' && /no file: 3 texts missing/.test(w.msg))).toBe(true);
    const de = join(dir, 'plugin/resources/messages_de.properties');
    writeFileSync(de, DE.replace('refresh=Aktualisieren\n', '').replace('{0}', '{1}'));
    expect(check(config).errors.map((e) => e.msg).sort()).toEqual(['missing: refresh', 'newDashboard: placeholders {0} in English, {1} here']);
    expect(check(config).errors[0].file).toMatch(/messages_de\.properties$/);
    expect(exportRows(config, 'de').map((r) => [r.file, r.key, r.status])).toEqual([[bundle, 'refresh', 'new']]);
  });

  it('round trip and a machine draft for a new language (zh-CN -> messages_zh_CN.properties)', () => {
    const config = plugin();
    init(config);
    const de = join(dir, 'plugin/resources/messages_de.properties');
    const rows = fromCsv(toCsv(exportRows(config, 'de', 'all')));
    expect(rows.map((r) => r.key)).toEqual(['save', 'newReport', 'newDashboard', 'refresh']);
    expect(rows.find((r) => r.key === 'newDashboard')).toMatchObject({ translation: 'Dashboard für {0}', notes: 'keep {0}', reviewed: 'yes' });
    expect(importRows(config, 'de', rows).rejected).toEqual([]);
    expect(readFileSync(de, 'utf8')).toBe(DE);

    const zh = { save: '保存', newReport: '报表', newDashboard: '{0} 的仪表板', refresh: '刷新' };
    const draft = exportRows(config, 'zh-CN').map((r) => ({ ...r, translation: zh[r.key] }));
    expect(importRows(config, 'zh-CN', fromCsv(toCsv(draft)), { draft: true }).rejected).toEqual([]);
    const file = readFileSync(join(dir, 'plugin/resources/messages_zh_CN.properties'), 'utf8');
    expect(file).toBe(
      '# SPDX-FileCopyrightText: 2026 CrossWalk Data\n# The New menu labels\n# Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.\nnewReport=\\u62a5\\u8868\nnewDashboard={0} \\u7684\\u4eea\\u8868\\u677f\nrefresh=\\u5237\\u65b0\n',
    );
    expect(Object.keys(loadState(config, 'zh-CN'))).toEqual(['../plugin/resources/messages.properties', 'common.ts']);
    expect(check(config).summary.find((s) => s.lang === 'zh-CN')).toMatchObject({ missing: 0, drafts: 4 });
    // the review clears the mark
    importRows(config, 'zh-CN', exportRows(config, 'zh-CN', 'review').map((r) => ({ ...r, reviewed: 'yes' })));
    expect(readFileSync(join(dir, 'plugin/resources/messages_zh_CN.properties'), 'utf8')).not.toContain('Machine draft');
    expect(check(config).warnings.filter((w) => w.lang === 'zh-CN')).toEqual([]);
  });

  it('a set may name a locale suffix and take only some keys of a stock bundle', () => {
    const config = plugin();
    config.properties[0].keys = ['new*'];
    config.properties[0].locales = { de: 'de_DE' };
    writeFileSync(join(dir, 'plugin/resources/messages_de_DE.properties'), 'newReport=Bericht\nnewDashboard=F\\u00fcr {0}\nstock=Alt\n');
    expect(check(config).errors).toEqual([]);
    expect(check(config).summary.find((s) => s.lang === 'de').total).toBe(3);
  });
});

describe("Pentaho's bundles as a translation memory, and the glossary", () => {
  it('reads .properties files', () => {
    const p = readProperties('# c\nA=Hello\\u00e9\nB : two \\\n  lines\n! bang\nC=a\\=b\n');
    expect(Object.fromEntries(p)).toEqual({ A: 'Helloé', B: 'two lines', C: 'a=b' });
  });

  it("pairs each English text with Pentaho's most frequent translation per language", () => {
    const dir = mkdtempSync(join(tmpdir(), 'tm-'));
    try {
      mkdirSync(join(dir, 'a'));
      writeFileSync(join(dir, 'a/messages.properties'), 'x=Dashboard\ny=Save\nz=Same\n');
      writeFileSync(join(dir, 'a/messages_ja.properties'), 'x=\\u30c0\\u30c3\\u30b7\\u30e5\\u30dc\\u30fc\\u30c9\ny=\\u4fdd\\u5b58\nz=Same\n');
      writeFileSync(join(dir, 'a/messages_zh_TW.properties'), 'y=\\u5132\\u5b58\n');
      writeFileSync(join(dir, 'a/other_fr.properties'), 'y=Enregistrer\n');
      writeFileSync(join(dir, 'a/messages_cn.properties'), 'x=[cn_1] Dashboard\n');
      writeFileSync(join(dir, 'a/messages_fi.properties'), 'y=Tallenna\n');
      const tm = buildMemory([dir]);
      expect(tm).toEqual({ Dashboard: { ja: 'ダッシュボード' }, Save: { ja: '保存', 'zh-TW': '儲存' } });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('notes the agreed terms a text uses', () => {
    const g = [{ term: 'dashboard', fr: 'tableau de bord' }, { term: 'cube', fr: '' }];
    expect(glossaryNotes(g, 'Open the Dashboards', 'fr')).toEqual(['dashboard = tableau de bord']);
    expect(glossaryNotes(g, 'A cube', 'fr')).toEqual([]);
  });
});

describe("this repository's catalogs", () => {
  it('are all readable, and every language passes the check', () => {
    const config = loadConfig(resolve(__dirname, '../../l10n.config.json'));
    const { errors, summary } = check(config);
    expect(errors).toEqual([]);
    expect(summary.map((s) => s.lang).sort()).toEqual(Object.keys(config.languages).sort());
    for (const s of summary) expect(s.total).toBeGreaterThan(400);
  });
});
