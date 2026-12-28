/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { labelTexts } from '../i18n/labels';
import { reportTexts as tx } from '../i18n/report';
import type { CalcError, MetaColumn, MetaQueryResult, ParamValue, ReportColumn, ReportFilter, ReportGroup, ReportSpec, SummaryType } from '../lib/types';

export function newReport(domain: string, model: string, modelName: string): ReportSpec {
  return {
    version: 1,
    kind: 'report',
    title: modelName ? `${modelName} report` : 'Untitled report',
    domain,
    model,
    modelName,
    columns: [],
    groups: [],
    filters: [],
    options: { distinct: true, rowLimit: 1000, pageSize: 50, template: 'clean', showGrandTotal: true, showRowNumbers: false },
  };
}

export const isNumeric = (dt: string) => dt === 'NUMERIC';
export const isCalc = (c: ReportColumn) => !!c.calc;

/**
 * The total a new column gets (CWBA-511): sums and counts add up, a minimum keeps the least, a maximum the most.
 * Averages and distinct counts get the database's own figure over the group's rows (CWBA-522, see {@link exactTotal}).
 */
export function defaultSummary(c: MetaColumn): SummaryType {
  if (!isNumeric(c.dataType)) return 'NONE';
  switch (c.defaultAggregation) {
    case 'SUM':
    case 'COUNT':
      return 'SUM';
    case 'MINIMUM':
      return 'MINIMUM';
    case 'MAXIMUM':
      return 'MAXIMUM';
    case 'AVERAGE':
      return 'AVERAGE';
    case 'COUNT_DISTINCT':
      return 'COUNT_DISTINCT';
    default:
      return 'NONE';
  }
}

/** Aggregations whose totals no figure made from the report's rows gets right: the database works them out (CWBA-522). */
export const EXACT_TOTAL_AGGREGATIONS = ['AVERAGE', 'COUNT_DISTINCT'];

/**
 * Whether a column's subtotals and grand total are the database's own figure (CWBA-522): an average or a distinct
 * count whose summary is the same aggregation, worked out over all the rows each group covers (the health score's
 * average over three segments is 53.4, not 56.5 nor 169.4). They come from {@link totalsQueries}.
 */
export const exactTotal = (c: Pick<ReportColumn, 'aggregation' | 'summary' | 'calc'>): boolean =>
  !c.calc && EXACT_TOTAL_AGGREGATIONS.includes(c.aggregation) && c.summary === c.aggregation;

/**
 * Whether a total of this kind is right for values of this aggregation (CWBA-511). Adding up or averaging averages,
 * distinct counts, minimums or maximums gives a figure nobody asked for: the health score's average over three segments
 * isn't the sum of their averages, nor their average. The least, the most and how many rows stay true of any values.
 */
export function summaryAllowed(aggregation: string, summary: SummaryType): boolean {
  if (summary === aggregation && EXACT_TOTAL_AGGREGATIONS.includes(aggregation)) return true; // CWBA-522
  if (summary !== 'SUM' && summary !== 'AVERAGE') return true;
  return aggregation === 'NONE' || aggregation === 'SUM' || aggregation === 'COUNT' || !aggregation;
}

/** The total a column shows: its summary, or none when that would be wrong (also for reports saved before CWBA-511). */
export const shownSummary = (c: Pick<ReportColumn, 'aggregation' | 'summary'>): SummaryType =>
  summaryAllowed(c.aggregation, c.summary) ? c.summary : 'NONE';

/**
 * Body for POST /meta/query. Group fields come first, then the queried columns, then fields that calculated
 * columns use but the report does not show. Calculated columns are not queried (CWBA-96).
 */
