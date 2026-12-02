import type { ReportFilter, ReportPromptControl } from '../lib/types';

/** The control a prompt shows (CWBA-103): its own, else a date picker for dates, a list for list operators, text. */
export function promptControl(f: ReportFilter): ReportPromptControl {
  if (f.prompt?.control) return f.prompt.control;
  if (f.dataType === 'DATE') return 'date';
  return ['IN', 'NOT_IN', 'EQUAL'].includes(f.op) ? (f.prompt?.multi ? 'list' : 'dropdown') : 'text';
}

const realDate = (d: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const [y, m, day] = d.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, day));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === day;
};

/** The prompt's message for these values, or null when they are fine — the same rules as the server (PromptRules). */
export function validatePrompt(f: ReportFilter, values: string[]): string | null {
  const p = f.prompt;
  const rules = p?.validation ?? {};
  const label = p?.label || f.caption;
  const msg = (dflt: string) => `${label}: ${rules.message?.trim() || dflt}`;
  const control = promptControl(f);
  const date = f.dataType === 'DATE' || control === 'date' || control === 'datetime';
  if (rules.required && values.every((v) => !v.trim())) return msg('a value is required');
  for (const v of values) {
    if (!v.trim()) continue;
    if (date && !realDate(v.slice(0, 10))) return `${label}: '${v}' is not a valid date (yyyy-mm-dd)`;
    const cmp = (b: string) => (date ? v.slice(0, 10).localeCompare(b.slice(0, 10)) : f.dataType === 'NUMERIC' ? Number(v) - Number(b) : v.localeCompare(b));
    if (f.dataType === 'NUMERIC' && !date && Number.isNaN(Number(v))) return `${label}: '${v}' is not a number`;
    if ((rules.min && cmp(rules.min) < 0) || (rules.max && cmp(rules.max) > 0)) {
      return msg(`'${v}' must be ${!rules.min ? `at most ${rules.max}` : !rules.max ? `at least ${rules.min}` : `between ${rules.min} and ${rules.max}`}`);
    }
    if (rules.pattern) {
      let re: RegExp;
      try { re = new RegExp(`^(?:${rules.pattern})$`); } catch { return `${label}: the validation pattern is not valid`; }
      if (!re.test(v)) return msg(`'${v}' is not in the expected form`);
    }
  }
  return null;
}

/** Cascading (CWBA-103): the other prompts' values that limit this prompt's choices, as {column, values}. */
export function cascadeWhere(f: ReportFilter, filters: ReportFilter[], values: Record<string, string[]>) {
  return (f.prompt?.dependsOn ?? [])
    .map((id) => filters.find((x) => x.id === id))
    .filter((x): x is ReportFilter => !!x)
    .map((x) => ({ column: x.column, values: values[x.id] ?? x.values }))
    .filter((w) => w.values.length > 0);
}

/** Prompts that depend (directly or not) on this one: their values reset when it changes. */
export function dependents(id: string, filters: ReportFilter[]): string[] {
  const out = new Set<string>();
  const walk = (x: string) => filters.forEach((f) => { if (f.prompt?.dependsOn?.includes(x) && !out.has(f.id)) { out.add(f.id); walk(f.id); } });
  walk(id);
  return [...out];
}
