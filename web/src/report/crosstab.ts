/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { MetaQueryResult, ReportSpec } from '../lib/types';

/** A crosstab from query rows (CWBA-100), with the engine's rules: cells summed, a total column per measure. */
export interface Pivot {
  rowKeys: (string | number | null)[][];
  colKeys: (string | number | null)[][];
  cell: (r: number, c: number, m: number) => number | null;
  total: (r: number, m: number) => number;
}

const cmp = (a: unknown, b: unknown) => (a === b ? 0 : a === null ? -1 : b === null ? 1 : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b)));
const cmpKey = (a: unknown[], b: unknown[]) => a.reduce<number>((acc, v, i) => acc || cmp(v, b[i]), 0);

export function pivot(spec: ReportSpec, res: MetaQueryResult): Pivot {
  const x = spec.crosstab!;
  const nr = x.rows.length;
  const nc = x.columns.length;
  const rowKeys: (string | number | null)[][] = [];
  const colMap = new Map<string, (string | number | null)[]>();
  const cells = new Map<string, number[]>();
  const rowSeen = new Set<string>();
  for (const r of res.rows) {
    const rk = r.slice(0, nr) as (string | number | null)[];
    const ck = r.slice(nr, nr + nc) as (string | number | null)[];
    const rks = JSON.stringify(rk);
    if (!rowSeen.has(rks)) { rowSeen.add(rks); rowKeys.push(rk); }
    colMap.set(JSON.stringify(ck), ck);
    const k = `${rks}|${JSON.stringify(ck)}`;
    const v = cells.get(k) ?? x.measures.map(() => 0);
    x.measures.forEach((_, m) => { const n = r[nr + nc + m]; if (typeof n === 'number') v[m] += n; });
    cells.set(k, v);
  }
  const colKeys = [...colMap.values()].sort(cmpKey);
  const at = (ri: number, ci: number) => cells.get(`${JSON.stringify(rowKeys[ri])}|${JSON.stringify(colKeys[ci])}`);
  return {
    rowKeys,
    colKeys,
    cell: (ri, ci, m) => at(ri, ci)?.[m] ?? null,
    total: (ri, m) => colKeys.reduce((acc, _, ci) => acc + (at(ri, ci)?.[m] ?? 0), 0),
  };
}