export function queryBody(spec: ReportSpec, promptValues?: Record<string, string[]>) {
  if (spec.source) {
    // CWBA-104: the source's query returns its own columns; the report's fields are found in them by name
    const fields = [...spec.groups.map((g) => g.column), ...spec.columns.filter((c) => !isCalc(c)).map((c) => c.column)];
    return { domain: '', model: '', distinct: false, limit: spec.options.rowLimit, columns: fields.map((f) => ({ column: f, aggregation: 'NONE' })), filters: [], sorts: [] as { column: string; aggregation: string; dir: string }[] };
  }
  const cols = [
    ...spec.groups.map((g) => ({ column: g.column, aggregation: 'NONE' })),
    ...spec.columns.filter((c) => !isCalc(c)).map((c) => ({ column: c.column, aggregation: c.aggregation })),
  ];
  for (const r of spec.columns.flatMap((c) => c.calc?.refs ?? [])) {
    if (!cols.some((c) => c.column === r.column)) cols.push({ column: r.column, aggregation: r.aggregation });
  }
  const filters = spec.filters
    .map((f) => ({ ...f, values: promptValues?.[f.id] ?? f.values }))
    .filter((f) => f.op === 'IS_NULL' || f.op === 'NOT_NULL' || f.values.length > 0)
    .map((f) => ({ column: f.column, op: f.op, values: f.values, combine: f.combine ?? 'AND', ...aggOf(f) }));
  // A rank column orders the rows by its source within the innermost group (the server does the same).
  const rank = spec.columns.find((c) => c.calc?.kind === 'rank' && c.calc.source)?.calc;
  const rankSrc = rank ? spec.columns.find((c) => !isCalc(c) && c.column === rank.source) : undefined;
  const sorts = [
    ...spec.groups.map((g) => ({ column: g.column, aggregation: 'NONE', dir: g.sort })),
    ...(rank && rankSrc ? [{ column: rankSrc.column, aggregation: rankSrc.aggregation, dir: rank.dir === 'asc' ? 'ASC' : 'DESC' }] : []),
    ...spec.columns.filter((c) => c.sort && !isCalc(c) && c.column !== rankSrc?.column).map((c) => ({ column: c.column, aggregation: c.aggregation, dir: c.sort })),
  ];
  if (spec.options.layout === 'crosstab' && spec.crosstab) {
    // CWBA-100: only the crosstab's fields, sorted by the row fields, then the column fields (as the engine needs)
    const x = spec.crosstab;
    const agg = (f: string) => spec.columns.find((c) => c.column === f && !isCalc(c))?.aggregation ?? 'NONE';
    const xcols = [...x.rows, ...x.columns, ...x.measures].map((f) => ({ column: f, aggregation: agg(f) }));
    const xsorts = [...x.rows, ...x.columns].map((f) => ({ column: f, aggregation: agg(f), dir: 'ASC' as const }));
    return { domain: spec.domain, model: spec.model, distinct: spec.options.distinct, limit: spec.options.rowLimit, columns: xcols, filters, sorts: xsorts };
  }
  return { domain: spec.domain, model: spec.model, distinct: spec.options.distinct, limit: spec.options.rowLimit, columns: cols, filters, sorts };
}

/** A dashboard parameter bound to a column of this report. */
export interface ColumnBinding {
  param: string;
  label: string;
  column: string;
  category: string;
  caption: string;
  dataType: string;
  values: ParamValue[];
}

const NULL_OPS = new Set(['IS_NULL', 'NOT_NULL']);

/**
 * Execution snapshot for server runs. Unlike queryBody, filters keep their id as `param` and stay
 * in the query even without values, so a schedule (or a dashboard parameter) can supply them; the
 * server drops filters that end up empty.
 */
export function reportExec(spec: ReportSpec, bindings: ColumnBinding[] = []) {
  if (spec.source) {
    // CWBA-104: the server reads the query's fields (in SELECT order) and parameters from here
    return {
      query: { columns: spec.source.columns.map((c) => ({ column: c.name, aggregation: 'NONE' })), filters: [] },
      params: spec.source.params.map((p) => ({ name: p.name, label: p.label, op: p.multi ? 'IN' : 'EQUAL', column: p.name, values: p.default.map((v) => ({ u: v, c: v })) })),
    };
  }
  const base = queryBody({ ...spec, filters: [] });
  const bound = new Set(bindings.map((b) => b.column));
  const own = spec.filters.filter((f) => !bound.has(f.column));
  const filters = [
    ...own.map((f) => ({ column: f.column, op: f.op, values: f.values, combine: f.combine ?? 'AND', ...aggOf(f), ...(NULL_OPS.has(f.op) ? {} : { param: f.id }) })),
    ...bindings.map((b) => ({ column: b.column, op: 'IN', values: b.values.map((v) => v.c), combine: 'AND', param: b.param })),
  ];
  const params = [
    ...own.filter((f) => !NULL_OPS.has(f.op)).map((f) => ({ name: f.id, label: f.prompt?.label || f.caption, op: f.op, column: f.column, values: f.values.map((v) => ({ u: v, c: v })) })),
    ...bindings.map((b) => ({ name: b.param, label: b.label, op: 'IN', column: b.column, values: b.values })),
  ];
  return { query: { ...base, filters }, params };
}

