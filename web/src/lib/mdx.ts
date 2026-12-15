import type { AnalysisSpec, LevelField, MeasureField, OlapFilter, ParamValue } from './types';

/**
 * Turns an AnalysisSpec into one MDX statement.
 *
 * Model (mirrors Pentaho Analyzer semantics):
 *  - rows / columns hold levels; several levels of the SAME hierarchy collapse to the deepest
 *    one (ancestors are rendered from the member path), different hierarchies are cross-joined.
 *  - measures are innermost on the column axis.
 *  - filters on a hierarchy that is on an axis restrict that axis set; others go to a
 *    compound slicer (WHERE CrossJoin(...)).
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
  if (!/^[\w-]+$/.test(f.param)) throw new Error(`Invalid parameter name ${f.param}`);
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
  if (!Number.isFinite(n)) throw new Error('Filter value must be a number');
  return String(n);
}

/** Axis set for one hierarchy, restricted by every filter on that hierarchy. */
export function hierarchySet(g: AxisHierarchy, filters: OlapFilter[], depthOf: (l: string) => number): string {
  const D = g.deepest.level;
  let set = `${D}.Members`;
  for (const f of filters.filter((x) => x.hierarchy === g.hierarchy)) {
    const sameLevel = f.level === D;
    const anc = sameLevel ? `${g.hierarchy}.CurrentMember` : `Ancestor(${g.hierarchy}.CurrentMember, ${f.level})`;
    const deeperThanAxis = depthOf(f.level) > depthOf(D);
    if (deeperThanAxis) {
      // Filter on a level below what is shown: keep axis members that have a matching descendant.
      set = `Filter(${set}, Count(Intersect(Descendants(${g.hierarchy}.CurrentMember, ${f.level}), ${filteredLevelSet(
        f,
      )})) > 0)`;
      continue;
    }
    switch (f.kind) {
      case 'members':
        set =
          f.mode === 'include'
            ? `Intersect(${set}, Descendants(${filterMemberSet(f)}, ${D}))`
            : `Except(${set}, Descendants(${filterMemberSet(f)}, ${D}))`;
        break;
      case 'captions': {
        const cond = f.captions.map((c) => `${anc}.Caption = ${mdxString(c)}`).join(' OR ') || 'false';
        set = f.mode === 'include' ? `Filter(${set}, ${cond})` : `Filter(${set}, NOT (${cond}))`;
        break;
      }
      case 'contains':
        set = `Filter(${set}, InStr(${anc}.Caption, ${mdxString(f.text)}) ${f.negate ? '=' : '>'} 0)`;
        break;
      case 'measure':
        set = sameLevel
          ? `Filter(${set}, ${measureCondition(f.measure, f.op, f.values)})`
          : `Filter(${set}, ${measureCondition(`(${anc}, ${f.measure})`, f.op, f.values)})`;
        break;
      case 'relativeDate':
        set = `Intersect(${set}, Descendants(${relativeDateSet(f)}, ${D}))`;
        break;
      case 'lastN':
        set = sameLevel ? lastNSet(set, f) : `Intersect(${set}, Descendants(${filteredLevelSet(f)}, ${D}))`;
        break;
      case 'topN':
        set = sameLevel
          ? `${f.mode === 'top' ? 'TopCount' : 'BottomCount'}(${set}, ${Math.max(1, Math.floor(f.count))}, ${f.measure})`
          : `Intersect(${set}, Descendants(${filteredLevelSet(f)}, ${D}))`;
        break;
    }
  }
  const sortField = g.levels.find((l) => l.sort);
  if (sortField?.sort) {
    set = `Order(${set}, ${g.hierarchy}.CurrentMember.Caption, ${sortField.sort})`;
  } else {
    set = `Hierarchize(${set})`;
  }
  return set;
}

