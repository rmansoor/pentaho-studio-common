/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { CONTEXT, getJson, postJson } from './api';
import type { CubeRef, ModelRef } from './types';

/**
 * The data picker every Studio tool shares (CWBA-830, from Studio Dashboards' CWBA-299): datasets, reporting models
 * and cubes, as lists the signed-in user can read. Nothing here is new on the server: the lists come from the same
 * per-user endpoints as before.
 */

/** A data-access dataset as its list returns it (data-access CWBA-71): certified first, then by name. */
export interface DatasetItem {
  id: string;
  name: string;
  description?: string;
  owner?: string;
  sourceType?: string;
  /**
   * Once published: its metadata domain and Mondrian catalog, and (data-access CWBA-1271) whether it is offered for
   * analysis, with the kind of reason when it isn't. Older data-access leaves `analysis` out.
   */
  published?: { domainId: string; catalogName: string; analysis?: { available: boolean; reason?: string } } | null;
  certification?: { by: string; at: string; note?: string } | null;
  warning?: { kind: 'REFRESH_FAILED'; at?: string; message?: string } | null;
}

/**
 * A published dataset this tool can't use (CWBA-1039). When the tool reads only cubes and the dataset has none, the
 * server says why (CWBA-1271): `rowSecurity` (its row rules apply to reports; a cube would show every row) or
 * `noMeasures`; `noCube` when it doesn't say (older data-access). `notAvailable` otherwise.
 */
export interface UnusableDataset {
  dataset: DatasetItem;
  reason: 'rowSecurity' | 'noMeasures' | 'noCube' | 'notAvailable';
}

/** Why a dataset has no cube, as the server says (CWBA-1271). */
export const noCubeReason = (d: DatasetItem): UnusableDataset['reason'] => {
  const why = d.published?.analysis?.available === false ? d.published.analysis.reason : undefined;
  return why === 'ROW_SECURITY' ? 'rowSecurity' : why === 'NO_MEASURES' ? 'noMeasures' : 'noCube';
};

/** What the user picked. A dataset resolves to its model (a table), or its cube when it has no model. */
export type DataChoice =
  | { kind: 'dataset'; dataset: DatasetItem; model?: ModelRef; cube?: CubeRef }
  | { kind: 'model'; model: ModelRef }
  | { kind: 'cube'; cube: CubeRef };

/** Which data a tool can use: tables (reporting models), cubes, or datasets that publish one of those. */
export type DataKind = 'dataset' | 'model' | 'cube';

/** Data a file already uses, shown first. */
export type DataRef = { kind: 'olap'; catalog: string; cube: string } | { kind: 'meta'; domain: string; model: string };

/** A dataset column's profile (data-access CWBA-70), as much of it as the preview shows. */
export interface ColumnProfile {
  name: string;
  type: string;
  empty?: number;
  distinct?: number;
  min?: string | number | null;
  max?: string | number | null;
}

const DATASETS = `${CONTEXT}/plugin/data-access/api/v2/datasets`;

export const datasetsApi = {
  /** The datasets this user can read; an empty list when the data-access plugin isn't there or won't answer. */
  list: async (): Promise<DatasetItem[]> => {
    try {
      return (await getJson<{ datasets: DatasetItem[] }>(DATASETS)).datasets ?? [];
    } catch {
      return [];
    }
  },
  /**
   * Whether the user may change the dataset (data-access CWBA-1039: the same checks as saving it). False when the
   * server can't say (older data-access, or an error), so the caller shows no link it can't keep.
   */
  canEdit: async (id: string): Promise<boolean> => {
    try {
      return (await getJson<{ canEdit?: boolean }>(`${DATASETS}/${encodeURIComponent(id)}/access`)).canEdit === true;
    } catch {
      return false;
    }
  },
  /** A sample of the dataset's columns (the first 1,000 rows), for the preview. */
  profile: (id: string) =>
    postJson<{ rows: number; truncated: boolean; columns: ColumnProfile[] }>(`${DATASETS}/${encodeURIComponent(id)}/profile?limit=1000`, {}),
};

/** A group of "All data": one model (its domain) or one cube catalog. */
export interface DataGroup {
  key: string;
  label: string;
  items: DataChoice[];
}

export interface PickerSections {
  certified: DataChoice[];
  others: DataChoice[];
  used: DataChoice[];
  models: DataChoice[];
  cubes: DataChoice[];
  /** Models and cubes grouped by the model or catalog they belong to (CWBA-830). */
  groups: DataGroup[];
  /** Datasets that aren't published yet: shown, but can't be picked. */
  unpublished: DatasetItem[];
  /** Published datasets that publish nothing this tool can use: shown with why, but can't be picked (CWBA-1039). */
  unusable: UnusableDataset[];
}

/** Case and accents don't matter when searching. */
export const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export const choiceKey = (c: DataChoice) =>
  c.kind === 'dataset' ? `d:${c.dataset.id}` : c.kind === 'model' ? `m:${c.model.domain}|${c.model.model}` : `c:${c.cube.catalog}|${c.cube.cube}`;
export const choiceName = (c: DataChoice) => (c.kind === 'dataset' ? c.dataset.name : c.kind === 'model' ? c.model.name : c.cube.cube);

/** A domain or catalog id as people read it: without the .xmi ending. */
export const groupName = (id: string) => id.replace(/\.xmi$/i, '');

/** The model or catalog a choice belongs to, by name. */
export const choiceGroup = (c: DataChoice) =>
  c.kind === 'model' ? groupName(c.model.domain) : c.kind === 'cube' ? groupName(c.cube.catalog) : c.model ? groupName(c.model.domain) : c.cube ? groupName(c.cube.catalog) : '';