/** At most this many groups at one level get an exact total; with more, the totals stay empty (CWBA-522). */
export const TOTALS_GROUP_LIMIT = 5000;

/** One level's exact totals (CWBA-522): `depth` is the group level whose footers they fill, -1 for the grand total. */
export interface TotalsQuery {
  depth: number;
  body: ReturnType<typeof queryBody>;
}
export interface ReportTotals {
  depth: number;
  result: MetaQueryResult;
}

const totalKey = (column: string, aggregation: string) => `${column}|${aggregation}`;

/** The columns with exact totals, once each, as the totals queries select them after their group columns. */
function exactColumns(spec: ReportSpec): { column: string; aggregation: string }[] {
  const seen = new Set<string>();
  return spec.columns.filter(exactTotal).flatMap((c) => {
    const k = totalKey(c.column, c.aggregation);
    if (seen.has(k)) return [];
    seen.add(k);
    return [{ column: c.column, aggregation: c.aggregation }];
  });
}

/**
 * The queries for exact totals (CWBA-522): for each group level with a footer, the report's query grouped by that
 * level and the ones outside it, selecting only the columns with {@link exactTotal}; and one with no groups for the
 * grand total. Each runs with the report's filters and prompt values, so it covers the same rows. None for a source
 * query (its columns aren't aggregated), a crosstab, or a report with a filter on an aggregated value, whose rows a
 * coarser grouping would choose differently.
 */
export function totalsQueries(spec: ReportSpec, promptValues?: Record<string, string[]>): TotalsQuery[] {
  const exact = exactColumns(spec);
  if (!exact.length || spec.source || (spec.options.layout === 'crosstab' && spec.crosstab)) return [];
  if (spec.filters.some((f) => f.aggregation && f.aggregation !== 'NONE')) return [];
  const base = queryBody(spec, promptValues);
  const level = (depth: number): TotalsQuery => ({
    depth,
    body: {
      ...base,
      distinct: false,
      limit: TOTALS_GROUP_LIMIT,
      columns: [...spec.groups.slice(0, depth + 1).map((g) => ({ column: g.column, aggregation: 'NONE' })), ...exact],
      sorts: [],
    },
  });
  const out = spec.groups.flatMap((g, d) => (g.showSummary ? [level(d)] : []));
  if (spec.options.showGrandTotal) out.push(level(-1));
  return out;
}

export type Cell = string | number | boolean | null;
export interface ReportLine {
  kind: 'group-head' | 'data' | 'group-foot' | 'grand';
  depth: number;
  label?: string;
  values: Cell[]; // aligned with spec.columns
  rowNumber?: number;
  rawIndex?: number;
  /** A group start that is not shown (group laid out as a column): still a page/repeat boundary. */
  hidden?: boolean;
}

export function summarize(values: Cell[], t: SummaryType): number | null {
  if (t === 'NONE') return null;
  if (t === 'COUNT') return values.filter((v) => v !== null && v !== '').length;
  if (t === 'COUNT_DISTINCT') return new Set(values.filter((v) => v !== null)).size;
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (!nums.length) return null;
  switch (t) {
    case 'SUM':
      return nums.reduce((a, b) => a + b, 0);
    case 'AVERAGE':
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    case 'MINIMUM':
      return Math.min(...nums);
    case 'MAXIMUM':
      return Math.max(...nums);
  }
  return null;
}

