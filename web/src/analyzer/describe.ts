import { analysisTexts as t } from '../i18n/analysis';
import type { OlapFilter } from '../lib/types';

/** The first three of a list, then "+n" for the rest. */
const firstThree = (xs: string[]) => `${xs.slice(0, 3).join(', ')}${xs.length > 3 ? ` +${xs.length - 3}` : ''}`;

/** One-line text for an analysis filter (filter chips, PDF subtitles, schedule summaries), in the user's language. */
export function describeFilter(f: OlapFilter, measureCaption: (u: string) => string): string {
  switch (f.kind) {
    case 'members':
      return t(f.mode === 'include' ? 'filter.is' : 'filter.isNot', { caption: f.caption, values: firstThree(f.members.map((m) => m.c)) });
    case 'captions':
      return t(f.mode === 'include' ? 'filter.is' : 'filter.isNot', { caption: f.caption, values: firstThree(f.captions) });
    case 'contains':
      return t(f.negate ? 'filter.excludes' : 'filter.contains', { caption: f.caption, text: f.text });
    case 'topN':
      return t(f.mode === 'top' ? 'filter.top' : 'filter.bottom', { count: String(f.count), caption: f.caption, measure: measureCaption(f.measure) });
    case 'lastN':
      return t(f.from === 'last' ? 'filter.last' : 'filter.first', { count: String(f.count), caption: f.caption });
    case 'relativeDate': {
      const key = f.includeCurrent ? (f.asOf ? 'filter.relativeAsOf' : 'filter.relative') : f.asOf ? 'filter.relativeBeforeCurrentAsOf' : 'filter.relativeBeforeCurrent';
      return t(key, { caption: f.caption, count: String(f.count), date: f.asOf });
    }
    case 'measure': {
      const sym: Record<string, string> = { GT: '>', GTE: '≥', LT: '<', LTE: '≤', EQ: '=', NEQ: '≠' };
      return f.op === 'BETWEEN'
        ? t('filter.measureBetween', { caption: f.caption, measure: measureCaption(f.measure), from: String(f.values[0]), to: String(f.values[1]) })
        : t('filter.measure', { caption: f.caption, measure: measureCaption(f.measure), op: sym[f.op], value: String(f.values[0]) });
    }
  }
}
