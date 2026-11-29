import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useMemo, type MouseEvent } from 'react';
import { metaApi, pluginApi, postJson } from '../lib/api';
import { formatValue } from '../lib/format';
import type { ReportColumn, ReportFilter, ReportSpec } from '../lib/types';
import { cx } from '../components/ui';
import { layoutReport, paginate, queryBody, type CalcResult, type ReportLine } from './reportModel';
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
  const lines = useMemo(() => (q.data && effective ? layoutReport(effective, q.data, calcData) : []), [q.data, effective, calcData]);
  return {
    body, data: q.data, lines, loading: q.isFetching || calc.isFetching, error: (q.error ?? calc.error) as Error | null, refetch: q.refetch, effective,
    calcErrors: calcData?.errors ?? {},
  };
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
  const pages = useMemo(() => paginate(lines, spec.options.pageSize), [lines, spec.options.pageSize]);
  const effects = useMemo(() => evaluateRules(spec, lines), [spec, lines]);
  const lineIndex = useMemo(() => new Map(lines.map((l, i) => [l, i])), [lines]);
  const shown = pages[Math.min(page, pages.length - 1)] ?? [];
  const n = spec.columns.length + (spec.options.showRowNumbers ? 1 : 0);
  return (
    <div className={cx('rpt', `rpt-${spec.options.template}`, compact && 'rpt-compact')}>
      <table>
        <thead>
          <tr>
            {spec.options.showRowNumbers && <th style={{ width: 40 }}>#</th>}
            {spec.columns.map((c) => (
              <th
                key={c.id}
                style={{ textAlign: c.style?.align ?? (c.dataType === 'NUMERIC' ? 'right' : 'left'), width: c.width }}
                className={cx(onHeader && 'cursor-pointer', selected === c.id && 'outline-2 -outline-offset-2 outline-accent')}
                onClick={() => onHeader?.(c)}
                onContextMenu={(e) => {
                  if (!onHeaderMenu) return;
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
                {spec.columns.map((c, ci) => {
                  const v = l.values[ci];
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
