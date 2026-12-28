/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { expect, it } from 'vitest';
import { depthLookup } from '../analyzer/useAnalysis';
import { pivotToCsv, pivotToPlainCsv } from './export';
import { buildPivot } from './pivot';
import { pivotLayout } from './pivotLayout';
import { totalsQueries } from './totals';
import type { AnalysisSpec, CellSetJson, CubeMeta } from './types';

/* CWBA-449: the server's PDF and CSV show the table on screen. PivotGoldenTest.java lays the same cases out in Java. */
const node = (globalThis as unknown as { process: { env: Record<string, string | undefined>; cwd(): string } }).process;
const GOLDEN = `${node.cwd()}/../java/src/test/resources/pivot-golden.json`;
type Fs = { readFileSync(path: string, encoding: string): string; writeFileSync(path: string, text: string): void };
interface Case {
  name: string;
  spec: AnalysisSpec;
  results: CellSetJson[];
  /** Which rows each of the other results totals. */
  totals?: { rows: string | number }[];
  layout?: unknown;
  csv?: string;
  /** CWBA-500: the same table's data rows only. */
  plainCsv?: string;
}

const { readFileSync, writeFileSync } = (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs;
const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { about: string; metas: Record<string, CubeMeta>; cases: Case[] };

const browser = (c: Case) => {
  const meta = golden.metas[c.spec.cube];
  const depthOf = depthLookup(meta);
  const queries = totalsQueries(c.spec, meta, depthOf);
  const model = buildPivot(c.spec, c.results[0], depthOf, { meta, queries, results: c.results.slice(1) });
  return { totals: queries.map(({ rows }) => ({ rows })), layout: JSON.parse(JSON.stringify(pivotLayout(model, c.spec.options.emptyCellText))) as unknown, csv: pivotToCsv(model), plainCsv: pivotToPlainCsv(model) };
};

if (node.env.UPDATE_GOLDEN) {
  for (const c of golden.cases) Object.assign(c, browser(c));
  writeFileSync(GOLDEN, '{"about":' + JSON.stringify(golden.about) + ',\n"metas":' + JSON.stringify(golden.metas) + ',\n"cases":[\n' + golden.cases.map((c) => JSON.stringify(c)).join(',\n') + ']}' + '\n');
}

for (const c of golden.cases) {
  it(c.name, () => {
    expect(browser(c)).toEqual({ totals: c.totals, layout: c.layout, csv: c.csv, plainCsv: c.plainCsv });
    if (c.totals!.length) expect(c.results).toHaveLength(c.totals!.length + 1);
  });
}

it('CWBA-500: plain rows leave out what the table adds up', () => {
  const differs = golden.cases.filter((c) => c.plainCsv !== c.csv);
  expect(differs.length).toBeGreaterThan(0);
  for (const c of golden.cases) {
    const lines = c.plainCsv!.split('\r\n');
    expect(lines.length).toBeLessThanOrEqual(c.csv!.split('\r\n').length);
    expect(lines.slice(1).some((l) => /^"?Grand /.test(l))).toBe(false);
  }
});
