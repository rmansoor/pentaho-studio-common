import { bracket, crossJoin, filterSets, groupByHierarchy } from './mdx';
import type { PivotModel } from './pivot';
import { defaultTotals } from './totals';
import type { AnalysisSpec, CellSetJson, CubeMeta, LevelField, OlapFilter, OlapMember, TotalType } from './types';

/**
 * The query behind Show details (CWBA-408): the clicked cell with every filter of the report as the viewer sees it, so
 * the rows are the ones the number is made of.
 *
 * Mondrian lists rows for a cell whose slicer holds sets: several values, exclusions, name and date filters. Filters
 * that depend on values (Top N, "where Sales > 500", last N with data) are looked up first, with the report's own sets
 * ({@link filterSets}), and written out as members: the cell's query can't hold the definitions they need, and on an
 * axis Mondrian works them out as the report does.
 */

/** More members than this in one filter are not written out; the filter is left out and the caller must say so. */
export const MAX_DETAIL_MEMBERS = 1_000;

const byValue = (f: OlapFilter) => f.kind === 'topN' || f.kind === 'measure' || f.kind === 'lastN';

/** One set of the cell's slicer. */
interface Part {
  /** The set, when it can be written as it is. */
  set: string | null;
  /** Otherwise the query that finds its members, given what the hidden hierarchies were limited to. */
  lookup: string | null;
  /** The filters the looked-up members stand for. */
  filters: OlapFilter[];
  /** What to use when there are too many members to write out; null for "don't limit". */
  without: string | null;
}

export interface DetailsPlan {
  cube: string;
  measure: string;
  parts: Part[];
}

export interface DetailsQuery {
  /** Null when the filters leave nothing. */
  mdx: string | null;
  /** Filters that couldn't be applied: say so before showing any rows. */
  leftOut: OlapFilter[];
}

/**
 * What a pivot cell is for: its deepest member in each hierarchy. A hierarchy that is totalled away has none. A
 * subtotal row doesn't say which member it totals, so that is read from the rows above it.
 */
export function cellMembers(model: Pick<PivotModel, 'rows' | 'columns'>, r: number, c: number): OlapMember[] {
  const row = model.rows[r];
  const above = row.kind === 'subtotal' ? model.rows.slice(0, r).reverse().find((x) => x.kind === 'data') : undefined;
  if (row.kind === 'subtotal' && !above) throw new Error('This subtotal has no rows above it');
  const headers = above ? above.headers.slice(0, (row.depth ?? 0) + 1) : row.kind === 'data' ? row.headers : [];
  const deepest = new Map<string, OlapMember>();
  for (const { member: m } of [...headers, ...model.columns[c].path]) if (m && m.d >= (deepest.get(m.h)?.d ?? -1)) deepest.set(m.h, m);
  return [...deepest.values()];
}

/** What a total cell shows (CWBA-501): the cube's total, or a number worked out from the rows on screen. */
export interface CellTotal {
  type: TotalType;
  /** "total", "sum of the rows shown", … */
  name: string;
}

const SHOWN: Record<TotalType, string> = { AGG: 'total', SUM: 'sum of the rows shown', AVG: 'average of the rows shown', MIN: 'smallest of the rows shown', MAX: 'largest of the rows shown' };

/** Which total a cell is, as buildPivot made it; null for an ordinary cell. */
export function cellTotal(model: Pick<PivotModel, 'rows' | 'columns'>, r: number, c: number): CellTotal | null {
  const row = model.rows[r];
  const col = model.columns[c];
  if (row.kind === 'data' && !isTotalColumn(col)) return null;
  const chosen = defaultTotals(col.measure);
  // subtotal rows and total columns show one total per measure: the cube's, else the first one chosen
  const type = row.kind === 'total' && row.totalType !== 'AGG' ? row.totalType : chosen.includes('AGG') ? 'AGG' : chosen[0];
  return type ? { type, name: SHOWN[type] } : null;
}

export const isTotalColumn = (col: { key: string }) => col.key.startsWith('coltotal-');

