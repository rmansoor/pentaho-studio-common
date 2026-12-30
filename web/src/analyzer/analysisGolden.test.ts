/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { analysisExec } from './exec';
import type { AnalysisSpec, CubeMeta } from '../lib/types';

/*
 * CWBA-427: a schedule builds a saved analysis's query on the server (SavedAnalysis.java, MdxBuilder.java). Both sides
 * check one golden file: here, what the browser saves must be each case's `expected` (null where it can't build one);
 * AnalysisGoldenTest checks that the server makes the same. UPDATE_GOLDEN=1 writes `expected` from the browser's code.
 */
const node = (globalThis as unknown as { process: { env: Record<string, string | undefined>; cwd(): string } }).process;
const GOLDEN = `${node.cwd()}/../java/src/test/resources/analysis-golden.json`;
type Fs = { readFileSync(path: string, encoding: string): string; writeFileSync(path: string, text: string): void };
interface Case {
  name: string;
  meta: string;
  spec: AnalysisSpec;
  expected?: unknown;
}

const { readFileSync, writeFileSync } = (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs;
const golden = JSON.parse(readFileSync(GOLDEN, 'utf8')) as { about: string; metas: Record<string, CubeMeta>; cases: Case[] };

const browser = (c: Case): unknown => {
  // only a dashboard's period sets `window`, and it holds MDX: the server never reads a saved one
  const spec = { ...c.spec, measures: c.spec.measures.map(({ window: _, ...m }) => m) };
  try {
    return JSON.parse(JSON.stringify(analysisExec(spec, golden.metas[c.meta])));
  } catch {
    return null;
  }
};

beforeAll(() => void vi.useFakeTimers({ now: new Date(2005, 4, 17, 12) }));
afterAll(() => void vi.useRealTimers());

it('writes the golden file when asked to', () => {
  if (!node.env.UPDATE_GOLDEN) return;
  for (const c of golden.cases) c.expected = browser(c);
  writeFileSync(GOLDEN, JSON.stringify(golden, null, 2) + '\n');
});

for (const c of golden.cases) {
  it(c.name, () => {
    expect(c.expected, 'run with UPDATE_GOLDEN=1 to fill in expected').toBeDefined();
    expect(browser(c)).toEqual(c.expected);
  });
}
// semver-probe
