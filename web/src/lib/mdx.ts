/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { analysisTexts as tx } from '../i18n/analysis';
import type { AnalysisSpec, CubeMeta, LevelField, MeasureField, OlapFilter, ParamValue } from './types';

/**
 * Turns an AnalysisSpec into one MDX statement.
 *
 * Model (mirrors Pentaho Analyzer semantics):
 *  - rows / columns hold levels; several levels of the SAME hierarchy collapse to the deepest
 *    one (ancestors are rendered from the member path), different hierarchies are cross-joined.
 *  - measures are innermost on the column axis.
 *  - filters on a hierarchy that is on an axis restrict that axis set; others go to a
 *    compound slicer (WHERE CrossJoin(...)). In whatever order they were added, they apply as: members, text and
 *    dates; first / last N; measure conditions; top / bottom N, each ranked within the others (filterSets).
 *  - derived measures (% of, rank, running sum, trend, calculated) become WITH MEMBERs.
 */

export const mdxString = (s: string) => '"' + s.replace(/"/g, '""') + '"';

/** Escapes a name for use inside [ ] in MDX. */
export const bracket = (s: string) => '[' + s.replace(/]/g, ']]') + ']';

/**
 * A what-if value in a calculated measure's formula (CWBA-148): `Param("price_change", 0)` stands for the dashboard
 * parameter of that name, or the number given when there is none (the analysis on its own, or the parameter
 * unset). A dashboard puts its slider's value in; a scheduled run puts a marker the server fills with a number.
 */
export const SCENARIO_REF = /Param\(\s*"([\w-]+)"\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g;

/** A number as an MDX literal: negatives in brackets so `x * -2` stays valid. */
export const mdxNumber = (n: number) => (n < 0 ? `(${n})` : String(n));

/** The parameters a formula refers to with Param(...), each with its fallback value. */
export function scenarioRefs(expression: string | undefined): { name: string; fallback: number }[] {
  const out: { name: string; fallback: number }[] = [];
  for (const m of (expression ?? '').matchAll(SCENARIO_REF)) if (!out.some((r) => r.name === m[1])) out.push({ name: m[1], fallback: Number(m[2]) });
  return out;
}

/** The formula with each Param(...) replaced by `value(name, fallback)`. */
export function withScenarioRefs(expression: string, value: (name: string, fallback: number) => string): string {
  return expression.replace(SCENARIO_REF, (_, name: string, fallback: string) => value(name, Number(fallback)));
}

export function measureName(m: MeasureField): string {
  return m.kind === 'base' && m.base ? m.base : `[Measures].${bracket('__' + m.id)}`;
}

/** Splits a Mondrian unique name "[Markets].[EMEA].[France]" into its segments. */
export function splitUniqueName(u: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < u.length) {
    if (u[i] === '[') {
      let j = i + 1;
      let seg = '';
      while (j < u.length) {
        if (u[j] === ']' && u[j + 1] === ']') {
          seg += ']';
          j += 2;
        } else if (u[j] === ']') break;
        else seg += u[j++];
      }
      out.push(seg);
      i = j + 1;
    } else i++;
  }
  return out;
}

export interface AxisHierarchy {
  hierarchy: string;
  levels: LevelField[]; // ordered by appearance
  deepest: LevelField;
}

export function groupByHierarchy(fields: LevelField[], depthOf: (level: string) => number): AxisHierarchy[] {
  const out: AxisHierarchy[] = [];
  for (const f of fields) {
    let g = out.find((x) => x.hierarchy === f.hierarchy);
    if (!g) {
      g = { hierarchy: f.hierarchy, levels: [], deepest: f };
      out.push(g);
    }
    g.levels.push(f);
    if (depthOf(f.level) > depthOf(g.deepest.level)) g.deepest = f;
  }
  return out;
}

const OPS: Record<string, string> = { GT: '>', GTE: '>=', LT: '<', LTE: '<=', EQ: '=', NEQ: '<>' };

function memberSet(members: { u: string }[]) {
  return '{' + members.map((m) => m.u).join(', ') + '}';
}

const UNIQUE_NAME = /^\[(?:[^\]]|\]\])*\](?:\.\[(?:[^\]]|\]\])*\])+$/;

