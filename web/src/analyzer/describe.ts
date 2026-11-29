import type { OlapFilter } from '../lib/types';

/** One-line text for an analysis filter (filter chips, PDF subtitles, schedule summaries). */
export function describeFilter(f: OlapFilter, measureCaption: (u: string) => string): string {
  switch (f.kind) {
    case 'members':
      return `${f.caption} ${f.mode === 'include' ? 'is' : 'is not'} ${f.members.map((m) => m.c).slice(0, 3).join(', ')}${f.members.length > 3 ? ` +${f.members.length - 3}` : ''}`;
    case 'captions':
      return `${f.caption} ${f.mode === 'include' ? 'is' : 'is not'} ${f.captions.slice(0, 3).join(', ')}${f.captions.length > 3 ? ` +${f.captions.length - 3}` : ''}`;
    case 'contains':
      return `${f.caption} ${f.negate ? 'excludes' : 'contains'} “${f.text}”`;
    case 'topN':
      return `${f.mode === 'top' ? 'Top' : 'Bottom'} ${f.count} ${f.caption} by ${measureCaption(f.measure)}`;
    case 'lastN':
      return `${f.from === 'last' ? 'Last' : 'First'} ${f.count} ${f.caption}`;
    case 'relativeDate':
      return `${f.caption}: last ${f.count}${f.includeCurrent ? '' : ' before current'}${f.asOf ? ` as of ${f.asOf}` : ''}`;
    case 'measure': {
      const sym: Record<string, string> = { GT: '>', GTE: '≥', LT: '<', LTE: '≤', EQ: '=', NEQ: '≠' };
      return f.op === 'BETWEEN'
        ? `${f.caption} where ${measureCaption(f.measure)} between ${f.values[0]} and ${f.values[1]}`
        : `${f.caption} where ${measureCaption(f.measure)} ${sym[f.op]} ${f.values[0]}`;
    }
  }
}