/** A source's parameters as report filters with prompts, so the prompt bar and schedules show them (CWBA-104). */
export function sourcePrompts(spec: ReportSpec): ReportFilter[] {
  return (spec.source?.params ?? []).map((p) => ({
    id: p.name, column: p.name, category: '', caption: p.label || p.name, dataType: p.type, op: p.multi ? 'IN' : 'EQUAL', values: p.default,
    prompt: { label: p.label || p.name, multi: !!p.multi, control: p.type === 'DATE' ? 'date' : p.multi ? 'textarea' : 'text' },
  }) as ReportFilter);
}

/** Calculated values from the server (POST /formula/calc), one row per query row. */
export interface CalcResult {
  columns: string[];
  values: Cell[][];
  errors: Record<string, CalcError>;
}

/** Where each report column's value is in a query row (index), or a calculated column (-1). */
export function columnSources(spec: ReportSpec): number[] {
  let next = spec.groups.length;
  return spec.columns.map((c) => (c.groupIndex !== undefined ? c.groupIndex : isCalc(c) ? -1 : next++));
}

/**
 * The report as displayed (CWBA-97): groups laid out as columns lead the columns (their value shows only when it
 * changes, by default). Use for layout and the table, not for the query.
 */
export function displaySpec(spec: ReportSpec): ReportSpec {
  const lead: ReportColumn[] = spec.groups.flatMap((g, i) =>
    g.layout === 'column'
      ? [{ id: `group-${g.id}`, column: g.column, category: g.category, caption: g.caption, dataType: g.dataType, aggregation: 'NONE', summary: 'NONE', hideRepeated: g.hideRepeated ?? true, groupIndex: i }]
      : [],
  );
  return lead.length ? { ...spec, columns: [...lead, ...spec.columns] } : spec;
}

/** A group footer's label: the group's footerLabel with {value}, else "<value> total". */
/** A group footer's label: the report's own, with {value} for the group's value, else "… total" in the user's language. */
export const footerText = (g: ReportGroup | undefined, value: string) => {
  const own = g?.footerLabel?.trim();
  return own ? own.split('{value}').join(value) : tx('model.groupTotal', { value });
};

const groupKey = (v: unknown) => (v === null ? '(empty)' : String(v));

/**
 * Turns the flat result into group headers, data rows, group footers and a grand total. `totals` holds the results of
 * {@link totalsQueries}, for the columns with {@link exactTotal}; without them those totals stay empty.
 */
