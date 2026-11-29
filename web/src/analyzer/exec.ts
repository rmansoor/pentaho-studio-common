import { buildMdx, measureName } from '../lib/mdx';
import type { AnalysisSpec, CubeMeta, OlapFilter, ParamValue } from '../lib/types';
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

export interface AnalysisExec {
  mdx: string;
  totalsMdx: string | null;
  measureCaptions: Record<string, string>;
  filterText: string;
  filterParts: { param?: string; text: string }[];
  params: ExecParam[];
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
  const mdx = buildMdx(s, meta.cube, depthOf).mdx;
  const totalsMdx =
    s.options.grandTotalRows && s.rows.length
      ? buildMdx({ ...s, rows: [], measures: s.measures.map((m) => ({ ...m, sort: null })) }, meta.cube, depthOf).mdx
      : null;
  const measureCaptions = Object.fromEntries(s.measures.map((m) => [measureName(m), m.caption]));
  const caption = (u: string) => meta.measures.find((m) => m.uniqueName === u)?.caption ?? u;
  const filterParts = s.filters.map((f) => ({ ...(f.kind === 'members' && f.param ? { param: f.param } : {}), text: describeFilter(f, caption) }));
  const params: ExecParam[] = [
    ...own.flatMap((f): ExecParam[] =>
      f.kind === 'members' ? [{ name: f.id, label: f.caption, level: f.level, hierarchy: f.hierarchy, mode: f.mode, values: f.members }] : [],
    ),
    ...bindings.map((b) => ({ name: b.param, label: b.label, level: b.level, hierarchy: b.hierarchy, values: b.values, allowAll: true })),
  ];
  return { mdx, totalsMdx, measureCaptions, filterText: filterParts.map((p) => p.text).join('; '), filterParts, params };
}