/**
 * A description worth showing: not empty, not the item's own name or id again, and not a generated name such as
 * "BM_MODEL" or "MODEL_1" (R4).
 */
export function usefulDescription(text: string | undefined | null, ...same: (string | undefined)[]): string | null {
  const d = text?.trim();
  if (!d) return null;
  if (same.some((s) => s && fold(s) === fold(d))) return null;
  if (/^[A-Z0-9_]+$/.test(d)) return null;
  return d;
}

/**
 * The names to show: a name that appears more than once among `all` gets its model or catalog after it, so
 * "Orders" and "Orders" become "Orders · Steel Wheels" and "Orders · SampleData" (AN1, R4).
 */
export function displayNames(all: DataChoice[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const c of all) count.set(fold(choiceName(c)), (count.get(fold(choiceName(c))) ?? 0) + 1);
  const out = new Map<string, string>();
  for (const c of all) {
    const name = choiceName(c);
    const group = choiceGroup(c);
    out.set(choiceKey(c), (count.get(fold(name)) ?? 0) > 1 && group ? `${name} · ${group}` : name);
  }
  return out;
}

/**
 * The picker's lists. A published dataset takes its model (or cube) out of "All data", so the same data isn't offered
 * twice, and stays out when the administrator shows only certified datasets. `used` are the file's own sources. `kinds`
 * says what the tool can use: a dataset is offered when it publishes a kind the tool can use.
 */
export function pickerSections(input: {
  datasets: DatasetItem[];
  models: ModelRef[];
  cubes: CubeRef[];
  used: DataRef[];
  onlyCertified: boolean;
  search: string;
  kinds?: DataKind[];
}): PickerSections {
  const kinds = input.kinds ?? ['dataset', 'model', 'cube'];
  const tables = kinds.includes('model');
  const cubesToo = kinds.includes('cube');
  const q = fold(input.search.trim());
  const hit = (...s: (string | undefined)[]) => !q || s.some((x) => x && fold(x).includes(q));
  const datasets = kinds.includes('dataset') ? input.datasets : [];
  const models = tables ? input.models : [];
  const cubes = cubesToo ? input.cubes : [];
  const datasetDomains = new Set(datasets.flatMap((d) => (d.published ? [d.published.domainId] : [])));
  const datasetCatalogs = new Set(datasets.flatMap((d) => (d.published ? [d.published.catalogName] : [])));
  const resolve = (d: DatasetItem): DataChoice => ({
    kind: 'dataset',
    dataset: d,
    model: d.published ? models.find((m) => m.domain === d.published!.domainId) : undefined,
    cube: d.published ? cubes.find((c) => c.catalog === d.published!.catalogName) : undefined,
  });
  const listed = datasets.filter((d) => d.published && (!input.onlyCertified || d.certification) && hit(d.name, d.description, d.owner)).map(resolve);
  const usable = listed.filter((c) => c.kind === 'dataset' && (c.model || c.cube));
  const unusable = listed.flatMap((c): UnusableDataset[] =>
    c.kind === 'dataset' && !c.model && !c.cube ? [{ dataset: c.dataset, reason: cubesToo && !tables ? noCubeReason(c.dataset) : 'notAvailable' }] : [],
  );
  const modelChoices = models
    .filter((m) => !datasetDomains.has(m.domain) && hit(m.name, m.description, m.model, groupName(m.domain)))
    .map((model): DataChoice => ({ kind: 'model', model }));
  const cubeChoices = cubes
    .filter((c) => !datasetCatalogs.has(c.catalog) && hit(c.cube, groupName(c.catalog)))
    .map((cube): DataChoice => ({ kind: 'cube', cube }));
  const all = [...usable, ...modelChoices, ...cubeChoices];
  const used = input.used.flatMap((u) => {
    const c = all.find((x) =>
      u.kind === 'olap'
        ? (x.kind === 'cube' && x.cube.catalog === u.catalog && x.cube.cube === u.cube) ||
          (x.kind === 'dataset' && !x.model && x.cube?.catalog === u.catalog && x.cube?.cube === u.cube)
        : (x.kind === 'model' && x.model.domain === u.domain && x.model.model === u.model) ||
          (x.kind === 'dataset' && x.model?.domain === u.domain && x.model?.model === u.model),
    );
    return c ? [c] : [];
  });
  const uniq = (cs: DataChoice[]) => cs.filter((c, i) => cs.findIndex((x) => choiceKey(x) === choiceKey(c)) === i);
  const byGroup = new Map<string, DataGroup>();
  for (const c of [...modelChoices, ...cubeChoices]) {
    const id = c.kind === 'model' ? c.model.domain : c.kind === 'cube' ? c.cube.catalog : '';
    const key = `${c.kind === 'model' ? 'm' : 'c'}:${id}`;
    const g = byGroup.get(key) ?? { key, label: groupName(id), items: [] };
    g.items.push(c);
    byGroup.set(key, g);
  }
  const groups = [...byGroup.values()].sort((a, b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key));
  return {
    certified: usable.filter((c) => c.kind === 'dataset' && c.dataset.certification),
    others: usable.filter((c) => c.kind === 'dataset' && !c.dataset.certification),
    used: uniq(used),
    models: modelChoices,
    cubes: cubeChoices,
    groups,
    unpublished: datasets.filter((d) => !d.published && (!input.onlyCertified || d.certification) && hit(d.name, d.description)),
    unusable,
  };
}