export function layoutReport(spec: ReportSpec, res: MetaQueryResult, calc?: CalcResult | null, totals?: ReportTotals[] | null): ReportLine[] {
  const g = spec.groups.length;
  const exact = exactColumns(spec).map((c) => totalKey(c.column, c.aggregation));
  // exact totals by level and group path (CWBA-522); none while they load, when cut short, or for a cut-short report
  const byLevel = new Map<number, Map<string, Cell[]>>();
  for (const t of res.truncated ? [] : totals ?? []) {
    if (t.result.truncated) continue;
    const m = new Map<string, Cell[]>();
    for (const row of t.result.rows) m.set(row.slice(0, t.depth + 1).map(groupKey).join('\u0000'), row.slice(t.depth + 1) as Cell[]);
    byLevel.set(t.depth, m);
  }
  const exactValue = (depth: number, path: string[], c: ReportColumn): Cell => {
    const row = byLevel.get(depth)?.get(path.join('\u0000'));
    const i = exact.indexOf(totalKey(c.column, c.aggregation));
    return row && i >= 0 ? (row[i] ?? null) : null;
  };
  const footValue = (c: ReportColumn, values: Cell[], depth: number, path: string[]): Cell =>
    exactTotal(c) ? exactValue(depth, path, c) : summarize(values, shownSummary(c));
  const src = columnSources(spec);
  const calcIdx = spec.columns.map((c) => (calc && isCalc(c) ? calc.columns.indexOf(c.column) : -1));
  const valuesOf = (row: MetaQueryResult['rows'][number], ri: number): Cell[] =>
    spec.columns.map((_, i) => (src[i] >= 0 ? ((row[src[i]] ?? null) as Cell) : calcIdx[i] >= 0 ? (calc!.values[ri]?.[calcIdx[i]] ?? null) : null));
  const out: ReportLine[] = [];
  const open: { key: string; start: number }[] = [];
  const dataSince = (start: number) => out.slice(start).filter((l) => l.kind === 'data');
  const closeTo = (level: number) => {
    while (open.length > level) {
      const grp = open.pop()!;
      const depth = open.length;
      const rows = dataSince(grp.start);
      if (spec.groups[depth]?.showSummary && spec.columns.some((c) => shownSummary(c) !== 'NONE' || c.sparkline)) {
        const path = [...open.map((o) => o.key), grp.key];
        out.push({ kind: 'group-foot', depth, label: footerText(spec.groups[depth], grp.key), values: spec.columns.map((c, i) => footValue(c, rows.map((r) => r.values[i]), depth, path)) });
      }
    }
  };
  let n = 0;
  res.rows.forEach((row, ri) => {
    const keys = row.slice(0, g).map(groupKey);
    let level = 0;
    while (level < open.length && open[level].key === keys[level]) level++;
    closeTo(level);
    for (let d = level; d < g; d++) {
      if (spec.groups[d].layout !== 'column') out.push({ kind: 'group-head', depth: d, label: `${spec.groups[d].caption}: ${keys[d]}`, values: [] });
      else out.push({ kind: 'group-head', depth: d, label: `${spec.groups[d].caption}: ${keys[d]}`, values: [], hidden: true });
      open.push({ key: keys[d], start: out.length });
    }
    out.push({ kind: 'data', depth: g, values: valuesOf(row, ri), rowNumber: ++n, rawIndex: ri });
  });
  closeTo(0);
  if (spec.options.showGrandTotal && spec.columns.some((c) => shownSummary(c) !== 'NONE' || c.sparkline) && res.rows.length) {
    const data = out.filter((l) => l.kind === 'data');
    out.push({ kind: 'grand', depth: 0, label: tx('model.grandTotal'), values: spec.columns.map((c, i) => footValue(c, data.map((r) => r.values[i]), -1, [])) });
  }
  return out;
}

/**
 * Pages hold `pageSize` data rows; headers/footers travel with their rows. Groups with pageBreakBefore start a new
 * page (CWBA-97), as in the engine's output.
 */
export function paginate(lines: ReportLine[], pageSize: number, groups: ReportGroup[] = []): ReportLine[][] {
  const breakAt = new Set(groups.map((g, i) => (g.pageBreakBefore ? i : -1)).filter((i) => i >= 0));
  if (pageSize <= 0 && !breakAt.size) return [lines];
  const pages: ReportLine[][] = [];
  let cur: ReportLine[] = [];
  let count = 0;
  for (const l of lines) {
    if (l.kind === 'group-head' && breakAt.has(l.depth) && cur.some((x) => x.kind === 'data')) {
      pages.push(cur);
      cur = [];
      count = 0;
    }
    if (pageSize > 0 && l.kind === 'data' && count >= pageSize) {
      pages.push(cur);
      cur = [];
      count = 0;
    }
    if (l.kind === 'data') count++;
    cur.push(l);
  }
  if (cur.length) pages.push(cur);
  return pages.length ? pages : [[]];
}

/** An id → display name table whose names follow the user's language (CWBA-54); the ids stay as they are. */
function translated<K extends string>(area: 'summary' | 'aggregation' | 'operators', ids: K[]): Record<K, string> {
  const table = {} as Record<K, string>;
  for (const id of ids) Object.defineProperty(table, id, { enumerable: true, get: () => labelTexts(`${area}.${id}` as Parameters<typeof labelTexts>[0]) });
  return table;
}

export const SUMMARY_LABEL: Record<SummaryType, string> = translated('summary', ['NONE', 'SUM', 'AVERAGE', 'COUNT', 'COUNT_DISTINCT', 'MINIMUM', 'MAXIMUM']);
export const AGG_LABEL: Record<string, string> = translated('aggregation', ['NONE', 'SUM', 'AVERAGE', 'COUNT', 'COUNT_DISTINCT', 'MINIMUM', 'MAXIMUM']);

