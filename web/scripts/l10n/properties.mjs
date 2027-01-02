/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

/**
 * CWBA-1507: reads and writes Java .properties bundles (the New menu labels of the Studio plugins, the console's
 * sign-in page) for the translation script, the way catalog.mjs does for the TypeScript catalogs.
 *
 * Reading keeps where each entry is, so writing replaces a value in place and adds a missing key after the entry
 * that comes before it in English (else at the end): comments, licence header and layout stay. Values are written
 * ASCII-only, other characters as \uXXXX, so the file reads the same as ISO-8859-1 (Java 8) and UTF-8 (Java 9+).
 * A machine draft has a comment line "# Machine draft, …" after the licence header.
 */

const unescape = (s) =>
  s.replace(/\\u([0-9a-fA-F]{4})|\\(.)/g, (_, u, c) => (u ? String.fromCharCode(parseInt(u, 16)) : ({ n: '\n', t: '\t', r: '\r', f: '\f' })[c] ?? c));

/** A comment line saying the file (or its newer part) is a machine draft: ours, or CWBA-1457's "…: machine draft, …". */
const DRAFT_NOTE = /^[#!][^\n]*\bmachine draft\b[^\n]*\r?\n/im;

/** key -> {value, start, end}: end is the offset after the entry's last line (and its line end). */
export function readBundle(src) {
  const texts = new Map();
  const re = /[^\n]*(?:\n|$)/g;
  let m;
  let pending = null; // an entry continued on the next lines
  while ((m = re.exec(src)) && m[0] !== '') {
    const raw = m[0];
    const line = raw.replace(/\r?\n$/, '');
    const end = m.index + raw.length;
    if (pending) {
      pending.text += line.replace(/^\s+/, '');
    } else {
      const trimmed = line.replace(/^[\s\ufeff]+/, '');
      if (!trimmed || trimmed[0] === '#' || trimmed[0] === '!') continue;
      pending = { start: m.index, text: trimmed };
    }
    if (/(^|[^\\])(\\\\)*\\$/.test(pending.text)) {
      pending.text = pending.text.slice(0, -1);
      continue;
    }
    const e = /^((?:\\.|[^=:\s\\])+)\s*[=:\s]?\s*(.*)$/s.exec(pending.text);
    if (e) texts.set(unescape(e[1]), { value: unescape(e[2]), start: pending.start, end });
    pending = null;
  }
  const reviewed = DRAFT_NOTE.test(src) ? false : null;
  return { texts, objects: new Map(), other: [], reviewed };
}

/** A key or value escaped for a .properties file, ASCII only. */
export function escapeProperty(text, isKey = false) {
  let out = '';
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (ch === '\f') out += '\\f';
    else if (isKey && (ch === '=' || ch === ':' || ch === ' ' || ch === '#' || ch === '!')) out += `\\${ch}`;
    else if (c < 0x20 || c > 0x7e) {
      for (let i = 0; i < ch.length; i++) out += `\\u${ch.charCodeAt(i).toString(16).padStart(4, '0')}`;
    } else out += ch;
  }
  // a leading space in a value would be dropped on reading
  return !isKey && out.startsWith(' ') ? `\\${out}` : out;
}

const entry = (key, value, eol) => `${escapeProperty(key, true)}=${escapeProperty(value)}${eol}`;

/**
 * Writes `changes` (key -> text): a key that is there gets its value replaced (its line rewritten), a missing one is
 * added after the nearest key before it in `order` (the English keys) that the file has, else at the end.
 */
export function writeBundle(src, changes, order = [...changes.keys()]) {
  const { texts } = readBundle(src);
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const edits = [];
  const rank = new Map(order.map((k, i) => [k, i]));
  const inserts = new Map(); // offset -> [[rank, line]]
  for (const [key, text] of changes) {
    const there = texts.get(key);
    if (there) {
      if (there.value !== text) edits.push({ at: there.start, remove: there.end - there.start, text: entry(key, text, src.slice(there.start, there.end).endsWith('\n') ? eol : '') });
      continue;
    }
    const r = rank.get(key) ?? 1e9;
    let at = null;
    for (let i = Math.min(r, order.length) - 1; i >= 0 && at === null; i--) if (texts.has(order[i])) at = texts.get(order[i]).end;
    at ??= src.length;
    if (!inserts.has(at)) inserts.set(at, []);
    inserts.get(at).push([r, key, text]);
  }
  for (const [at, list] of inserts) {
    list.sort((a, b) => a[0] - b[0]);
    const lead = at > 0 && src[at - 1] !== '\n' ? eol : '';
    edits.push({ at, remove: 0, text: lead + list.map(([, k, t]) => entry(k, t, eol)).join('') });
  }
  edits.sort((a, b) => b.at - a.at || b.remove - a.remove); // at one offset: the replacement first, the insertion lands before it
  let out = src;
  for (const e of edits) out = out.slice(0, e.at) + e.text + out.slice(e.at + e.remove);
  return { source: out, skipped: [] };
}

/** The machine-draft comment set (after the leading comment block: the licence) or removed. */
export function setBundleReviewed(src, reviewed, header) {
  if (reviewed) return src.replace(new RegExp(DRAFT_NOTE.source, 'gim'), '');
  if (DRAFT_NOTE.test(src)) return src;
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const m = /^(?:[#!][^\n]*\n)*/.exec(src);
  const at = m[0].length;
  return `${src.slice(0, at)}# ${header}${eol}${src.slice(at)}`;
}

/** A new bundle for a language: the English file's leading comments (the licence), then nothing. */
export function newBundleSource(englishSrc) {
  const m = /^(?:[#!][^\n]*\n)*/.exec(englishSrc);
  return m[0];
}
