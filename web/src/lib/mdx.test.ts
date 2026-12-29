/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { buildMdx, drillThroughMdx, formatDatePattern, mdxNumber, relativeDateSet, scenarioRefs, splitUniqueName, withScenarioRefs } from './mdx';
import { buildPivot, styledCell, type PivotTotals } from './pivot';
import { formatNumber, styleColor } from './format';
import type { AnalysisSpec, CellSetJson, CubeMeta, OlapFilter } from './types';
import { buildScheduleRequest, cronFor } from './schedule';

const depth: Record<string, number> = {
  '[Markets].[Territory]': 1,
  '[Markets].[Country]': 2,
  '[Time].[Years]': 1,
  '[Time].[Quarters]': 2,
  '[Product].[Line]': 1,
};
const depthOf = (l: string) => depth[l] ?? 0;

const base = (): AnalysisSpec => ({
  version: 1,
  kind: 'analysis',
  title: 't',
  catalog: 'SteelWheels',
  cube: 'SteelWheelsSales',
  rows: [{ level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory' }],
  columns: [],
  measures: [{ id: 'm1', kind: 'base', base: '[Measures].[Sales]', caption: 'Sales' }],
  filters: [],
  view: 'table',
  options: { showEmpty: false, grandTotalRows: true, grandTotalCols: false, legend: 'top', dataLabels: false, palette: 'studio', emptyCellText: '-', autoRefresh: true },
});

describe('buildMdx', () => {
  it('builds a simple pivot', () => {
    const { mdx } = buildMdx(base(), 'SteelWheelsSales', depthOf);
    expect(mdx).toBe(
      'SELECT\n  NON EMPTY {[Measures].[Sales]} ON COLUMNS,\n  NON EMPTY [Markets].[Territory].Members ON ROWS\nFROM [SteelWheelsSales]',
    );
  });

  it('collapses two levels of one hierarchy to the deepest and crossjoins others', () => {
    const s = base();
    s.rows.push({ level: '[Markets].[Country]', hierarchy: '[Markets]', caption: 'Country' }, { level: '[Time].[Years]', hierarchy: '[Time]', caption: 'Years' });
    const { mdx } = buildMdx(s, 'SteelWheelsSales', depthOf);
    expect(mdx).toContain('CrossJoin([Markets].[Country].Members, [Time].[Years].Members)');
    expect(mdx).not.toContain('[Markets].[Territory].Members');
  });

  it('leaves a level of plain members unwrapped, so Mondrian runs a NON EMPTY cross join in SQL (CWBA-1226)', () => {
    const s = base();
    s.rows.push({ level: '[Time].[Years]', hierarchy: '[Time]', caption: 'Years' }, { level: '[Product].[Line]', hierarchy: '[Product]', caption: 'Line' });
    const { mdx } = buildMdx(s, 'SteelWheelsSales', depthOf);
    expect(mdx).toContain('NON EMPTY CrossJoin(CrossJoin([Markets].[Territory].Members, [Time].[Years].Members), [Product].[Line].Members) ON ROWS');
    expect(mdx).not.toContain('Hierarchize');
    // members picked on the shown level stay a plain list; one Hierarchize around the cross join puts it in order
    s.filters = [{ id: 'f1', kind: 'members', mode: 'include', level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory', members: [{ u: '[Markets].[NA]', c: 'NA' }, { u: '[Markets].[EMEA]', c: 'EMEA' }] }];
    expect(buildMdx(s, 'SteelWheelsSales', depthOf).mdx).toContain(
      'NON EMPTY Hierarchize(CrossJoin(CrossJoin({[Markets].[NA], [Markets].[EMEA]}, [Time].[Years].Members), [Product].[Line].Members)) ON ROWS',
    );
    // one member above the shown level: its descendants at it
    s.rows[0] = { level: '[Markets].[Country]', hierarchy: '[Markets]', caption: 'Country' };
    s.filters = [{ id: 'f1', kind: 'members', mode: 'include', level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory', members: [{ u: '[Markets].[EMEA]', c: 'EMEA' }] }];
    expect(buildMdx(s, 'SteelWheelsSales', depthOf).mdx).toContain(
      'NON EMPTY Hierarchize(CrossJoin(CrossJoin(Descendants([Markets].[EMEA], [Markets].[Country]), [Time].[Years].Members), [Product].[Line].Members)) ON ROWS',
    );
    // what has no such form keeps its own, still in one Hierarchize around the cross join
    s.filters[0] = { ...s.filters[0]!, members: [{ u: '[Markets].[EMEA]', c: 'EMEA' }, { u: '[Markets].[NA]', c: 'NA' }] } as OlapFilter;
    expect(buildMdx(s, 'SteelWheelsSales', depthOf).mdx).toContain(
      'Hierarchize(CrossJoin(CrossJoin(Intersect([Markets].[Country].Members, Descendants({[Markets].[EMEA], [Markets].[NA]}, [Markets].[Country])), ',
    );
    s.filters[0] = { ...s.filters[0]!, mode: 'exclude' } as OlapFilter;
    expect(buildMdx(s, 'SteelWheelsSales', depthOf).mdx).toContain('Hierarchize(CrossJoin(CrossJoin(Except([Markets].[Country].Members, ');
    // a top N after them breaks ties by their order: the cube's, as before
    s.filters = [
      { id: 'f1', kind: 'members', mode: 'include', level: '[Markets].[Country]', hierarchy: '[Markets]', caption: 'Country', members: [{ u: '[Markets].[NA].[USA]', c: 'USA' }, { u: '[Markets].[EMEA].[France]', c: 'France' }] },
      { id: 'f2', kind: 'topN', mode: 'top', count: 1, measure: '[Measures].[Sales]', level: '[Markets].[Country]', hierarchy: '[Markets]', caption: 'Country' },
    ];
    expect(buildMdx(s, 'SteelWheelsSales', depthOf).mdx).toContain('Intersect([Markets].[Country].Members, Descendants({[Markets].[NA].[USA], [Markets].[EMEA].[France]}, [Markets].[Country]))');
    // a parameter's members are filled in later: they keep the Intersect
    s.filters = [{ ...s.filters[0]!, param: 'country', members: [{ u: '[Markets].[EMEA].[France]', c: 'France' }] } as OlapFilter];
    expect(buildMdx(s, 'SteelWheelsSales', depthOf).mdx).toContain('Hierarchize(CrossJoin(CrossJoin(Intersect([Markets].[Country].Members, Descendants(/*@p:country*/');
  });

  it('puts filters on axis hierarchies into the axis set and others into the slicer', () => {
    const s = base();
    s.filters = [
      { id: 'f1', kind: 'members', mode: 'include', level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory', members: [{ u: '[Markets].[EMEA]', c: 'EMEA' }] },
      { id: 'f2', kind: 'members', mode: 'exclude', level: '[Product].[Line]', hierarchy: '[Product]', caption: 'Line', members: [{ u: '[Product].[Ships]', c: 'Ships' }] },
    ];
    const { mdx } = buildMdx(s, 'SteelWheelsSales', depthOf);
    expect(mdx).toContain('NON EMPTY Hierarchize({[Markets].[EMEA]}) ON ROWS');
    expect(mdx).toContain('WHERE {Except([Product].[Line].Members, {[Product].[Ships]})}');
  });

  it('escapes caption filters and builds top N', () => {
    const s = base();
    s.filters = [
      { id: 'f1', kind: 'captions', mode: 'include', level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory', captions: ['A"B'] },
      { id: 'f2', kind: 'topN', mode: 'top', count: 3, measure: '[Measures].[Sales]', level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory' },
    ];
    const { mdx } = buildMdx(s, 'SteelWheelsSales', depthOf);
    expect(mdx).toContain('[Markets].CurrentMember.Caption = "A""B"');
    expect(mdx).toContain('TopCount(');
  });

  it('adds derived measures as WITH MEMBERs over the row set', () => {
    const s = base();
    s.measures.push({ id: 'p1', kind: 'pctOf', base: '[Measures].[Sales]', caption: '% of Sales' }, { id: 'r1', kind: 'rank', base: '[Measures].[Sales]', caption: 'Rank' });
    const { mdx } = buildMdx(s, 'SteelWheelsSales', depthOf);
    expect(mdx).toMatch(/^WITH\n  SET \[__rows\] AS NonEmpty\(/);
    expect(mdx).toContain('MEMBER [Measures].[__p1] AS IIf(Sum([__rows], [Measures].[Sales]) = 0');
    expect(mdx).toContain('SET [__ranked_r1] AS Order([__rows], [Measures].[Sales], BDESC)');
    expect(mdx).toContain('{[Measures].[Sales], [Measures].[__p1], [Measures].[__r1]}');
  });

  it('sorts by measure with BDESC for a flat axis', () => {
    const s = base();
    s.measures[0].sort = 'DESC';
    expect(buildMdx(s, 'SteelWheelsSales', depthOf).mdx).toContain('Order([Markets].[Territory].Members, [Measures].[Sales], BDESC)');
  });

  it('rejects non-numeric measure filter values', () => {
    const s = base();
    s.filters = [{ id: 'f', kind: 'measure', measure: '[Measures].[Sales]', op: 'GT', values: [Number('1) ON 0')], level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'T' }];
    expect(() => buildMdx(s, 'SteelWheelsSales', depthOf)).toThrow();
  });
});

describe('filter order (CWBA-409)', () => {
  const M = { level: '[Markets].[Country]', hierarchy: '[Markets]', caption: 'Country' };
  const filters: OlapFilter[] = [
    { id: 'a', kind: 'topN', mode: 'top', count: 5, measure: '[Measures].[Sales]', ...M },
    { id: 'b', kind: 'topN', mode: 'top', count: 10, measure: '[Measures].[Quantity]', ...M },
    { id: 'c', kind: 'measure', op: 'GT', values: [100], measure: '[Measures].[Sales]', ...M },
    { id: 'd', kind: 'lastN', from: 'last', count: 3, measure: '[Measures].[Sales]', ...M },
    { id: 'e', kind: 'contains', text: 'a', ...M },
  ];
  const mdx = (fs: OlapFilter[]) => buildMdx({ ...base(), rows: [M], filters: fs }, 'SteelWheelsSales', depthOf).mdx;
  const orders = (of: OlapFilter[]): OlapFilter[][] => (of.length ? of.flatMap((f, i) => orders(of.filter((_, j) => j !== i)).map((rest) => [f, ...rest])) : [[]]);

  it('is text, last N, conditions, then top N from the largest, however they were added', () => {
    expect(mdx(filters)).toContain('TopCount(TopCount(Filter(Tail(Filter(Filter([Markets].[Country].Members, InStr([Markets].CurrentMember.Caption, "a") > 0), NOT IsEmpty([Measures].[Sales])), 3), [Measures].[Sales] > 100), 10, [Measures].[Quantity]), 5, [Measures].[Sales])');
    expect(new Set(orders(filters).map(mdx)).size).toBe(1);
  });

  it('a ranking with nothing beside it is the plain one Mondrian can hand to the database', () => {
    const text = mdx([filters[0]]);
    expect(text).toContain('TopCount([Markets].[Country].Members, 5, [Measures].[Sales])');
    expect(text).not.toContain('MEMBER');
    // by name: unnamed, Mondrian works it out per top member of a hierarchy without an All member, and adds them up
    expect(text).toContain('Hierarchize([__s1]) ON ROWS');
  });
  it('names the sorted rows only where a hierarchy has no All member', () => {
    const s = base();
    s.rows = [{ level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory' }];
    s.columns = [];
    s.filters = [];
    s.measures = [{ ...s.measures[0], sort: 'DESC' }];
    const cube = (hasAll: boolean) => ({ dimensions: [{ hierarchies: [{ uniqueName: '[Measures]', hasAll: false }, { uniqueName: '[Year]', hasAll }] }] }) as unknown as CubeMeta;
    const measure = s.measures[0].base;
    expect(buildMdx(s, 'C', depthOf, cube(true)).mdx).toContain(`NON EMPTY Order([Markets].[Territory].Members, ${measure}, BDESC) ON ROWS`);
    const named = buildMdx(s, 'C', depthOf, cube(false)).mdx;
    expect(named).toContain(`SET [__sorted] AS Order(NonEmpty([Markets].[Territory].Members, {${measure}}), ${measure}, BDESC)`);
    expect(named).toContain('NON EMPTY [__sorted] ON ROWS');
  });
});

describe('last N and drill-through', () => {
  it('keeps the last N members with data, on the axis or in the slicer', () => {
    const s = base();
    s.rows = [{ level: '[Time].[Years]', hierarchy: '[Time]', caption: 'Years' }];
    s.filters = [{ id: 'l', kind: 'lastN', from: 'last', count: 2, measure: '[Measures].[Sales]', level: '[Time].[Years]', hierarchy: '[Time]', caption: 'Years' }];
    expect(buildMdx(s, 'C', depthOf).mdx).toContain('Tail(Filter([Time].[Years].Members, NOT IsEmpty([Measures].[Sales])), 2)');
    s.rows = [{ level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory' }];
    expect(buildMdx(s, 'C', depthOf).mdx).toMatch(/SET \[__s1\] AS Tail\(Filter\(\[Time\]\.\[Years\]\.Members, NOT IsEmpty\(\[Measures\]\.\[Sales\]\)\), 2\)[^]*WHERE \{\[__s1\]\}$/);
  });
  it('builds a single-cell drill-through query', () => {
    expect(drillThroughMdx('SteelWheelsSales', '[Measures].[Sales]', ['[Markets].[EMEA]', '[Time].[2004]'])).toBe(
      'SELECT {[Measures].[Sales]} ON COLUMNS FROM [SteelWheelsSales] WHERE ([Markets].[EMEA], [Time].[2004])',
    );
  });
});

describe('relative dates', () => {
  it('formats Mondrian AnalyzerDateFormat patterns', () => {
    const d = new Date(2005, 4, 15);
    expect(formatDatePattern('[yyyy]', d)).toBe('[2005]');
    expect(formatDatePattern("[yyyy].['QTR'q].[MMM]", d)).toBe('[2005].[QTR2].[May]');
    expect(formatDatePattern('[yyyy].[MM].[dd]', d)).toBe('[2005].[05].[15]');
  });
  it('builds the last-N range ending at the current period', () => {
    const f = { hierarchy: '[Time]', count: 3, includeCurrent: true, dateFormat: "[yyyy].['QTR'q].[MMM]", asOf: '2005-05-15' };
    expect(relativeDateSet(f)).toBe('{[Time].[2005].[QTR2].[May].Lag(2) : [Time].[2005].[QTR2].[May]}');
    expect(relativeDateSet({ ...f, includeCurrent: false })).toBe('{[Time].[2005].[QTR2].[May].Lag(3) : [Time].[2005].[QTR2].[May].Lag(1)}');
  });
});

describe('splitUniqueName', () => {
  it('handles escaped brackets', () => {
    expect(splitUniqueName('[Product].[A]]B].[C]')).toEqual(['Product', 'A]B', 'C']);
  });
});

const META = { catalog: 'c', cube: 'c', caption: 'c', dimensions: [], measures: [{ uniqueName: '[Measures].[Sales]', name: 'Sales', caption: 'Sales', aggregator: 'SUM', calculated: false }] };

describe('buildPivot', () => {
  it('derives ancestor captions and grand totals', () => {
    const s = base();
    s.rows = [
      { level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory' },
      { level: '[Markets].[Country]', hierarchy: '[Markets]', caption: 'Country' },
    ];
    const cs: CellSetJson = {
      columns: [[{ u: '[Measures].[Sales]', c: 'Sales', l: '[Measures].[MeasuresLevel]', h: '[Measures]', d: 0 }]],
      rows: [
        [{ u: '[Markets].[APAC].[Australia]', c: 'Australia', l: '[Markets].[Country]', h: '[Markets]', d: 2 }],
        [{ u: '[Markets].[EMEA].[France]', c: 'France', l: '[Markets].[Country]', h: '[Markets]', d: 2 }],
      ],
      cells: [[[100, '$100']], [[50, '$50']]],
    };
    const totals: PivotTotals = { meta: META, queries: [{ rows: 'grand', mdx: '' }], results: [{ columns: cs.columns, rows: [], cells: [[[150, '$150']]] }] };
    const p = buildPivot(s, cs, depthOf, totals);
    expect(p.rows[0].headers.map((h) => h.caption)).toEqual(['APAC', 'Australia']);
    expect(p.rows[0].headers[0].member?.u).toBe('[Markets].[APAC]');
    const total = p.rows.find((r) => r.kind === 'total')!;
    expect(total.values[0]).toBe(150);
    expect(p.columns[0].format?.category).toBe('currency');
  });

  it('uses cube totals for the grand total and leaves non-additive subtotals empty', () => {
    const s = base();
    s.measures.push({ id: 'c1', kind: 'calc', caption: 'Avg price', expression: '[Measures].[Sales]/[Measures].[Quantity]' });
    const col = (u: string) => [{ u, c: u, l: '[Measures].[MeasuresLevel]', h: '[Measures]', d: 0 }];
    const cs: CellSetJson = {
      columns: [col('[Measures].[Sales]'), col('[Measures].[__c1]')],
      rows: [
        [{ u: '[Markets].[APAC]', c: 'APAC', l: '[Markets].[Territory]', h: '[Markets]', d: 1 }],
        [{ u: '[Markets].[EMEA]', c: 'EMEA', l: '[Markets].[Territory]', h: '[Markets]', d: 1 }],
      ],
      cells: [[[100, null], [10, null]], [[300, null], [20, null]]],
    };
    const totals: PivotTotals = { meta: META, queries: [{ rows: 'grand', mdx: '' }], results: [{ columns: cs.columns, rows: [], cells: [[[400, null], [16.5, null]]] }] };
    const withCube = buildPivot(s, cs, depthOf, totals).rows.find((r) => r.kind === 'total')!;
    expect(withCube.values).toEqual([400, 16.5]);
    const withoutCube = buildPivot(s, cs, depthOf).rows.find((r) => r.kind === 'total')!;
    expect(withoutCube.values).toEqual([null, null]); // not known yet: never worked out from the cells
  });
});

describe("Mondrian's conditional format (CWBA-476)", () => {
  const rows = [
    [{ u: '[Markets].[APAC]', c: 'APAC', l: '[Markets].[Territory]', h: '[Markets]', d: 1 }],
    [{ u: '[Markets].[EMEA]', c: 'EMEA', l: '[Markets].[Territory]', h: '[Markets]', d: 1 }],
  ];
  const columns = [[{ u: '[Measures].[Sales]', c: 'Sales', l: '[Measures].[MeasuresLevel]', h: '[Measures]', d: 0 }]];
  const grand = (text: string): PivotTotals => ({ meta: META, queries: [{ rows: 'grand', mdx: '' }], results: [{ columns, rows: [], cells: [[[0.055, text]]] }] });
  it('shows the text with its style, from the server split and from a server that sends the raw form', () => {
    for (const cells of [
      [[[0.047, '4.7%', 'green']], [[0.081, '8.1%', 'red']]],
      [[[0.047, '|4.7%|style=green']], [[0.081, "|8.1%|style='red'"]]],
    ] as CellSetJson['cells'][]) {
      const s = base();
      s.rows = [{ level: '[Markets].[Territory]', hierarchy: '[Markets]', caption: 'Territory' }];
      const p = buildPivot(s, { columns, rows, cells }, depthOf, grand('|5.5%|style=green'));
      expect(p.rows[0].formatted).toEqual(['4.7%']);
      expect(p.rows.slice(0, 2).map((r) => r.styles?.[0])).toEqual(['green', 'red']);
      // the grand total is shown with the format guessed from the cells: 5.5%, not 0.1
      expect(p.columns[0].format).toEqual({ category: 'percent', decimals: 1 });
      expect(formatNumber(p.rows.find((r) => r.kind === 'total')!.values[0], p.columns[0].format)).toBe('5.5%');
    }
  });
  it('leaves other values alone and maps colours to the theme', () => {
    expect(styledCell([1, '$1,234'])).toEqual({ text: '$1,234', style: null });
    expect(styledCell([1, '|1.5|'])).toEqual({ text: '1.5', style: null });
    expect(styledCell([1, '|abc'])).toEqual({ text: '|abc', style: null });
    expect(styleColor('red')).toBe('var(--color-danger-fg)');
    expect(styleColor('#0a0')).toBe('#0a0');
    expect(styleColor('red;background:url(x)')).toBeUndefined();
  });
});

describe('what-if values in formulas (CWBA-148)', () => {
  const f = '[Measures].[Sales] * (1 + Param("price_change", 5) / 100) - Param( "churn" , -2.5 ) + Param("price_change", 5)';
  it('lists each parameter once with its fallback', () => {
    expect(scenarioRefs(f)).toEqual([{ name: 'price_change', fallback: 5 }, { name: 'churn', fallback: -2.5 }]);
    expect(scenarioRefs(undefined)).toEqual([]);
    expect(scenarioRefs('Param(price, 5)')).toEqual([]); // the name must be quoted
  });
  it('replaces references, bracketing negative numbers', () => {
    expect(withScenarioRefs(f, (n, d) => (n === 'churn' ? mdxNumber(-1) : String(d)))).toBe('[Measures].[Sales] * (1 + 5 / 100) - (-1) + 5');
  });
  it('an analysis on its own uses the fallbacks', () => {
    const s = base();
    s.measures.push({ id: 'c1', kind: 'calc', caption: 'Projected', expression: f });
    const mdx = buildMdx(s, 'SteelWheelsSales', depthOf).mdx;
    expect(mdx).toContain('[Measures].[Sales] * (1 + 5 / 100) - (-2.5) + 5');
    expect(mdx).not.toContain('Param(');
  });
});

describe('schedule requests', () => {
  const form = { name: 'Weekly sales', repeat: 'weekly' as const, startDate: '2026-12-01', time: '07:30', weekdays: [6, 2], dayOfMonth: 1, outputFolder: '/home/admin', email: { enabled: true, to: 'a@b.co', subject: '', message: '' } };
  it('emits seven-field cron (11.1 parser needs the year field)', () => {
    expect(cronFor(form)).toBe('0 30 7 ? * 2,6 *');
    expect(cronFor({ ...form, repeat: 'monthly', dayOfMonth: 15 })).toBe('0 30 7 15 * ? *');
    for (const c of [cronFor(form), cronFor({ ...form, repeat: 'monthly' })]) expect(c.split(' ')).toHaveLength(7);
  });
  it('encodes start fields, owner and email like the GWT/Helix dialogs', () => {
    const r = buildScheduleRequest(form, '/home/admin/x.xview', 'admin', 'Weekly sales.pdf') as Record<string, any>;
    expect(r.cronJobTrigger).toMatchObject({ uiPassParam: 'CRON', startYear: 126, startMonth: 11, startDay: 1, startHour: 7, startMin: 30 });
    const names = r.jobParameters.map((p: { name: string }) => p.name);
    expect(names).toContain('ActionAdapterQuartzJob-ActionUser');
    expect(names).toContain('_SCH_EMAIL_TO');
    const daily = buildScheduleRequest({ ...form, repeat: 'daily' }, '/x.xview', 'admin', 'a.pdf') as Record<string, any>;
    expect(daily.simpleJobTrigger).toMatchObject({ uiPassParam: 'DAILY', repeatInterval: 86400, repeatCount: -1 });
  });
});
