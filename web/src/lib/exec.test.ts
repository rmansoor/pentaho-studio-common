/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { buildMdx, paramSet } from './mdx';
import { studioJobParams, type ScheduleParamDef } from './schedule';
import type { AnalysisSpec, ReportSpec } from './types';
import { reportExec } from '../report/reportModel';

const depthOf = (l: string) => ({ '[Markets].[Territory]': 1, '[Markets].[Country]': 2 })[l] ?? 0;
const spec = (param?: string): AnalysisSpec => ({
  version: 1,
  kind: 'analysis',
  title: 't',
  catalog: 'SteelWheels',
  cube: 'SteelWheelsSales',
  rows: [{ level: '[Product].[Line]', hierarchy: '[Product]', caption: 'Line' }],
  columns: [],
  measures: [{ id: 'm1', kind: 'base', base: '[Measures].[Sales]', caption: 'Sales' }],
  filters: [{ id: 'f1', kind: 'members', mode: 'include', level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory', members: [{ u: '[Markets].[EMEA]', c: 'EMEA' }], param }],
  view: 'table',
  options: { showEmpty: false, grandTotalRows: false, grandTotalCols: false, legend: 'top', dataLabels: false, palette: 'studio', emptyCellText: '-', autoRefresh: true },
});

describe('parameter markers', () => {
  it('interactive MDX has no markers; snapshots wrap the member set', () => {
    expect(buildMdx(spec(), 'SteelWheelsSales', depthOf).mdx).not.toContain('/*@p');
    const mdx = buildMdx(spec('f1'), 'SteelWheelsSales', depthOf).mdx;
    expect(mdx).toContain('WHERE {/*@p:f1*/{[Markets].[EMEA]}/*@/p*/}');
    // stripping the markers gives exactly the interactive query
    expect(mdx.replace(/\/\*@\/?p[^*]*\*\//g, '')).toBe(buildMdx(spec(), 'SteelWheelsSales', depthOf).mdx);
  });
  it('rejects unsafe parameter names', () => {
    expect(() => buildMdx(spec('x*/ DROP'), 'SteelWheelsSales', depthOf)).toThrow(/Invalid parameter/);
  });
  it('paramSet matches the server rules', () => {
    expect(paramSet('[Markets].[Territory]', '[Markets]', [])).toBe('{[Markets].[Territory].Members}');
    expect(paramSet('[Markets].[Territory]', '[Markets]', [{ u: '[Markets].[NA]', c: 'NA' }])).toBe('{[Markets].[NA]}');
    expect(paramSet('[Markets].[Territory]', '[Markets]', [{ u: 'NA', c: 'N"A' }])).toBe('Filter([Markets].[Territory].Members, [Markets].CurrentMember.Caption = "N""A")');
  });
});

describe('schedule job parameters', () => {
  const defs: ScheduleParamDef[] = [
    { name: 'f1', label: 'Territory', values: [{ u: '[Markets].[EMEA]', c: 'EMEA' }] },
    { name: 'f2', label: 'Line', values: [] },
  ];
  it('sends only changed values, and the alert rule', () => {
    expect(studioJobParams(defs, { f1: defs[0].values, f2: [] }, null, [])).toEqual([]);
    const out = studioJobParams(defs, { f1: [{ u: '[Markets].[NA]', c: 'NA' }], f2: [] }, { enabled: true, key: '[Measures].[Sales]', op: 'LT', value: '5000', scope: 'any' }, [{ key: '[Measures].[Sales]', label: 'Sales' }]);
    expect(out.map((p) => p.name)).toEqual(['studioParams', 'studioAlert']);
    expect(JSON.parse(out[0].stringValue[0])).toEqual({ f1: [{ u: '[Markets].[NA]', c: 'NA' }] });
    expect(JSON.parse(out[1].stringValue[0])).toEqual({ key: '[Measures].[Sales]', label: 'Sales', op: 'LT', value: 5000, scope: 'any' });
  });
});

describe('reportExec', () => {
  it('keeps overridable filters with their id, even when empty', () => {
    const r: ReportSpec = {
      version: 1, kind: 'report', title: 'r', domain: 'd', model: 'm',
      columns: [{ id: 'c1', column: 'C1', category: 'cat', caption: 'Name', dataType: 'STRING', aggregation: 'NONE', summary: 'NONE' } as ReportSpec['columns'][number]],
      groups: [],
      filters: [
        { id: 'r1', column: 'C1', category: 'cat', caption: 'Name', dataType: 'STRING', op: 'IN', values: [] },
        { id: 'r2', column: 'C2', category: 'cat', caption: 'Notes', dataType: 'STRING', op: 'NOT_NULL', values: [] },
      ],
      options: { distinct: false, rowLimit: 100, pageSize: 50, template: 'clean', showGrandTotal: false, showRowNumbers: false },
    };
    const ex = reportExec(r, [{ param: 'Region', label: 'Region', column: 'C3', category: 'cat', caption: 'Region', dataType: 'STRING', values: [{ u: 'EU', c: 'EU' }] }]);
    const filters = (ex.query as { filters: { column: string; param?: string; values: string[] }[] }).filters;
    expect(filters.map((f) => [f.column, f.param ?? null])).toEqual([['C1', 'r1'], ['C2', null], ['C3', 'Region']]);
    expect(filters[2].values).toEqual(['EU']);
    expect(ex.params.map((p) => p.name)).toEqual(['r1', 'Region']);
  });
});