/** @param source the analysis as the viewer sees it, with the viewer's own prompt choices */
export function detailsPlan(source: AnalysisSpec, meta: CubeMeta, depthOf: (level: string) => number, measure: string, members: OlapMember[]): DetailsPlan {
  const plain = (l: LevelField): LevelField => ({ ...l, sort: null });
  const spec: AnalysisSpec = { ...source, rows: source.rows.map(plain), columns: source.columns.map(plain) };
  const hasAll = (h: string) => meta.dimensions.flatMap((d) => d.hierarchies).find((x) => x.uniqueName === h)?.hasAll ?? false;
  const axes = [...groupByHierarchy(spec.rows, depthOf), ...groupByHierarchy(spec.columns, depthOf)];
  const from = `\nFROM ${bracket(meta.cube)}`;
  const find = (set: string, sets: ReturnType<typeof filterSets>, where: string) =>
    `${sets.definitions.length ? `WITH\n  ${sets.definitions.join('\n  ')}\n` : ''}SELECT\n  {${measure}} ON COLUMNS,\n  ${set} ON ROWS${from}${where}`;
  const parts: Part[] = [];

  for (const g of axes) {
    const filters = spec.filters.filter((f) => f.hierarchy === g.hierarchy);
    const at = members.find((m) => m.h === g.hierarchy);
    // filters at or above the clicked member chose it; only one below it, down to what is shown, limits a subtotal
    const limited = at ? at.d < depthOf(g.deepest.level) && filters.some((f) => depthOf(f.level) > at.d) : filters.length > 0 || !hasAll(g.hierarchy);
    if (!limited) {
      if (at) parts.push({ set: `{${at.u}}`, lookup: null, filters: [], without: null });
      continue;
    }
    const sets = filterSets(spec, depthOf, meta);
    const shown = sets.axis(g);
    const set = at ? `Intersect(Descendants(${at.u}, ${g.deepest.level}), ${shown})` : shown;
    const ranked = filters.filter(byValue);
    parts.push(ranked.length ? { set: null, lookup: find(set, sets, sets.slicer()), filters: ranked, without: at ? `{${at.u}}` : null } : { set, lookup: null, filters: [], without: null });
  }

  // hierarchies that filter the report without being shown
  const slicerOf = (s: AnalysisSpec) => {
    const sets = filterSets(s, depthOf, meta);
    return { sets, set: sets.slicer().replace(/^\s*WHERE /, '') };
  };
  const { sets, set } = slicerOf(spec);
  const ranked = spec.filters.filter((f) => byValue(f) && !axes.some((g) => g.hierarchy === f.hierarchy));
  if (ranked.length) parts.push({ set: null, lookup: find(set, sets, ''), filters: ranked, without: slicerOf({ ...spec, filters: spec.filters.filter((f) => !ranked.includes(f)) }).set || null });
  else if (set) parts.push({ set, lookup: null, filters: [], without: null });
  return { cube: meta.cube, measure, parts };
}

/** The plan as one single-cell query, asking `run` for the members of value-based filters first. */
export async function detailsQuery(plan: DetailsPlan, run: (mdx: string) => Promise<CellSetJson>): Promise<DetailsQuery> {
  const leftOut: OlapFilter[] = [];
  const sets: string[] = [];
  for (const p of plan.parts) {
    if (!p.lookup) {
      if (p.set) sets.push(p.set);
      continue;
    }
    const cs = await run(p.lookup);
    // one column of members for each hierarchy looked up; together they are every combination of them
    const found = (cs.rows[0] ?? []).map((_, i) => [...new Set(cs.rows.map((r) => r[i].u))]);
    if (!cs.rows.length) return { mdx: null, leftOut: [] };
    if (cs.truncated || found.some((us) => us.length > MAX_DETAIL_MEMBERS)) {
      leftOut.push(...p.filters);
      if (p.without) sets.push(p.without);
    } else sets.push(...found.map((us) => `{${us.join(', ')}}`));
  }
  return { mdx: `SELECT {${plan.measure}} ON COLUMNS\nFROM ${bracket(plan.cube)}${sets.length ? `\nWHERE ${crossJoin(sets)}` : ''}`, leftOut };
}

/** Whether two cell values are the same number, give or take rounding. */
export function sameNumber(a: unknown, b: unknown): boolean {
  if (typeof a !== 'number' || typeof b !== 'number') return (a ?? null) === (b ?? null);
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}
