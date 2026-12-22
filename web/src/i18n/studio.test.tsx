import { DndContext } from '@dnd-kit/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LayoutPanel } from '../analyzer/FieldPanels';
import { describeFilter } from '../analyzer/describe';
import { NEEDS_SUMS_HINT, sumsOnly } from '../lib/chart';
import { COND_LABELS, formatValue } from '../lib/format';
import { missingTexts, placeholderMismatches, pseudo, resetLanguage } from '../lib/i18n';
import { TOTAL_LABEL } from '../lib/pivot';
import type { AnalysisSpec, OlapFilter } from '../lib/types';
import { QUERY_HIDDEN } from '../lib/useFile';
import { FormulaPanel } from '../report/FormulaPanel';
import { AGG_FILTER_LABEL, filterCaption, footerText } from '../report/reportModel';
import type { ReportFilter } from '../lib/types';
import { analysisTexts } from './analysis';
import { reportTexts } from './report';
import { sharedTexts } from './shared';

/* CWBA-54 step D: the shared Studio library's analysis, report and file texts in the user's language. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const areas = { analysis: analysisTexts, report: reportTexts, shared: sharedTexts };
const files = import.meta.glob<{ reviewed?: boolean }>(['./{de,es,fr,zh-CN}/{analysis,report,shared}.ts'], { eager: true });
const headers = import.meta.glob<string>(['./{de,es,fr,zh-CN}/{analysis,report,shared}.ts'], { eager: true, query: '?raw', import: 'default' });

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  resetLanguage('en');
});

const spec = {
  rows: [{ level: '[Region].[Region]', hierarchy: '[Region]', caption: 'Region' }],
  columns: [],
  measures: [],
  filters: [],
} as unknown as AnalysisSpec;
const layout = (chartMode = false) => (
  <DndContext>
    <LayoutPanel spec={spec} chartMode={chartMode} levelMenu={() => []} measureMenu={() => []} filterMenu={() => []} onRemoveLevel={() => {}} onRemoveMeasure={() => {}} onRemoveFilter={() => {}} filterLabel={(id) => id} />
  </DndContext>
);
const labels = () => [...host.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));

const members = { id: 'f', level: 'L', hierarchy: 'H', caption: 'Region', kind: 'members', mode: 'exclude', members: ['A', 'B', 'C', 'D', 'E'].map((c) => ({ u: c, c })) } as OlapFilter;
const topN = { id: 'f', level: 'L', hierarchy: 'H', caption: 'Product', kind: 'topN', mode: 'top', count: 1000, measure: 'M' } as OlapFilter;
const relative = { id: 'f', level: 'L', hierarchy: 'H', caption: 'Month', kind: 'relativeDate', count: 3, includeCurrent: false, dateFormat: '', asOf: '2026-01-31' } as OlapFilter;

describe('shared Studio texts in the user’s language (CWBA-54)', () => {
  it('has every text in every language, with the same placeholders, marked as not reviewed', () => {
    for (const [area, t] of Object.entries(areas)) {
      expect(Object.keys(t.others).sort(), area).toEqual(['de', 'es', 'fr', 'zh-CN']);
      for (const [language, other] of Object.entries(t.others)) {
        expect(missingTexts(t.en, other), `${area} ${language}`).toEqual([]);
        expect(placeholderMismatches(t.en, other), `${area} ${language}`).toEqual([]);
      }
    }
    expect(Object.keys(files)).toHaveLength(12);
    for (const [file, m] of Object.entries(files)) expect(m.reviewed, file).toBe(false);
    for (const [file, text] of Object.entries(headers)) expect(text.split('\n')[0], file).toBe('// Machine translation, 2026-12-22. Not reviewed (CWBA-54).');
  });

  it('keeps English exactly as before', () => {
    expect(describeFilter(members, (u) => u)).toBe('Region is not A, B, C +2');
    expect(describeFilter(topN, () => 'Sales')).toBe('Top 1000 Product by Sales');
    expect(describeFilter(relative, (u) => u)).toBe('Month: last 3 before current as of 2026-01-31');
    expect(NEEDS_SUMS_HINT).toBe('needs a sum or count');
    expect(QUERY_HIDDEN).toBe('This report runs a query that isn’t shown to you, so you can’t save a copy here. Use Copy in Files instead.');
    expect(sumsOnly('waterfall', [{ name: 'Margin', adds: false }])).toBe(
      'A waterfall chart adds its bars up to a total, and Margin can’t be added up. Choose another chart type, or a measure that is a plain sum or count.',
    );
    expect(COND_LABELS['arrow-gr']).toBe('Trend arrow: green up / red down');
    expect(Object.keys(COND_LABELS)[0]).toBe('none');
    expect(TOTAL_LABEL.AVG).toBe('Average');
    expect(formatValue(true)).toBe('Yes');
    expect(footerText(undefined, 'EMEA')).toBe('EMEA total');
    expect(footerText({ footerLabel: 'All of {value}' } as never, 'EMEA')).toBe('All of EMEA');
    expect(filterCaption({ caption: 'Sales', aggregation: 'AVERAGE' } as ReportFilter)).toBe('Average of Sales');
    expect(analysisTexts('totals.unavailable')).toBe("Some totals are blank: the cube can't work them out with these filters.");
  });

  it('follows the language without changing ids or keys', () => {
    resetLanguage('de_DE');
    expect(describeFilter(members, (u) => u)).toBe('Region ist nicht A, B, C +2');
    expect(NEEDS_SUMS_HINT).toBe('erfordert eine Summe oder Anzahl');
    expect(COND_LABELS['bar-red']).toBe('Datenbalken: Rot');
    expect(Object.keys(COND_LABELS)).toEqual(Object.keys(analysisTexts.en.conditional));
    expect(AGG_FILTER_LABEL.AVERAGE).toBe('Durchschnitt');
    resetLanguage('fr_FR');
    expect(footerText(undefined, 'EMEA')).toBe('Total EMEA');
    expect(formatValue(false)).toBe('Non');
    resetLanguage('es');
    expect(TOTAL_LABEL.SUM).toBe('Suma');
    resetLanguage('zh_CN');
    expect(QUERY_HIDDEN).toContain('副本');
  });

  it('shows the pseudo-locale', () => {
    resetLanguage('qps');
    expect(NEEDS_SUMS_HINT).toBe(pseudo('needs a sum or count'));
    expect(TOTAL_LABEL.MAX).toBe(pseudo('Max'));
    expect(reportTexts('formula.allCategories', { count: '3' })).toBe(pseudo('All categories ({count})').replace('{count}', '3'));
  });

  it('the layout panel in German and Chinese', async () => {
    resetLanguage('de');
    await act(async () => root.render(layout()));
    for (const text of ['Zeilen', 'Spalten', 'Kennzahlen', 'Filter', 'Kennzahlen hier ablegen', 'Ebene zum Filtern hier ablegen']) expect(host.textContent).toContain(text);
    expect(labels()).toEqual(expect.arrayContaining(['Optionen für Region', 'Region entfernen']));
    act(() => root.unmount());
    root = createRoot(host);
    resetLanguage('zh-CN');
    await act(async () => root.render(layout(true)));
    for (const text of ['X 轴（行）', '系列（列）', '度量', '筛选器']) expect(host.textContent).toContain(text);
    expect(labels()).toContain('移除 Region');
  });

  it('the layout panel in English', async () => {
    await act(async () => root.render(layout()));
    for (const text of ['Rows', 'Columns', 'Measures', 'Filters', 'Drop measures here']) expect(host.textContent).toContain(text);
    expect(labels()).toEqual(expect.arrayContaining(['Region options', 'Remove Region']));
  });

  it('the formula panel in German', async () => {
    resetLanguage('de');
    await act(async () =>
      root.render(<FormulaPanel text="=1" onChange={() => {}} state={{ checking: false, problem: null, check: { ok: true, functions: ['MOD'], references: ['PAID'] } }} fields={[]} catalog={{ count: 0, categories: [] }} />),
    );
    expect(host.textContent).toContain('Die Formel ist gültig; verwendet MOD; liest [PAID].');
    expect(host.textContent).toContain('Alle Kategorien (0)');
    expect(labels()).toEqual(expect.arrayContaining(['Formel', 'Funktion suchen', 'Kategorie', 'Funktionen']));
  });
});
