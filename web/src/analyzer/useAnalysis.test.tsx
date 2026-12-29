/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { AnalysisSpec, CellSetJson, CubeMeta } from '../lib/types';
import { newSpec } from './fields';
import { useAnalysisResult, type MdxRunner } from './useAnalysis';

/* CWBA-406: the way dashboards get their pivots. The hook asks the cube for the totals itself; callers pass nothing. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const T = '[Markets].[Territory]';
const L = '[Product].[Line]';
const level = (uniqueName: string, name: string) => ({ uniqueName, name, caption: name, depth: 1, levelType: 'REGULAR', cardinality: 0 });
const dim = (u: string, l: ReturnType<typeof level>) => ({ uniqueName: u, name: u, caption: u, type: 'OTHER', hierarchies: [{ uniqueName: u, name: u, caption: u, hasAll: true, levels: [l] }] });
const META: CubeMeta = {
  catalog: 'c', cube: 'Sales', caption: 'Sales',
  measures: [{ uniqueName: '[Measures].[Margin]', name: 'Margin', caption: 'Margin', aggregator: 'UNKNOWN', calculated: true }],
  dimensions: [dim('[Markets]', level(T, 'Territory')), dim('[Product]', level(L, 'Line'))],
};
const margin = [{ u: '[Measures].[Margin]', c: 'Margin', l: '[Measures].[MeasuresLevel]', h: '[Measures]', d: 0 }];
const emea = { u: '[Markets].[EMEA]', c: 'EMEA', l: T, h: '[Markets]', d: 1 };
const line = (c: string) => ({ u: `[Product].[${c}]`, c, l: L, h: '[Product]', d: 1 });
const spec: AnalysisSpec = {
  ...newSpec('c', 'Sales'),
  rows: [{ level: T, hierarchy: '[Markets]', caption: 'Territory', showSubtotals: true }, { level: L, hierarchy: '[Product]', caption: 'Line' }],
  measures: [{ id: 'm', kind: 'base', base: '[Measures].[Margin]', caption: 'Margin' }],
};
const isSubtotal = (mdx: string) => mdx.includes('[Product].Levels(0)') && mdx.includes('[Markets].[Territory].Members');
const isMain = (mdx: string) => mdx.includes('[Product].[Line].Members');
const answer = (mdx: string): CellSetJson =>
  isMain(mdx)
    ? { columns: [margin], rows: [[emea, line('Cars')], [emea, line('Planes')]], cells: [[[0.4, '40%']], [[0.3, '30%']]] }
    : { columns: [margin], rows: [isSubtotal(mdx) ? [emea] : []], cells: [[[isSubtotal(mdx) ? 0.36 : 0.35, '']]] };

let unmount = () => {};
afterEach(() => act(() => unmount()));

async function run(runner: MdxRunner) {
  let res: ReturnType<typeof useAnalysisResult> | undefined;
  const Probe = () => {
    res = useAnalysisResult(spec, META, undefined, true, runner, 'test');
    return null;
  };
  const root = createRoot(document.createElement('div'));
  unmount = () => root.unmount();
  const client = new QueryClient();
  await act(async () => root.render(<QueryClientProvider client={client}><Probe /></QueryClientProvider>));
  for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
  return res!;
}
const shown = (res: Awaited<ReturnType<typeof run>>) => res.model!.rows.map((r) => [r.kind, r.values[0]]);

/** Renders the hook, then asks a second question (another run key: new queries) while some answers are held back. */
async function rerun(first: MdxRunner, second: MdxRunner) {
  let res: ReturnType<typeof useAnalysisResult> | undefined;
  let key = 'a';
  const Probe = () => {
    res = useAnalysisResult(spec, META, undefined, true, key === 'a' ? first : second, key);
    return null;
  };
  const root = createRoot(document.createElement('div'));
  unmount = () => root.unmount();
  const client = new QueryClient();
  const settle = async () => {
    for (let i = 0; i < 5; i++) await act(async () => new Promise((r) => setTimeout(r, 5)));
  };
  const draw = () => root.render(<QueryClientProvider client={client}><Probe /></QueryClientProvider>);
  await act(async () => draw());
  await settle();
  const before = res!;
  key = 'b';
  await act(async () => draw());
  await settle();
  return { before, during: () => res!, settle };
}

describe('useAnalysisResult', () => {
  it('shows the cube’s totals without the caller doing anything', async () => {
    const asked: string[] = [];
    const res = await run(async (_c, mdx) => (asked.push(mdx), answer(mdx)));
    expect(asked).toHaveLength(3);
    expect(shown(res)).toEqual([['data', 0.4], ['data', 0.3], ['subtotal', 0.36], ['total', 0.35]]);
    expect(res.totalsProblem).toBeNull();
  });

  it('keeps the report and leaves the total blank, with the reason, when the cube’s answer fails', async () => {
    const res = await run(async (_c, mdx) => {
      if (isSubtotal(mdx)) throw new Error('Result too large');
      return answer(mdx);
    });
    expect(res.queryError).toBeNull();
    expect(shown(res)).toEqual([['data', 0.4], ['data', 0.3], ['subtotal', null], ['total', 0.35]]);
    expect(res.totalsProblem).toContain('Result too large');
  });

  // CWBA-1247: after a filter change the report's answer came back before its totals', and the table showed a total
  // of 0 (or blank) for a moment
  it('keeps the last complete table until every answer to a change is in', async () => {
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    const changed = (mdx: string): CellSetJson =>
      isMain(mdx)
        ? { columns: [margin], rows: [[emea, line('Cars')]], cells: [[[0.5, '50%']]] }
        : { columns: [margin], rows: [isSubtotal(mdx) ? [emea] : []], cells: [[[0.5, '']]] };
    const { before, during, settle } = await rerun(
      async (_c, mdx) => answer(mdx),
      async (_c, mdx) => (isMain(mdx) ? changed(mdx) : held.then(() => changed(mdx))),
    );
    expect(shown(before)).toEqual([['data', 0.4], ['data', 0.3], ['subtotal', 0.36], ['total', 0.35]]);

    // the report's new answer is in, its totals are not: the previous table stays, marked as loading
    expect(shown(during())).toEqual(shown(before));
    expect(during().loading).toBe(true);
    expect(during().totalsProblem).toBeNull();

    await act(async () => release());
    await settle();
    expect(shown(during())).toEqual([['data', 0.5], ['subtotal', 0.5], ['total', 0.5]]);
    expect(during().loading).toBe(false);
  });

  it('keeps the last complete table while the report’s own answer is still coming', async () => {
    let release = () => {};
    const held = new Promise<void>((r) => (release = r));
    const { before, during, settle } = await rerun(
      async (_c, mdx) => answer(mdx),
      async (_c, mdx) => (isMain(mdx) ? held.then(() => answer(mdx)) : { ...answer(mdx), cells: [[[0, '']]] }),
    );
    expect(shown(during())).toEqual(shown(before));
    expect(during().loading).toBe(true);
    await act(async () => release());
    await settle();
    expect(shown(during())).toEqual([['data', 0.4], ['data', 0.3], ['subtotal', 0], ['total', 0]]);
  });

  it('says so when Mondrian marks a total as an error', async () => {
    const res = await run(async (_c, mdx) => (isSubtotal(mdx) ? { ...answer(mdx), cells: [[[null, '#ERR: more than 1000 predicates']]] } : answer(mdx)));
    expect(shown(res)[2]).toEqual(['subtotal', null]);
    expect(res.totalsProblem).toMatch(/reported an error/);
  });
});