/**
 * Set expression for parameter values on a level. Mirrors StudioParams.memberSet on the server:
 * the members themselves when every value is a unique name in the hierarchy, else the level's
 * members whose caption matches, and all members of the level when there are no values.
 */
export function paramSet(level: string, hierarchy: string, values: ParamValue[]): string {
  if (!values.length) return `{${level}.Members}`;
  if (values.every((v) => UNIQUE_NAME.test(v.u) && v.u.startsWith(hierarchy + '.'))) return memberSet(values);
  return `Filter(${level}.Members, ${values.map((v) => `${hierarchy}.CurrentMember.Caption = ${mdxString(v.c)}`).join(' OR ')})`;
}

/**
 * Member set of a 'members' filter. In server snapshots (filter.param set) the set is wrapped in
 * a marker the server replaces with per-schedule values: /*@p:NAME*\/<set>/*@/p*\/
 */
function filterMemberSet(f: Extract<OlapFilter, { kind: 'members' }>): string {
  if (!f.param) return memberSet(f.members);
  if (!/^[\w-]+$/.test(f.param)) throw new Error(tx('build.badParameter', { name: f.param }));
  return `/*@p:${f.param}*/${paramSet(f.level, f.hierarchy, f.members)}/*@/p*/`;
}

/** Set of members of `level` that satisfy the filter (used for slicer & for top-N on ancestor levels). */
function filteredLevelSet(f: OlapFilter): string {
  const all = `${f.level}.Members`;
  const cur = `${f.hierarchy}.CurrentMember`;
  switch (f.kind) {
    case 'members':
      return f.mode === 'include' ? filterMemberSet(f) : `Except(${all}, ${filterMemberSet(f)})`;
    case 'captions': {
      const cond = f.captions.map((c) => `${cur}.Caption = ${mdxString(c)}`).join(' OR ') || 'false';
      return f.mode === 'include' ? `Filter(${all}, ${cond})` : `Filter(${all}, NOT (${cond}))`;
    }
    case 'contains':
      return `Filter(${all}, InStr(${cur}.Caption, ${mdxString(f.text)}) ${f.negate ? '=' : '>'} 0)`;
    case 'topN':
      return `${f.mode === 'top' ? 'TopCount' : 'BottomCount'}(${all}, ${Math.max(1, Math.floor(f.count))}, ${f.measure})`;
    case 'measure':
      return `Filter(${all}, ${measureCondition(f.measure, f.op, f.values)})`;
    case 'lastN':
      return lastNSet(all, f);
    case 'relativeDate':
      return relativeDateSet(f);
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Formats a date with a Java SimpleDateFormat-style pattern as used by Mondrian's
 * AnalyzerDateFormat annotation: yyyy yy q MMMM MMM MM M dd d, and 'quoted' literals.
 */
export function formatDatePattern(pattern: string, d: Date): string {
  const y = d.getFullYear();
  const m = d.getMonth();
  const tokens: Record<string, string> = {
    yyyy: String(y),
    yy: String(y).slice(-2),
    q: String(Math.floor(m / 3) + 1),
    MMMM: MONTHS_LONG[m],
    MMM: MONTHS[m],
    MM: String(m + 1).padStart(2, '0'),
    M: String(m + 1),
    dd: String(d.getDate()).padStart(2, '0'),
    d: String(d.getDate()),
  };
  let out = '';
  for (let i = 0; i < pattern.length; ) {
    if (pattern[i] === "'") {
      const j = pattern.indexOf("'", i + 1);
      out += j < 0 ? pattern.slice(i + 1) : pattern.slice(i + 1, j);
      i = j < 0 ? pattern.length : j + 1;
      continue;
    }
    const tok = ['yyyy', 'MMMM', 'MMM', 'yy', 'MM', 'dd', 'q', 'M', 'd'].find((t) => pattern.startsWith(t, i));
    if (tok) {
      out += tokens[tok];
      i += tok.length;
    } else out += pattern[i++];
  }
  return out;
}

/** Set of the last N periods ending at the period containing `asOf` (default today). */
export function relativeDateSet(f: { hierarchy: string; count: number; includeCurrent: boolean; dateFormat: string; asOf?: string | null }, now = new Date()): string {
  const ref = f.asOf ? new Date(`${f.asOf}T12:00:00`) : now;
  const cur = `${f.hierarchy}.${formatDatePattern(f.dateFormat, ref)}`;
  const n = Math.max(1, Math.floor(f.count));
  return f.includeCurrent ? `{${cur}.Lag(${n - 1}) : ${cur}}` : `{${cur}.Lag(${n}) : ${cur}.Lag(1)}`;
}

/** First / last N members of a level that have data for the measure (e.g. the latest 3 months). */
function lastNSet(set: string, f: { from: 'last' | 'first'; count: number; measure: string }) {
  const n = Math.max(1, Math.floor(f.count));
  return `${f.from === 'last' ? 'Tail' : 'Head'}(Filter(${set}, NOT IsEmpty(${f.measure})), ${n})`;
}

function measureCondition(measure: string, op: string, values: number[]): string {
  if (op === 'BETWEEN') return `${measure} >= ${num(values[0])} AND ${measure} <= ${num(values[1])}`;
  return `${measure} ${OPS[op] ?? '>'} ${num(values[0])}`;
}

function num(v: number | undefined): string {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(tx('build.notNumber'));
  return String(n);
}

export function crossJoin(sets: string[]): string {
  if (sets.length === 0) return '';
  return sets.reduce((acc, s) => (acc ? `CrossJoin(${acc}, ${s})` : s), '');
}

/**
 * One axis: the cross join of its hierarchies' sets. A hierarchy sorted by name is sorted after the cross join, not
 * before: Mondrian works out a NON EMPTY cross join in SQL only from plain sets, and an Order inside one makes it build
 * every combination first (CWBA-1227). Sorting is stable, so the keys go from the last sorted hierarchy to the first;
 * an unsorted hierarchy before a sorted one keeps the cube's order by its rank in its own set. For the same reason
 * the cube's order comes from one Hierarchize around the whole cross join, not one around each of its sets: it puts
 * the combinations in the same order (CWBA-1226). As MdxBuilder.axisSet.
 */
export function axisSet(groups: AxisHierarchy[], sets: Pick<FilterSets, 'axis' | 'crossJoinArg'>): string {
  if (groups.length < 2) return crossJoin(groups.map((g) => sets.axis(g)));
  const dir = (g: AxisHierarchy) => g.levels.find((l) => l.sort)?.sort ?? null;
  const last = groups.map((g) => dir(g) !== null).lastIndexOf(true);
  const parts = groups.map((g) => sets.crossJoinArg(g));
  const joined = crossJoin(parts);
  let out = parts.some((set, i) => set !== `${groups[i]!.deepest.level}.Members`) ? `Hierarchize(${joined})` : joined;
  for (let i = last; i >= 0; i--) {
    const g = groups[i]!;
    const d = dir(g);
    out = d ? `Order(${out}, ${g.hierarchy}.CurrentMember.Caption, ${d})` : `Order(${out}, Rank(${g.hierarchy}.CurrentMember, ${sets.axis(g, false)}), BASC)`;
  }
  return out;
}

function currentTuple(groups: AxisHierarchy[]): string {
  const parts = groups.map((g) => `${g.hierarchy}.CurrentMember`);
  return parts.length === 1 ? parts[0] : `(${parts.join(', ')})`;
}

function formatString(m: MeasureField): string | null {
  const f = m.format;
  if (m.kind === 'pctOf' || m.kind === 'pctRunningSum' || (m.kind === 'trend' && m.trend?.type === 'pctChange')) {
    return `0.${'0'.repeat(f?.decimals ?? 2)}%`;
  }
  if (m.kind === 'rank') return '#,##0';
  if (!f || f.category === 'default') return null;
  const dec = f.decimals > 0 ? '.' + '0'.repeat(f.decimals) : '';
  if (f.category === 'percent') return `0${dec}%`;
  if (f.category === 'currency') return `${f.currencySymbol ?? '$'}#,##0${dec}`;
  return `#,##0${dec}`;
}

function derivedExpression(m: MeasureField, rowGroups: AxisHierarchy[]): string {
  const base = m.base ?? '[Measures].DefaultMember';
  const tuple = currentTuple(rowGroups);
  const hasRows = rowGroups.length > 0;
  switch (m.kind) {
    case 'calc':
      if (!m.expression?.trim()) throw new Error(tx('build.noFormula', { name: m.caption }));
      // what-if values not filled in by a dashboard take their fallback
      return withScenarioRefs(m.expression, (_, fallback) => mdxNumber(fallback));
    case 'pctOf':
      return hasRows ? `IIf(Sum([__rows], ${base}) = 0, NULL, ${base} / Sum([__rows], ${base}))` : `IIf(${base} = 0, NULL, 1)`;
    case 'rank':
      return hasRows ? `IIf(IsEmpty(${base}), NULL, Rank(${tuple}, [__ranked_${m.id}]))` : '1';
    case 'runningSum':
      return hasRows ? `Sum(Head([__rows], Rank(${tuple}, [__rows])), ${base})` : base;
    case 'pctRunningSum':
      return hasRows
        ? `IIf(Sum([__rows], ${base}) = 0, NULL, Sum(Head([__rows], Rank(${tuple}, [__rows])), ${base}) / Sum([__rows], ${base}))`
        : '1';
    case 'trend': {
      const t = m.trend;
      if (!t) throw new Error(tx('build.trendNotSet', { name: m.caption }));
      const H = t.hierarchy;
      const n = Math.max(1, Math.floor(t.periods || 1));
      const prev = `(${base}, ${H}.CurrentMember.Lag(${n}))`;
      switch (t.type) {
        case 'prev':
          return prev;
        case 'delta':
          return `IIf(IsEmpty(${prev}), NULL, ${base} - ${prev})`;
        case 'pctChange':
          return `IIf(IsEmpty(${prev}) OR ${prev} = 0, NULL, (${base} - ${prev}) / ${prev})`;
        case 'avg':
          return `Avg(LastPeriods(${n}, ${H}.CurrentMember.PrevMember), ${base})`;
        case 'sum':
          return `Sum(LastPeriods(${n}, ${H}.CurrentMember.PrevMember), ${base})`;
      }
      return base;
    }
    default:
      return base;
  }
}

/**
 * The WITH clauses of the report's own measures (% of, rank, running sum, trend, calculated) and the row set they
 * work over. The totals queries (totals.ts) define them the same way, so a total means what its column means.
 */
export function measureDefinitions(spec: AnalysisSpec, rowGroups: AxisHierarchy[], rowSet: string, ranked: (measure: string) => string = (m) => m): string[] {
  const withs: string[] = [];
  const needsRowsSet = spec.measures.some((m) => ['pctOf', 'rank', 'runningSum', 'pctRunningSum'].includes(m.kind));
  if (rowSet && needsRowsSet) {
    withs.push(`SET [__rows] AS ${spec.options.showEmpty ? rowSet : `NonEmpty(${rowSet}, {${spec.measures
      .filter((m) => m.kind === 'base')
      .map(measureName)
      .join(', ') || '[Measures].DefaultMember'}})`}`);
  }
  for (const m of spec.measures) {
    if (m.kind === 'base') continue;
    if (m.kind === 'rank' && rowSet) {
      withs.push(`SET [__ranked_${m.id}] AS Order([__rows], ${ranked(m.base ?? '[Measures].DefaultMember')}, BDESC)`);
    }
    const fmt = formatString(m);
    withs.push(
      `MEMBER ${measureName(m)} AS ${derivedExpression(m, rowGroups)}${fmt ? `, FORMAT_STRING = ${mdxString(fmt)}` : ''}`,
    );
  }
  return withs;
}

// ---------------- filters: one order, and rankings that see the other filters (CWBA-409) ----------------

/** When a filter applies: members, text and dates; then first / last N; then measure conditions; then top / bottom N. */
const FILTER_STAGE: Record<OlapFilter['kind'], number> = { members: 0, captions: 0, contains: 0, relativeDate: 0, lastN: 1, measure: 2, topN: 3 };
const stage = (f: OlapFilter) => FILTER_STAGE[f.kind];

/** Tells two rankings of the same stage and level apart, so that their order doesn't depend on which was added first. */
function rankKey(f: OlapFilter): string {
  if (f.kind === 'topN') return `${f.mode}|${f.measure}`;
  if (f.kind === 'lastN') return `${f.from}|${f.measure}`;
  return f.kind === 'measure' ? `${f.op}|${f.measure}|${f.values.map(num).join('|')}` : '';
}

function byStage(depthOf: (l: string) => number) {
  const count = (f: OlapFilter) => (f.kind === 'topN' || f.kind === 'lastN' ? Math.max(1, Math.floor(f.count)) : 0);
  return (a: OlapFilter, b: OlapFilter): number => {
    if (stage(a) !== stage(b)) return stage(a) - stage(b);
    if (stage(a) === 0) return 0; // these only narrow a set: any order gives the same one
    const d = depthOf(a.level) - depthOf(b.level) || count(b) - count(a);
    const [x, y] = [rankKey(a), rankKey(b)];
    return d || (x < y ? -1 : x > y ? 1 : 0);
  };
}

export interface FilterSets {
  /**
   * The axis set of one hierarchy's levels: its filters in order, then sorted by name or in the cube's order. With
   * `sorted` false, never sorted by name (see `axisSet`, which sorts the whole cross join instead).
   */
  axis: (g: AxisHierarchy, sorted?: boolean) => string;
  /** What the filters leave of one hierarchy, in any order, for a cross join that `axisSet` puts in order. */
  crossJoinArg: (g: AxisHierarchy) => string;
  /** "\nWHERE …" (or nothing) for the filtered hierarchies that aren't on an axis. */
  slicer: () => string;
  /** The cube has a hierarchy without an All member: a set that depends on a measure needs a name, see `share`. */
  someWithoutAll: boolean;
  /** A measure as the columns show it, for ranking rows: within the columns' filters. */
  acrossColumns: (measure: string) => string;
  /** The WITH sets and members the sets above use; complete once they have all been asked for. */
  definitions: string[];
}

/**
 * The sets a report's filters make. A ranking (first / last N, a measure condition, top / bottom N) compares what the
 * report shows, so it reads its measure beside the filters that apply before it, on whatever hierarchy they are:
 *  - of two shown hierarchies, each sees the other's earlier stages;
 *  - a hierarchy that isn't shown filters the whole report, so shown ones rank within all its filters, and its own
 *    rankings see only the members, text and dates chosen on shown ones.
 * On an axis the slicer does that for hierarchies that aren't shown. The rest goes into a calculated member that
 * aggregates the filtered members, on a hierarchy the report doesn't use: it would hide the current member of its own
 * from measures that compare periods.
 *
 * `totalsOf`: the rows of the report whose grand total this query asks for. They're filtered as if they were shown,
 * though the query has no rows.
 */
export function filterSets(spec: AnalysisSpec, depthOf: (level: string) => number, cube?: CubeMeta, totalsOf: LevelField[] = []): FilterSets {
  const rowGroups = groupByHierarchy(spec.rows, depthOf);
  const colGroups = groupByHierarchy(spec.columns, depthOf);
  const onAxis = [...rowGroups, ...colGroups];
  const shown = [...onAxis, ...groupByHierarchy(totalsOf, depthOf)];
  const hidden = groupByHierarchy(spec.filters.filter((f) => !shown.some((g) => g.hierarchy === f.hierarchy)), depthOf);
  const groups = [...shown, ...hidden];
  const isShown = (h: string) => shown.some((g) => g.hierarchy === h);
  const ordered = (h: string) => spec.filters.filter((f) => f.hierarchy === h).sort(byStage(depthOf));
  const window = spec.measures.find((m) => m.window)?.window;

  const all = (cube?.dimensions ?? []).flatMap((d) => d.hierarchies);
  const noAll = (h: string) => all.some((x) => x.uniqueName === h && x.hasAll === false);
  const compared = new Set(spec.measures.flatMap((m) => (m.trend ? [m.trend.hierarchy] : [])));
  const free = all.find((x) => x.hasAll && !groups.some((g) => g.hierarchy === x.uniqueName) && !compared.has(x.uniqueName))?.uniqueName;

  const definitions: string[] = [];
  const named = new Map<string, string>();
  const shared = new Map<string, string>();
  /**
   * A named set, for one that a query repeats or whose members depend on a measure. Mondrian works a named set out once:
   * on an axis within the slicer, in WHERE before there is one. So the two never share a name.
   *
   * Any other set it works out once for every top member of each hierarchy without an All member (unless its dimension
   * is marked as time), and puts the answers together: with years like that, a top 1 would be the top 1 of every year.
   */
  const share = (set: string, inWhere: boolean) => {
    const key = `${inWhere}|${set}`;
    let name = shared.get(key);
    if (!name) {
      name = `[__s${shared.size + 1}]`;
      shared.set(key, name);
      definitions.push(`SET ${name} AS ${set}`);
    }
    return name;
  };
  /** The calculated member that aggregates these sets, on `host`; the same sets share one. */
  const aggregate = (host: string, sets: string[]) => {
    const body = `Aggregate(${crossJoin(sets)})`;
    const key = `${host}|${body}`;
    let name = named.get(key);
    if (!name) {
      name = `${host}.[__f${named.size + 1}]`;
      named.set(key, name);
      definitions.push(`MEMBER ${name} AS ${body}, SOLVE_ORDER = -12`);
    }
    return name;
  };

  /** What narrows a value besides its own member: `others` by hierarchy, and `own`, its shown descendants. */
  const beside = (others: { g: AxisHierarchy; fs: OlapFilter[] }[], own: string | null, inWhere: boolean): string[] => {
    const direct: string[] = [];
    const sets: { hierarchy: string; set: string }[] = [];
    for (const { g, fs } of others) {
      const [f] = fs;
      if (window?.set && g.hierarchy === window.hierarchy && isShown(g.hierarchy) && fs.some((x) => x.id === window.filter)) sets.push({ hierarchy: g.hierarchy, set: window.set });
      // one member can be read as it is, unless it's the only place left to aggregate `own` on
      else if ((free || !own) && fs.length === 1 && f.kind === 'members' && f.mode === 'include' && !f.param && f.members.length === 1 && f.level === g.deepest.level) direct.push(f.members[0].u);
      else if (fs.length) {
        const set = apply(g.hierarchy, g.deepest.level, fs, inWhere);
        sets.push({ hierarchy: g.hierarchy, set: fs.some((x) => stage(x) > 0) ? share(set, inWhere) : set });
      }
      else if (noAll(g.hierarchy)) sets.push({ hierarchy: g.hierarchy, set: `${g.deepest.level}.Members` });
    }
    const host = free ?? sets[0]?.hierarchy;
    if (!host || (!sets.length && !own)) return direct;
    const parts = [...(own ? [own] : []), ...sets.map((x) => x.set), ...(free ? [`{Ancestor(${free}.DefaultMember, ${free}.Levels(0))}`] : [])];
    return [...direct, aggregate(host, parts)];
  };

  /** A measure that works out its own periods is read without that hierarchy's filter. */
  const ownPeriods = (measure: string) => {
    const m = spec.measures.find((x) => x.kind !== 'base' && measureName(x) === measure);
    return m?.window?.hierarchy ?? m?.trend?.hierarchy;
  };

  /** The other hierarchies a ranking at this stage on `h` sees, each with the filters that apply before it. */
  const before = (h: string, at: number, measure: string) =>
    groups
      .filter((g) => g.hierarchy !== h && g.hierarchy !== ownPeriods(measure) && (isShown(g.hierarchy) || !onAxis.some((x) => x.hierarchy === h)))
      .map((g) => {
        const fs = ordered(g.hierarchy);
        if (isShown(h) && !isShown(g.hierarchy)) return { g, fs };
        return { g, fs: fs.filter((f) => (isShown(g.hierarchy) && !isShown(h) ? stage(f) === 0 : stage(f) < at)) };
      });

  const rank = (set: string, f: OlapFilter, value: string): string => {
    switch (f.kind) {
      case 'topN':
        return `${f.mode === 'top' ? 'TopCount' : 'BottomCount'}(${set}, ${Math.max(1, Math.floor(f.count))}, ${value})`;
      case 'lastN':
        return lastNSet(set, { ...f, measure: value });
      case 'measure':
        return `Filter(${set}, ${measureCondition(value, f.op, f.values)})`;
      default:
        return set;
    }
  };

  /**
   * The first filter on a hierarchy that keeps some members, written as a set Mondrian can still use in a NON EMPTY cross
   * join worked out in SQL: the members themselves when they are of the shown level, one member's descendants at it when
   * that member is above it. Null for any other filter: an Intersect would make Mondrian build every combination of the
   * cross join first (CWBA-1226). The members themselves come in the order they were picked, which `axisSet` puts right,
   * but a ranking filter after them would break ties by: with one, null too. As MdxBuilder.plainMembers.
   */
  function plainMembers(f: Extract<OlapFilter, { kind: 'members' }>, D: string, above: boolean, ranked: boolean): string | null {
    if (f.param || !f.members.length || new Set(f.members.map((m) => m.u)).size !== f.members.length) return null;
    if (!above) return ranked ? null : filterMemberSet(f);
    return f.members.length === 1 ? `Descendants(${f.members[0]!.u}, ${D})` : null;
  }

  /** Members of level `D` that pass these filters on `h`, in this order. */
  function apply(h: string, D: string, fs: OlapFilter[], inWhere: boolean): string {
    const cur = `${h}.CurrentMember`;
    let set = `${D}.Members`;
    fs.forEach((f, i) => {
      const anc = f.level === D ? cur : `Ancestor(${cur}, ${f.level})`;
      const below = depthOf(f.level) > depthOf(D);
      const above = depthOf(f.level) < depthOf(D);
      if (stage(f) === 0) {
        // Filter on a level below what is shown: keep members that have a matching descendant.
        if (below) set = `Filter(${set}, Count(Intersect(Descendants(${cur}, ${f.level}), ${filteredLevelSet(f)})) > 0)`;
        else if (f.kind === 'members') set = (f.mode === 'include' && set === `${D}.Members` && plainMembers(f, D, above, fs.some((x) => stage(x) > 0))) || `${f.mode === 'include' ? 'Intersect' : 'Except'}(${set}, Descendants(${filterMemberSet(f)}, ${D}))`;
        else if (f.kind === 'captions') {
          const cond = f.captions.map((c) => `${anc}.Caption = ${mdxString(c)}`).join(' OR ') || 'false';
          set = f.mode === 'include' ? `Filter(${set}, ${cond})` : `Filter(${set}, NOT (${cond}))`;
        } else if (f.kind === 'contains') set = `Filter(${set}, InStr(${anc}.Caption, ${mdxString(f.text)}) ${f.negate ? '=' : '>'} 0)`;
        else if (f.kind === 'relativeDate') set = `Intersect(${set}, Descendants(${relativeDateSet(f)}, ${D}))`;
        return;
      }
      const ranked = f as Extract<OlapFilter, { measure: string }>;
      const earlier = fs.slice(0, i);
      // a parent counts for what the earlier filters leave of it
      const partly = above && earlier.some((e) => depthOf(e.level) > depthOf(f.level));
      if (partly) set = share(set, inWhere);
      const context = beside(before(h, stage(f), ranked.measure), partly ? `Intersect(Descendants(${cur}, ${D}), ${set})` : null, inWhere);
      const value = (...also: string[]) => (context.length + also.length ? `(${[...context, ...also, ranked.measure].join(', ')})` : ranked.measure);
      if (!below && !above) set = rank(set, f, value());
      else if (below) set = `Filter(${set}, Count(Intersect(Descendants(${cur}, ${f.level}), ${rank(apply(h, f.level, earlier, inWhere), f, value())})) > 0)`;
      else if (f.kind === 'measure' && !partly) set = rank(set, f, value(anc));
      else set = `Intersect(${set}, Descendants(${rank(earlier.length ? `Generate(${set}, {${anc}})` : `${f.level}.Members`, f, value())}, ${D}))`;
    });
    return set;
  }

  /** The members of `g` that its filters leave, worked out once when that takes a measure. */
  const filtered = (g: AxisHierarchy, inWhere: boolean) => {
    const fs = ordered(g.hierarchy);
    const set = apply(g.hierarchy, g.deepest.level, fs, inWhere);
    return fs.some((f) => stage(f) > 0) ? share(set, inWhere) : set;
  };

  return {
    definitions,
    someWithoutAll: all.some((x) => x.hasAll === false && x.uniqueName !== '[Measures]'),
    axis: (g, sorted = true) => {
      const set = filtered(g, false);
      const sortField = g.levels.find((l) => l.sort);
      if (sorted && sortField?.sort) return `Order(${set}, ${g.hierarchy}.CurrentMember.Caption, ${sortField.sort})`;
      // A level's members already come in hierarchy order. Hierarchize around them would keep Mondrian from working out a
      // NON EMPTY cross join in SQL: it would build every combination first and hit its result limit (CWBA-1226).
      return set === `${g.deepest.level}.Members` ? set : `Hierarchize(${set})`;
    },
    crossJoinArg: (g) => filtered(g, false),
    acrossColumns: (measure) => {
      const context = beside(colGroups.filter((g) => g.hierarchy !== ownPeriods(measure)).map((g) => ({ g, fs: ordered(g.hierarchy) })), null, false);
      return context.length ? `(${[...context, measure].join(', ')})` : measure;
    },
    slicer: () => {
      const off = [...new Set(spec.filters.map((f) => f.hierarchy))].filter((h) => !onAxis.some((g) => g.hierarchy === h)).map((h) => groups.find((g) => g.hierarchy === h)!);
      const sets = off.map((g) => {
        const fs = ordered(g.hierarchy);
        // members, text and dates of one level need no more than their own sets
        if (fs.every((f) => stage(f) === 0 && f.level === g.deepest.level)) return fs.map(filteredLevelSet).reduce((acc, s) => (acc ? `Intersect(${acc}, ${s})` : s), '');
        return filtered(g, true);
      });
      // a total over rows with no All member covers every one of them, not the first
      const rest = shown.filter((g) => !onAxis.includes(g) && !off.includes(g) && noAll(g.hierarchy)).map((g) => `${g.deepest.level}.Members`);
      const where = [...sets, ...rest];
      if (!where.length) return '';
      return `\nWHERE ${where.length === 1 ? `{${where[0]}}` : crossJoin(where.map((x) => `{${x}}`))}`;
    },
  };
}

export interface MdxBuild {
  mdx: string;
  rowGroups: AxisHierarchy[];
  colGroups: AxisHierarchy[];
}

/**
 * depthOf: level unique name -> depth (from cube metadata). `cube`: its description, which rankings need to find a
 * hierarchy the report doesn't use (see filterSets). `totalsOf`: the rows this query totals.
 */
export function buildMdx(spec: AnalysisSpec, cubeName: string, depthOf: (level: string) => number, cube?: CubeMeta, totalsOf?: LevelField[]): MdxBuild {
  if (spec.measures.length === 0) throw new Error(tx('build.noMeasure'));
  const rowGroups = groupByHierarchy(spec.rows, depthOf);
  const colGroups = groupByHierarchy(spec.columns, depthOf);
  const sets = filterSets(spec, depthOf, cube, totalsOf);
  const rowSet = axisSet(rowGroups, sets);
  const colSet = axisSet(colGroups, sets);

  const definitions = measureDefinitions(spec, rowGroups, rowSet, sets.acrossColumns);

  const measureSet = '{' + spec.measures.map(measureName).join(', ') + '}';
  const columns = colSet ? `CrossJoin(${colSet}, ${measureSet})` : measureSet;
  let rows = rowSet;

  // measure sort: orders the row axis (hierarchical unless a single flat hierarchy)
  const sortMeasure = spec.measures.find((m) => m.sort);
  if (sortMeasure && rows) {
    const flat = rowGroups.length === 1 && rowGroups[0].levels.length === 1;
    const dir = sortMeasure.sort === 'DESC' ? (flat ? 'BDESC' : 'DESC') : flat ? 'BASC' : 'ASC';
    const by = `${sets.acrossColumns(measureName(sortMeasure))}, ${dir}`;
    if (sets.someWithoutAll) {
      // worked out once, see `share`; without its empty rows, or a large cross join never ends
      definitions.push(`SET [__sorted] AS Order(${spec.options.showEmpty ? rows : `NonEmpty(${rows}, ${columns})`}, ${by})`);
      rows = '[__sorted]';
    } else rows = `Order(${rows}, ${by})`;
  }

  const where = sets.slicer();
  const withs = [...sets.definitions, ...definitions];
  const ne = spec.options.showEmpty ? '' : 'NON EMPTY ';
  let mdx = withs.length ? `WITH\n  ${withs.join('\n  ')}\n` : '';
  mdx += `SELECT\n  ${ne}${columns} ON COLUMNS`;
  if (rows) mdx += `,\n  ${ne}${rows} ON ROWS`;
  mdx += `\nFROM ${bracket(cubeName)}`;

  mdx += where;
  return { mdx, rowGroups, colGroups };
}

/** Single-cell query for drill-through: the clicked tuple (+ single-member filters) in the slicer. */
export function drillThroughMdx(cube: string, measure: string, members: string[], extraSlicer: string[] = []): string {
  const tuple = [...members, ...extraSlicer];
  return `SELECT {${measure}} ON COLUMNS FROM ${bracket(cube)}${tuple.length ? ` WHERE (${tuple.join(', ')})` : ''}`;
}