export function crossJoin(sets: string[]): string {
  if (sets.length === 0) return '';
  return sets.reduce((acc, s) => (acc ? `CrossJoin(${acc}, ${s})` : s), '');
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
      if (!m.expression?.trim()) throw new Error(`Calculated measure "${m.caption}" has no formula`);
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
      if (!t) throw new Error(`Trend measure "${m.caption}" is not configured`);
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
export function measureDefinitions(spec: AnalysisSpec, rowGroups: AxisHierarchy[], rowSet: string): string[] {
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
      withs.push(`SET [__ranked_${m.id}] AS Order([__rows], ${m.base ?? '[Measures].DefaultMember'}, BDESC)`);
    }
    const fmt = formatString(m);
    withs.push(
      `MEMBER ${measureName(m)} AS ${derivedExpression(m, rowGroups)}${fmt ? `, FORMAT_STRING = ${mdxString(fmt)}` : ''}`,
    );
  }
  return withs;
}

/** Compound slicer ("\nWHERE …", or nothing) for the filters on hierarchies that aren't on an axis. */
export function slicerClause(spec: AnalysisSpec, axisHier: Set<string>): string {
  const slicerHier = [...new Set(spec.filters.map((f) => f.hierarchy))].filter((h) => !axisHier.has(h));
  const slicerSets = slicerHier.map((h) => {
    const fs = spec.filters.filter((f) => f.hierarchy === h);
    return fs.map(filteredLevelSet).reduce((acc, s) => (acc ? `Intersect(${acc}, ${s})` : s), '');
  });
  if (!slicerSets.length) return '';
  return `\nWHERE ${slicerSets.length === 1 ? `{${slicerSets[0]}}` : crossJoin(slicerSets.map((s) => `{${s}}`))}`;
}

export interface MdxBuild {
  mdx: string;
  rowGroups: AxisHierarchy[];
  colGroups: AxisHierarchy[];
}

/** depthOf: level unique name -> depth (from cube metadata). */
export function buildMdx(spec: AnalysisSpec, cubeName: string, depthOf: (level: string) => number): MdxBuild {
  if (spec.measures.length === 0) throw new Error('Add at least one measure');
  const rowGroups = groupByHierarchy(spec.rows, depthOf);
  const colGroups = groupByHierarchy(spec.columns, depthOf);
  const axisHier = new Set([...rowGroups, ...colGroups].map((g) => g.hierarchy));
  const rowSet = crossJoin(rowGroups.map((g) => hierarchySet(g, spec.filters, depthOf)));
  const colSet = crossJoin(colGroups.map((g) => hierarchySet(g, spec.filters, depthOf)));

  const withs = measureDefinitions(spec, rowGroups, rowSet);

  const measureSet = '{' + spec.measures.map(measureName).join(', ') + '}';
  const columns = colSet ? `CrossJoin(${colSet}, ${measureSet})` : measureSet;
  let rows = rowSet;

  // measure sort: orders the row axis (hierarchical unless a single flat hierarchy)
  const sortMeasure = spec.measures.find((m) => m.sort);
  if (sortMeasure && rows) {
    const flat = rowGroups.length === 1 && rowGroups[0].levels.length === 1;
    const dir = sortMeasure.sort === 'DESC' ? (flat ? 'BDESC' : 'DESC') : flat ? 'BASC' : 'ASC';
    rows = `Order(${rows}, ${measureName(sortMeasure)}, ${dir})`;
  }

  const ne = spec.options.showEmpty ? '' : 'NON EMPTY ';
  let mdx = withs.length ? `WITH\n  ${withs.join('\n  ')}\n` : '';
  mdx += `SELECT\n  ${ne}${columns} ON COLUMNS`;
  if (rows) mdx += `,\n  ${ne}${rows} ON ROWS`;
  mdx += `\nFROM ${bracket(cubeName)}`;

  mdx += slicerClause(spec, axisHier);
  return { mdx, rowGroups, colGroups };
}

/** Single-cell query for drill-through: the clicked tuple (+ single-member filters) in the slicer. */
export function drillThroughMdx(cube: string, measure: string, members: string[], extraSlicer: string[] = []): string {
  const tuple = [...members, ...extraSlicer];
  return `SELECT {${measure}} ON COLUMNS FROM ${bracket(cube)}${tuple.length ? ` WHERE (${tuple.join(', ')})` : ''}`;
}