export const OP_LABEL: Record<string, string> = translated('operators', ['EQUAL', 'NOT_EQUAL', 'IN', 'NOT_IN', 'GT', 'GTE', 'LT', 'LTE', 'BETWEEN', 'CONTAINS', 'NOT_CONTAINS', 'BEGINS_WITH', 'ENDS_WITH', 'IS_NULL', 'NOT_NULL']);

/** The query's `aggregation` for a filter on a total (CWBA-175); row filters carry none. */
function aggOf(f: ReportFilter): { aggregation?: string } {
  return f.aggregation && f.aggregation !== 'NONE' ? { aggregation: f.aggregation } : {};
}

/** Aggregations a filter can compare: sums and averages of numbers, counts of anything, min/max of numbers and dates. */
export function filterAggregations(dataType: string, allowed: string[]): string[] {
  const all = dataType === 'NUMERIC' ? ['SUM', 'AVERAGE', 'COUNT', 'COUNT_DISTINCT', 'MINIMUM', 'MAXIMUM']
    : dataType === 'DATE' ? ['COUNT', 'COUNT_DISTINCT', 'MINIMUM', 'MAXIMUM'] : ['COUNT', 'COUNT_DISTINCT'];
  // counts are always offered; the others when the model allows them for the column (or lists none)
  return all.filter((a) => a.startsWith('COUNT') || !allowed.length || allowed.includes(a));
}

/** The type a filter on this aggregation compares (counts, sums and averages are numbers). */
export function filterDataType(dataType: string, aggregation?: string): string {
  if (!aggregation || aggregation === 'NONE' || aggregation === 'MINIMUM' || aggregation === 'MAXIMUM') return dataType;
  return 'NUMERIC';
}

/** Comparison operators only for a filter on a total (there is no list of totals to pick from). */
export const AGG_FILTER_OPS = ['GT', 'GTE', 'LT', 'LTE', 'EQUAL', 'NOT_EQUAL', 'BETWEEN'];

/** Names of the totals a filter can compare, in the user's language (CWBA-54); the keys stay the same. */
export const AGG_FILTER_LABEL: Record<string, string> = {};
for (const k of ['SUM', 'AVERAGE', 'COUNT', 'COUNT_DISTINCT', 'MINIMUM', 'MAXIMUM'] as const)
  Object.defineProperty(AGG_FILTER_LABEL, k, { enumerable: true, get: () => tx(`aggFilter.${k}`) });

export function filterCaption(f: ReportFilter): string {
  return f.aggregation && f.aggregation !== 'NONE' ? tx('model.filterOn', { aggregation: AGG_FILTER_LABEL[f.aggregation] ?? f.aggregation, caption: f.caption }) : f.caption;
}

export function opsFor(dataType: string): string[] {
  if (dataType === 'NUMERIC' || dataType === 'DATE') return ['EQUAL', 'NOT_EQUAL', 'IN', 'NOT_IN', 'GT', 'GTE', 'LT', 'LTE', 'BETWEEN', 'IS_NULL', 'NOT_NULL'];
  return ['IN', 'NOT_IN', 'EQUAL', 'NOT_EQUAL', 'CONTAINS', 'NOT_CONTAINS', 'BEGINS_WITH', 'ENDS_WITH', 'IS_NULL', 'NOT_NULL'];
}

export function describeReportFilter(f: ReportFilter): string {
  const caption = filterCaption(f);
  if (f.op === 'IS_NULL' || f.op === 'NOT_NULL') return labelTexts('filter.describedEmpty', { caption, op: OP_LABEL[f.op] ?? f.op });
  const vals = f.op === 'BETWEEN' ? `${f.values[0] ?? '…'} and ${f.values[1] ?? '…'}` : f.values.slice(0, 3).join(', ') + (f.values.length > 3 ? ` +${f.values.length - 3}` : '');
  return labelTexts('filter.described', { caption, op: OP_LABEL[f.op] ?? f.op, values: vals || labelTexts('filter.any') });
}

export type { ReportColumn, ReportGroup };
