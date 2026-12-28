/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { uid } from '../lib/history';
import type { AnalysisSpec, CubeMeta, LevelField, LevelMeta, MeasureField, MeasureMeta } from '../lib/types';

export type Zone = 'rows' | 'columns' | 'measures' | 'filters';

/** What is being dragged: a field from the list, or a chip already on the layout. */
export type DragItem =
  | { from: 'list'; kind: 'level'; level: LevelMeta; hierarchy: string }
  | { from: 'list'; kind: 'measure'; measure: MeasureMeta }
  | { from: Zone; kind: 'level'; index: number }
  | { from: 'measures'; kind: 'measure'; index: number };

export function levelIndex(meta: CubeMeta) {
  const byLevel = new Map<string, { level: LevelMeta; hierarchy: string; hierarchyCaption: string; dimType: string }>();
  for (const d of meta.dimensions)
    for (const h of d.hierarchies)
      for (const l of h.levels) byLevel.set(l.uniqueName, { level: l, hierarchy: h.uniqueName, hierarchyCaption: h.caption, dimType: d.type });
  return byLevel;
}

export function newSpec(catalog: string, cube: string, caption?: string): AnalysisSpec {
  return {
    version: 1,
    kind: 'analysis',
    title: caption ? `${caption} analysis` : 'Untitled analysis',
    catalog,
    cube,
    rows: [],
    columns: [],
    measures: [],
    filters: [],
    view: 'table',
    options: {
      showEmpty: false,
      grandTotalRows: true,
      grandTotalCols: false,
      legend: 'top',
      dataLabels: false,
      palette: 'studio',
      emptyCellText: '-',
      autoRefresh: true,
    },
  };
}

export const toLevelField = (l: LevelMeta, hierarchy: string): LevelField => ({ level: l.uniqueName, hierarchy, caption: l.caption });
export const toMeasureField = (m: MeasureMeta): MeasureField => ({ id: uid('m'), kind: 'base', base: m.uniqueName, caption: m.caption });

/** Removes a level from wherever it is; returns spec without it. */
function withoutLevel(spec: AnalysisSpec, level: string): AnalysisSpec {
  return { ...spec, rows: spec.rows.filter((r) => r.level !== level), columns: spec.columns.filter((c) => c.level !== level) };
}

/**
 * Places a level on rows/columns at `index`. A hierarchy may only live on one axis (MDX rule),
 * so other levels of the same hierarchy move along with it.
 */
export function placeLevel(spec: AnalysisSpec, field: LevelField, zone: 'rows' | 'columns', index?: number): AnalysisSpec {
  let s = withoutLevel(spec, field.level);
  const other = zone === 'rows' ? 'columns' : 'rows';
  const moving = s[other].filter((f) => f.hierarchy === field.hierarchy);
  s = { ...s, [other]: s[other].filter((f) => f.hierarchy !== field.hierarchy) };
  const list = [...s[zone]];
  const at = index === undefined ? list.length : Math.min(index, list.length);
  list.splice(at, 0, field, ...moving);
  return { ...s, [zone]: list };
}

export function addMeasure(spec: AnalysisSpec, m: MeasureField, index?: number): AnalysisSpec {
  const list = [...spec.measures];
  list.splice(index === undefined ? list.length : index, 0, m);
  return { ...spec, measures: list };
}

export function removeLevel(spec: AnalysisSpec, level: string): AnalysisSpec {
  return withoutLevel(spec, level);
}

export function removeMeasure(spec: AnalysisSpec, id: string): AnalysisSpec {
  // derived measures that depend on this base measure go too
  const m = spec.measures.find((x) => x.id === id);
  return {
    ...spec,
    measures: spec.measures.filter((x) => x.id !== id && !(m?.kind === 'base' && x.kind !== 'base' && x.kind !== 'calc' && x.base === m.base && spec.measures.filter((y) => y.kind === 'base' && y.base === m.base).length === 1)),
  };
}

export function updateLevel(spec: AnalysisSpec, level: string, patch: Partial<LevelField>): AnalysisSpec {
  const f = (l: LevelField) => (l.level === level ? { ...l, ...patch } : l);
  return { ...spec, rows: spec.rows.map(f), columns: spec.columns.map(f) };
}

export function updateMeasure(spec: AnalysisSpec, id: string, patch: Partial<MeasureField>): AnalysisSpec {
  return { ...spec, measures: spec.measures.map((m) => (m.id === id ? { ...m, ...patch } : m)) };
}

/** Only one sort drives the axis at a time (like Analyzer): setting one clears the others. */
export function setMeasureSort(spec: AnalysisSpec, id: string, sort: 'ASC' | 'DESC' | null): AnalysisSpec {
  return {
    ...spec,
    measures: spec.measures.map((m) => ({ ...m, sort: m.id === id ? sort : null })),
    rows: spec.rows.map((r) => ({ ...r, sort: null })),
  };
}
export function setLevelSort(spec: AnalysisSpec, level: string, sort: 'ASC' | 'DESC' | null): AnalysisSpec {
  const f = (l: LevelField) => ({ ...l, sort: l.level === level ? sort : l.hierarchy === spec.rows.concat(spec.columns).find((x) => x.level === level)?.hierarchy ? null : l.sort });
  return { ...spec, rows: spec.rows.map(f), columns: spec.columns.map(f), measures: spec.measures.map((m) => ({ ...m, sort: null })) };
}
