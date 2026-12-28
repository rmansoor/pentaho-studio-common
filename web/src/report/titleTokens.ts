/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { ReportSpec } from '../lib/types';

/**
 * Run values in the title, subtitle and header/footer text (CWBA-176), as the server compiles them:
 * {prompt:<filter id>} is that prompt's values for this run, comma-separated ("All" when none);
 * {field:<field>} is the first row's value of a report field.
 */
export const TITLE_TOKEN = /\{(prompt|field):([^{}]{1,100})\}/g;

export function hasTokens(text: string | undefined): boolean {
  return !!text && new RegExp(TITLE_TOKEN.source).test(text);
}

/** The prompts a title can name: the report's prompt filters. */
export function tokenPrompts(spec: ReportSpec): { id: string; label: string }[] {
  return spec.filters.filter((f) => f.prompt && f.op !== 'IS_NULL' && f.op !== 'NOT_NULL').map((f) => ({ id: f.id, label: f.prompt?.label || f.caption }));
}

/** The fields a title can name: groups and columns (calculated ones too). */
export function tokenFields(spec: ReportSpec): { id: string; label: string }[] {
  const seen = new Set<string>();
  return [...spec.groups.map((g) => ({ id: g.column, label: g.caption })), ...spec.columns.map((c) => ({ id: c.column, label: c.caption }))]
    .filter((x) => !seen.has(x.id) && seen.add(x.id));
}

/** The first token that names no prompt or field of the report, as the server would reject it; null when all are known. */
export function unknownToken(text: string | undefined, spec: ReportSpec): string | null {
  if (!text) return null;
  const prompts = new Set(tokenPrompts(spec).map((p) => p.id));
  const fields = new Set(tokenFields(spec).map((f) => f.id));
  for (const m of text.matchAll(TITLE_TOKEN)) {
    if (m[1] === 'prompt' ? !prompts.has(m[2]) : !fields.has(m[2])) return m[0];
  }
  return null;
}

/** The text with this run's values: prompt values (else the saved filter values) and the first row's fields. */
export function resolveTokens(
  text: string,
  spec: ReportSpec,
  promptValues: Record<string, string[]>,
  firstRow: (field: string) => unknown,
): string {
  return text.replace(TITLE_TOKEN, (_all, kind: string, name: string) => {
    if (kind === 'prompt') {
      const vals = (promptValues[name] ?? spec.filters.find((f) => f.id === name)?.values ?? []).filter((v) => v !== '');
      return vals.length ? vals.join(', ') : 'All';
    }
    const v = firstRow(name);
    return v === null || v === undefined ? '' : String(v);
  });
}
