/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Fragment, useMemo, type MouseEvent } from 'react';
import { metaApi, pluginApi, postJson, sourcesApi } from '../lib/api';
import { formatValue, withModelFormats } from '../lib/format';
import type { MetaQueryResult, ReportChart, ReportColumn, ReportFilter, ReportSpec } from '../lib/types';
import { Chart } from '../components/Chart';
import { chartColors, chartOption, groupSpans } from './reportCharts';
import { Sparkline } from '../components/Sparkline';
import { drillHref } from './drill';
import { cx } from '../components/ui';
import { displaySpec, layoutReport, paginate, queryBody, totalsQueries, type CalcResult, type ReportLine, type ReportTotals } from './reportModel';
import { evaluateRules } from './rules';
import { reportTexts as tx } from '../i18n/report';

export function useReportResult(spec: ReportSpec | null | undefined, promptValues?: Record<string, string[]>, extraFilters?: ReportFilter[], path?: string | null) {
  const effective = useMemo(() => (spec && extraFilters?.length ? { ...spec, filters: [...spec.filters.filter((f) => !extraFilters.some((x) => x.column === f.column)), ...extraFilters] } : spec), [spec, extraFilters]);
  const body = useMemo(() => (effective && effective.columns.length ? queryBody(effective, promptValues) : null), [effective, promptValues]);
  const q = useQuery({
    queryKey: ['meta-query', body, effective?.source ?? null, effective?.source ? promptValues ?? null : null, path ?? null],
    queryFn: ({ signal }) =>
      effective?.source
        ? runSource(effective, promptValues ?? {}, path ?? null, body!.columns.map((c) => c.column), signal)
        : metaApi.query(body, signal),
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
  // Exact totals of averages and distinct counts (CWBA-522): the database's own figure for each group level.
  const totalsBodies = useMemo(() => (effective && body ? totalsQueries(effective, promptValues) : []), [effective, body, promptValues]);
  const totals = useQuery({
    queryKey: ['report-totals', totalsBodies, path ?? null, q.dataUpdatedAt],
    queryFn: ({ signal }) => Promise.all(totalsBodies.map(async (t): Promise<ReportTotals> => ({ depth: t.depth, result: await metaApi.query(t.body, signal) }))),
    enabled: !!q.data && totalsBodies.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const totalsData = totalsBodies.length ? totals.data ?? null : null;
  const lines = useMemo(() => (q.data && effective ? layoutReport(displaySpec(effective), q.data, calcData, totalsData) : []), [q.data, effective, calcData, totalsData]);
  return {
    body, data: q.data, lines, loading: q.isFetching || calc.isFetching || totals.isFetching, error: (q.error ?? calc.error ?? totals.error) as Error | null, refetch: q.refetch, effective, updatedAt: q.dataUpdatedAt,
    calcErrors: calcData?.errors ?? {},
  };
}

/** Sparkline points from data lines: one per row, or per run of rows with the same bucket column value (CWBA-99). */
export function sparkPoints(rows: ReportLine[], ci: number, bucketCol = -1): number[] {
  const out: number[] = [];
  let prev: unknown = Symbol('none');
  for (const r of rows) {
    const v = typeof r.values[ci] === 'number' ? (r.values[ci] as number) : 0;
    const b = bucketCol >= 0 ? r.values[bucketCol] : Symbol('row');
    if (bucketCol >= 0 && out.length && b === prev) out[out.length - 1] += v;
    else out.push(v);
    prev = b;
  }
  return out;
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

/**
 * A source report's rows (CWBA-104): the query runs on the server (the saved one for viewers), its parameters bound
 * from the prompt values; rows are rearranged into the report's field order (groups, then columns).
 */
async function runSource(spec: ReportSpec, promptValues: Record<string, string[]>, path: string | null, fields: string[], signal?: AbortSignal): Promise<MetaQueryResult> {
  const params = Object.fromEntries((spec.source?.params ?? []).map((p) => [p.name, promptValues[p.name] ?? p.default]));
  const t0 = performance.now();
  const r = await sourcesApi.query({ source: spec.source, path, params, limit: spec.options.rowLimit }, signal);
  const idx = fields.map((f) => r.columns.findIndex((c) => c.name === f));
  return { columns: fields, rows: r.rows.map((row) => idx.map((i) => (i >= 0 ? row[i] : null))), truncated: r.truncated, elapsedMs: Math.round(performance.now() - t0) };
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
  /** A data cell clicked: its column and value, the click, and its line (whose rawIndex is its row in the query result). */
  onCell?: (c: ReportColumn, value: unknown, e: MouseEvent, line: ReportLine) => void;
  compact?: boolean;
}) {
  // CWBA-1040: a number column without its own format shows as its model field's mask says, here as in every tool
  const model = useQuery({
    queryKey: ['metaModel', spec.domain, spec.model],
    queryFn: () => metaApi.model(spec.domain, spec.model),
    enabled: !!spec.domain && !!spec.model && !spec.source && spec.columns.some((c) => !c.format && !c.calc && c.dataType === 'NUMERIC'),
    staleTime: 600_000,
    retry: false,
  });
  // groups laid out as columns lead the columns (CWBA-97); `lines` were laid out with the same display spec
  const view = useMemo(() => displaySpec(withModelFormats(spec, model.data)), [spec, model.data]);
  const pages = useMemo(() => paginate(lines, spec.options.pageSize, spec.groups), [lines, spec.options.pageSize, spec.groups]);
  const effects = useMemo(() => evaluateRules(view, lines), [view, lines]);
  const lineIndex = useMemo(() => new Map(lines.map((l, i) => [l, i])), [lines]);
  const shown = pages[Math.min(page, pages.length - 1)] ?? [];
  const blanks = useMemo(() => repeatedCells(view, shown), [view, shown]);
  const n = view.columns.length + (spec.options.showRowNumbers ? 1 : 0);
  // charts (CWBA-98): drawn where the engine puts them, from the same rows
  const charts = spec.charts ?? [];
  const spans = useMemo(() => (charts.some((c) => c.group >= 0) ? groupSpans(lines) : []), [charts, lines]);
  const chartBlock = (c: ReportChart, rows: ReportLine[]) => (
    <div key={c.id} data-testid="report-chart" style={{ height: Math.round((c.height ?? 200) * 1.33) }}>
      <Chart option={chartOption(c, view, rows)} className="h-full w-full" />
    </div>
  );
  const chartRow = (key: string, cs: ReportChart[], rows: ReportLine[]) =>
    cs.length ? (
      <tr key={key} className="chart-row">
        <td colSpan={n}>{cs.map((c) => chartBlock(c, rows))}</td>
      </tr>
    ) : null;
  // sub-reports (CWBA-102): a placeholder where each one prints; the engine renders them (print layout, exports)
  const subs = spec.subreports ?? [];
  const subRow = (key: string, list: typeof subs) =>
    list.length ? (
      <tr key={key} className="subreport-row">
        <td colSpan={n} className="text-xs italic text-ink-soft" data-testid="subreport-placeholder">
          {tx('view.subreports', { list: list.map((s) => tx('view.subreport', { name: s.target.split('/').pop()?.replace(/\.xtable$/, '') })).join(' · ') })}
        </td>
      </tr>
    ) : null;
  const groupCharts = (l: ReportLine, band: 'header' | 'footer') => {
    const gi = lineIndex.get(l)!;
    return spans
      .filter((sp) => (band === 'header' ? sp.start === gi : sp.end === gi))
      .map((sp) => chartRow(`${band}-${gi}-${sp.depth}`, charts.filter((c) => c.group === sp.depth && c.band === band), lines.slice(sp.start, sp.end + 1)));
  };
  const lastPage = page >= pages.length - 1;
  // drill links (CWBA-101): a row's field values, columns first, then the groups above it
  const groupPath = useMemo(() => {
    const path: string[] = [];
    const at = new Map<ReportLine, string[]>();
    lines.forEach((l) => {
      if (l.kind === 'group-head') path[l.depth] = (l.label ?? '').replace(/^[^:]*:\s*/, '');
      at.set(l, path.slice(0, l.kind === 'group-head' ? l.depth + 1 : undefined));
    });
    return at;
  }, [lines]);
  const fieldValue = (l: ReportLine, f: string) => {
    const ci = view.columns.findIndex((c) => c.column === f);
    if (ci >= 0) return l.values[ci];
    const gi = spec.groups.findIndex((g) => g.column === f);
    return gi >= 0 ? groupPath.get(l)?.[gi] : '';
  };
  const headValue = (l: ReportLine, f: string) => {
    const gi = spec.groups.findIndex((g) => g.column === f);
    return gi >= 0 ? groupPath.get(l)?.[gi] : '';
  };
  // sparkline columns (CWBA-99): a total row shows its group's detail values; the grand total all of them
  const sparkSpans = useMemo(() => (view.columns.some((c) => c.sparkline) ? groupSpans(lines) : []), [view, lines]);
  const sparkValues = (l: ReportLine, ci: number): number[] => {
    const gi = lineIndex.get(l)!;
    const span = l.kind === 'grand' ? { start: 0, end: gi } : sparkSpans.find((sp) => sp.end === gi && sp.depth === l.depth);
    if (!span) return [];
    const by = view.columns[ci].sparkline?.by;
    const bi = by ? view.columns.findIndex((c) => c.column === by && c.groupIndex === undefined) : -1;
    return sparkPoints(lines.slice(span.start, span.end + 1).filter((x) => x.kind === 'data'), ci, bi);
  };
  return (
    <div className={cx('rpt', `rpt-${spec.options.template}`, compact && 'rpt-compact')}>
      {page === 0 && charts.filter((c) => c.group < 0 && c.band === 'header').map((c) => chartBlock(c, lines))}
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
            if (l.kind === 'group-head' && l.hidden) return <Fragment key={i}>{groupCharts(l, 'header')}</Fragment>;
            if (l.kind === 'group-head')
              return (
                <Fragment key={i}>
                  <tr className="group-head">
                    <td colSpan={n} style={{ paddingLeft: 10 + l.depth * 16 }}>
                      {spec.groups[l.depth]?.link ? <a className="underline" href={drillHref(spec.groups[l.depth].link!, (f) => headValue(l, f))}>{l.label}</a> : l.label}
                    </td>
                  </tr>
                  {groupCharts(l, 'header')}
                  {subRow(`sh-${i}`, subs.filter((s) => s.band === 'header' && s.group === l.depth))}
                </Fragment>
              );
            if (l.kind === 'data' && spec.options.hideDetails) return null;
            const cls = l.kind === 'data' ? 'data' : l.kind === 'grand' ? 'grand' : 'group-foot';
            return (
              <Fragment key={i}>
              <tr className={cls}>
                {spec.options.showRowNumbers && <td className="text-ink-faint">{l.kind === 'data' ? l.rowNumber : ''}</td>}
                {view.columns.map((c, ci) => {
                  const v = l.values[ci];
                  if (l.kind === 'data' && blanks.has(`${i}:${ci}`)) return <td key={c.id} style={cellStyle(c)} />;
                  if (l.kind !== 'data' && c.sparkline)
                    return (
                      <td key={c.id} style={cellStyle(c)}>
                        <Sparkline values={sparkValues(l, ci)} type={c.sparkline.type} color={chartColors(spec.options.template)[0]} />
                      </td>
                    );
                  const label = ci === 0 && l.kind !== 'data' && (v === null || v === undefined) ? l.label : formatValue(v, l.kind === 'data' ? c.dataType : typeof v === 'number' ? 'NUMERIC' : c.dataType, c.format);
                  const fx = l.kind === 'data' ? effects.get(`${lineIndex.get(l)}:${ci}`) : undefined;
                  const base = cellStyle(c);
                  return (
                    <td
                      key={c.id}
                      style={fx ? { ...base, color: fx.color ?? base.color, background: fx.bar ? `linear-gradient(90deg, ${fx.bar.color} ${Math.round(fx.bar.length * 100)}%, transparent ${Math.round(fx.bar.length * 100)}%)` : fx.background ?? base.background, fontWeight: fx.bold ? 700 : base.fontWeight, fontStyle: fx.italic ? 'italic' : base.fontStyle } : base}
                      className={cx(l.kind === 'data' && onCell && 'cursor-pointer hover:underline')}
                      onClick={(e) => l.kind === 'data' && onCell?.(c, v, e, l)}
                    >
                      {c.link && l.kind === 'data' ? (
                        <a href={drillHref(c.link, (f) => fieldValue(l, f))} className="underline" onClick={(e) => e.stopPropagation()}>
                          {fx?.icon ? `${fx.icon} ${label}` : label}
                        </a>
                      ) : fx?.icon ? `${fx.icon} ${label}` : label}
                    </td>
                  );
                })}
              </tr>
              {spans.length > 0 && groupCharts(l, 'footer')}
              {l.kind === 'data' && subRow(`sd-${i}`, subs.filter((s) => s.band === 'detail'))}
              {l.kind === 'group-foot' && subRow(`sf-${i}`, subs.filter((s) => s.band === 'footer' && s.group === l.depth))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {lastPage && charts.filter((c) => c.group < 0 && c.band === 'footer').map((c) => chartBlock(c, lines))}
    </div>
  );
}
