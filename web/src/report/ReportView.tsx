import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useMemo, type MouseEvent } from 'react';
import { metaApi, pluginApi, postJson } from '../lib/api';
import { formatValue } from '../lib/format';
import type { ReportColumn, ReportFilter, ReportSpec } from '../lib/types';
import { cx } from '../components/ui';
import { displaySpec, layoutReport, paginate, queryBody, type CalcResult, type ReportLine } from './reportModel';
import { evaluateRules } from './rules';

export function useReportResult(spec: ReportSpec | null | undefined, promptValues?: Record<string, string[]>, extraFilters?: ReportFilter[]) {
  const effective = useMemo(() => (spec && extraFilters?.length ? { ...spec, filters: [...spec.filters.filter((f) => !extraFilters.some((x) => x.column === f.column)), ...extraFilters] } : spec), [spec, extraFilters]);
  const body = useMemo(() => (effective && effective.columns.length ? queryBody(effective, promptValues) : null), [effective, promptValues]);
  const q = useQuery({
    queryKey: ['meta-query', body],
    queryFn: ({ signal }) => metaApi.query(body, signal),
    enabled: !!body,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
  });
  // Calculated columns (CWBA-96): computed by the server with the engine's semantics, from the rows we have.
  const calcCols = useMemo(() => effective?.columns.filter((c) => c.calc) ?? [], [effective]);
  const calcKey = useMemo(() => JSON.stringify([calcCols.map((c) => [c.column, c.calc]), effective?.groups.map((g) => g.column)]), [calcCols, effective]);
  const calc = useQuery({
    queryKey: ['report-calc', calcKey, body, q.dataUpdatedAt],
    queryFn: ({ signal }) =>
      postJson<CalcResult>(`${pluginApi('report')}/formula/calc`, { file: { groups: effective!.groups, columns: calcCols }, fields: body!.columns.map((c) => c.column), rows: q.data!.rows }, signal),
    enabled: !!q.data && !!body && calcCols.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const calcData = calcCols.length ? calc.data ?? null : null;
  const lines = useMemo(() => (q.data && effective ? layoutReport(displaySpec(effective), q.data, calcData) : []), [q.data, effective, calcData]);
  return {
    body, data: q.data, lines, loading: q.isFetching || calc.isFetching, error: (q.error ?? calc.error) as Error | null, refetch: q.refetch, effective,
    calcErrors: calcData?.errors ?? {},
  };
}

/**
 * Cells of hideRepeated columns that repeat the row above on the same page (CWBA-97), as `${line}:${column}`, with
 * the engine's rules: detail columns show again at each group start; a group's own column only when it changes.
 */
export function repeatedCells(spec: ReportSpec, lines: ReportLine[]): Set<string> {
  const out = new Set<string>();
  const cols = spec.columns.map((c, ci) => ({ c, ci })).filter(({ c }) => c.hideRepeated);
  if (!cols.length) return out;
  const prev = new Map<number, unknown>();
  lines.forEach((l, i) => {
    if (l.kind === 'group-head') cols.forEach(({ c, ci }) => c.groupIndex === undefined && prev.delete(ci));
    if (l.kind !== 'data') return;
    for (const { ci } of cols) {
      const v = l.values[ci];
      if (prev.has(ci) && prev.get(ci) === v) out.add(`${i}:${ci}`);
      prev.set(ci, v);
    }
  });
  return out;
}

const cellStyle = (c: ReportColumn) => ({
  fontWeight: c.style?.bold ? 600 : undefined,
  fontStyle: c.style?.italic ? 'italic' : undefined,
  textAlign: c.style?.align ?? (c.dataType === 'NUMERIC' ? ('right' as const) : undefined),
  color: c.style?.color,
  background: c.style?.background,
  fontSize: c.style?.fontSize ? `${c.style.fontSize}px` : undefined,
  width: c.width,
});

export function ReportTable({
  spec,
  lines,
  page = 0,
  selected,
  onHeader,
  onHeaderMenu,
  onCell,
  compact,
}: {
  spec: ReportSpec;
  lines: ReportLine[];
  page?: number;
  selected?: string | null;
  onHeader?: (c: ReportColumn) => void;
  onHeaderMenu?: (c: ReportColumn, e: MouseEvent) => void;
  onCell?: (c: ReportColumn, value: unknown, e: MouseEvent) => void;
  compact?: boolean;
}) {
  // groups laid out as columns lead the columns (CWBA-97); `lines` were laid out with the same display spec
  const view = useMemo(() => displaySpec(spec), [spec]);
  const pages = useMemo(() => paginate(lines, spec.options.pageSize, spec.groups), [lines, spec.options.pageSize, spec.groups]);
  const effects = useMemo(() => evaluateRules(view, lines), [view, lines]);
  const lineIndex = useMemo(() => new Map(lines.map((l, i) => [l, i])), [lines]);
  const shown = pages[Math.min(page, pages.length - 1)] ?? [];
  const blanks = useMemo(() => repeatedCells(view, shown), [view, shown]);
  const n = view.columns.length + (spec.options.showRowNumbers ? 1 : 0);
  return (
    <div className={cx('rpt', `rpt-${spec.options.template}`, compact && 'rpt-compact')}>
      <table>
        <thead>
          <tr>
            {spec.options.showRowNumbers && <th style={{ width: 40 }}>#</th>}
            {view.columns.map((c) => (
              <th
                key={c.id}
                style={{ textAlign: c.style?.align ?? (c.dataType === 'NUMERIC' ? 'right' : 'left'), width: c.width }}
                className={cx(onHeader && 'cursor-pointer', selected === c.id && 'outline-2 -outline-offset-2 outline-accent')}
                onClick={() => c.groupIndex === undefined && onHeader?.(c)}
                onContextMenu={(e) => {
                  if (!onHeaderMenu || c.groupIndex !== undefined) return;
                  e.preventDefault();
                  onHeaderMenu(c, e);
                }}
              >
                <span className="inline-flex items-center gap-1">
                  {c.caption}
                  {c.sort === 'ASC' && <ArrowUp size={12} />}
                  {c.sort === 'DESC' && <ArrowDown size={12} />}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((l, i) => {
            if (l.kind === 'group-head' && l.hidden) return null;
            if (l.kind === 'group-head')
              return (
                <tr key={i} className="group-head">
                  <td colSpan={n} style={{ paddingLeft: 10 + l.depth * 16 }}>{l.label}</td>
                </tr>
              );
            const cls = l.kind === 'data' ? 'data' : l.kind === 'grand' ? 'grand' : 'group-foot';
            return (
              <tr key={i} className={cls}>
                {spec.options.showRowNumbers && <td className="text-ink-faint">{l.kind === 'data' ? l.rowNumber : ''}</td>}
                {view.columns.map((c, ci) => {
                  const v = l.values[ci];
                  if (l.kind === 'data' && blanks.has(`${i}:${ci}`)) return <td key={c.id} style={cellStyle(c)} />;
                  const label = ci === 0 && l.kind !== 'data' && (v === null || v === undefined) ? l.label : formatValue(v, l.kind === 'data' ? c.dataType : typeof v === 'number' ? 'NUMERIC' : c.dataType, c.format);
                  const fx = l.kind === 'data' ? effects.get(`${lineIndex.get(l)}:${ci}`) : undefined;
                  const base = cellStyle(c);
                  return (
                    <td
                      key={c.id}
                      style={fx ? { ...base, color: fx.color ?? base.color, background: fx.background ?? base.background, fontWeight: fx.bold ? 700 : base.fontWeight, fontStyle: fx.italic ? 'italic' : base.fontStyle } : base}
                      className={cx(l.kind === 'data' && onCell && 'cursor-pointer hover:underline')}
                      onClick={(e) => l.kind === 'data' && onCell?.(c, v, e)}
                    >
                      {fx?.icon ? `${fx.icon} ${label}` : label}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
