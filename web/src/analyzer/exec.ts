/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { buildMdx, measureName } from '../lib/mdx';
import { hasCubeTotal, totalsQueries, wantsTotals, type TotalsQuery } from '../lib/totals';
import type { AnalysisSpec, CubeMeta, MeasureField, OlapFilter, ParamValue } from '../lib/types';
import { describeFilter } from './describe';
import { depthLookup } from './useAnalysis';

/** A parameter the server may override when it runs a saved document (per schedule / per dashboard). */
export interface ExecParam {
  name: string;
  label: string;
  level: string;
  hierarchy: string;
  mode?: 'include' | 'exclude';
  values: ParamValue[];
  /** No values means "all members" (dashboard parameters); otherwise no values keeps the defaults. */
  allowAll?: boolean;
}

/**
 * Says how a saved query was built. Raise it here and in MdxBuilder.java (BUILD) when the same definition can give other
 * rows than before. The server warns about a stored query from another build only if its rows can differ (CWBA-446).
 */
export const QUERY_BUILD = 1;

export interface AnalysisExec {
  build: number;
  mdx: string;
  totalsMdx: string | null;
  /** The queries for the table's subtotals, grand totals and total columns, as on screen (CWBA-449); left out without them. */
  totals?: TotalsQuery[];
  measureCaptions: Record<string, string>;
  filterText: string;
  filterParts: { param?: string; text: string }[];
  params: ExecParam[];
  /** The filters relative to today: a scheduled run finds their dates in the query by these, and moves them. */
  dates?: Extract<OlapFilter, { kind: 'relativeDate' }>[];
}

/** A dashboard parameter bound to a level of this analysis. */
export interface LevelBinding {
  param: string;
  label: string;
  level: string;
  hierarchy: string;
  caption: string;
  values: ParamValue[];
}

/**
 * A measure in the grand total query (CWBA-409), where the rows' filters are in WHERE and their hierarchies have no
 * current member. One limited to a period counts its periods outright, and one without a total (a rank, or a change
 * between the rows' periods) is empty: asking Mondrian for it would fail the whole query.
 */
function totalled(m: MeasureField, s: AnalysisSpec, meta: CubeMeta): MeasureField {
  if (m.window?.set && s.rows.some((l) => l.hierarchy === m.window!.hierarchy)) return { ...m, expression: `Aggregate(${m.window.set}, ${m.base})` };
  return hasCubeTotal(m, s, meta, 'grand', false) ? m : { ...m, kind: 'calc', expression: 'NULL' };
}

/**
 * Execution snapshot saved with an analysis (and, with dashboard bindings, inside a dashboard) so
 * the server can run it without a browser. Every member-list filter becomes an overridable
 * parameter: its member set is wrapped in a marker the server fills with per-schedule values.
 */
export function analysisExec(spec: AnalysisSpec, meta: CubeMeta, bindings: LevelBinding[] = []): AnalysisExec {
  const depthOf = depthLookup(meta);
  const bound = new Set(bindings.map((b) => b.level));
  const own: OlapFilter[] = spec.filters
    .filter((f) => !(bound.has(f.level) && (f.kind === 'members' || f.kind === 'captions')))
    .map((f) => (f.kind === 'members' ? { ...f, param: f.id } : f));
  const extra: OlapFilter[] = bindings.map((b) => ({
    id: `p-${b.param}`,
    kind: 'members',
    mode: 'include',
    level: b.level,
    hierarchy: b.hierarchy,
    caption: b.caption,
    members: b.values,
    param: b.param,
  }));
  const s: AnalysisSpec = { ...spec, filters: [...own, ...extra] };
  const mdx = buildMdx(s, meta.cube, depthOf, meta).mdx;
  const totalsMdx =
    s.options.grandTotalRows && s.rows.length
      ? buildMdx({ ...s, rows: [], measures: s.measures.map((m) => ({ ...totalled(m, s, meta), sort: null })) }, meta.cube, depthOf, meta, s.rows).mdx
      : null;
  const totals = wantsTotals(s) ? totalsQueries(s, meta, depthOf) : null;
  const measureCaptions = Object.fromEntries(s.measures.map((m) => [measureName(m), m.caption]));
  const caption = (u: string) => meta.measures.find((m) => m.uniqueName === u)?.caption ?? u;
  const filterParts = s.filters.map((f) => ({ ...(f.kind === 'members' && f.param ? { param: f.param } : {}), text: describeFilter(f, caption) }));
  const params: ExecParam[] = [
    ...own.flatMap((f): ExecParam[] =>
      f.kind === 'members' ? [{ name: f.id, label: f.caption, level: f.level, hierarchy: f.hierarchy, mode: f.mode, values: f.members }] : [],
    ),
    ...bindings.map((b) => ({ name: b.param, label: b.label, level: b.level, hierarchy: b.hierarchy, values: b.values, allowAll: true })),
  ];
  const dates = s.filters.filter((f) => f.kind === 'relativeDate');
  return { build: QUERY_BUILD, mdx, totalsMdx, ...(totals ? { totals } : {}), measureCaptions, filterText: filterParts.map((p) => p.text).join('; '), filterParts, params, ...(dates.length ? { dates } : {}) };
}
