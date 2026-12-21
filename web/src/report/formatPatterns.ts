/** The format editor's model (RD-2.4, CWBA-242): which kind of pattern an element has, presets and sample values. */
export type FormatKind = 'number' | 'date' | 'message';

export interface FormatPreset { label: string; pattern: string }

export const PRESETS: Record<FormatKind, FormatPreset[]> = {
  number: [
    { label: 'Whole number', pattern: '#,##0' },
    { label: 'Two decimals', pattern: '#,##0.00' },
    { label: 'Currency', pattern: '$ #,##0.00;($ #,##0.00)' },
    { label: 'Negative in brackets', pattern: '#,##0;(#,##0)' },
    { label: 'Percent', pattern: '0%' },
    { label: 'Percent, one decimal', pattern: '0.0%' },
    { label: 'With a unit', pattern: "#,##0 'units'" },
    { label: 'Scientific', pattern: '0.00E0' },
  ],
  date: [
    { label: 'ISO date', pattern: 'yyyy-MM-dd' },
    { label: 'US date', pattern: 'MM/dd/yyyy' },
    { label: 'Day month year', pattern: 'dd MMM yyyy' },
    { label: 'Long date', pattern: 'MMMM dd, yyyy' },
    { label: 'Weekday', pattern: 'EEEE, MMMM d, yyyy' },
    { label: 'Time', pattern: 'HH:mm' },
    { label: 'Date and time', pattern: 'yyyy-MM-dd HH:mm:ss' },
    { label: 'Month and year', pattern: 'MMMM yyyy' },
  ],
  message: [
    { label: 'A field', pattern: '$(FIELD)' },
    { label: 'A number', pattern: '$(FIELD, number, #,##0.00)' },
    { label: 'A date', pattern: '$(FIELD, date, MMMM dd, yyyy)' },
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
