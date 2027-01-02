/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { DndContext } from '@dnd-kit/core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LayoutPanel } from '../analyzer/FieldPanels';
import { describeFilter } from '../analyzer/describe';
import { NEEDS_SUMS_HINT, sumsOnly } from '../lib/chart';
import { COND_LABELS, formatValue } from '../lib/format';
import { format, missingTexts, placeholderMismatches, pseudo, resetLanguage } from '../lib/i18n';
import { TOTAL_LABEL } from '../lib/pivot';
import type { AnalysisSpec, OlapFilter } from '../lib/types';
import { QUERY_HIDDEN } from '../lib/useFile';
import { FormulaPanel } from '../report/FormulaPanel';
import { CONTROL_LABEL, controlOptions } from '../report/ParameterFields';
import { ApprovedSourceSelect, CantWriteQueries, QueryPanel } from '../report/QueryPanel';
import { newRule, ruleProblem, rulesSummary } from '../report/RulesDialog';
import { PRESETS } from '../report/formatPatterns';
import { validatePrompt } from '../report/prompts';
import type { CondRule } from '../lib/types';
import { AGG_FILTER_LABEL, filterCaption, footerText } from '../report/reportModel';
import type { ReportFilter } from '../lib/types';
import { analysisTexts } from './analysis';
import { reportTexts } from './report';
import { en as editorsEn, reportEditorTexts } from './reportEditors';
import { sharedTexts } from './shared';

/* CWBA-54 step D: the shared Studio library's analysis, report and file texts in the user's language. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const areas = { analysis: analysisTexts, report: reportTexts, shared: sharedTexts };
const files = import.meta.glob<{ reviewed?: boolean }>(['./{de,es,fr,zh-CN,ja,zh-TW}/{analysis,report,shared}.ts'], { eager: true });
const headers = import.meta.glob<string>(['./{de,es,fr,zh-CN,ja,zh-TW}/{analysis,report,shared}.ts'], { eager: true, query: '?raw', import: 'default' });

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
      expect(Object.keys(t.others).sort(), area).toEqual(['de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pt-BR', 'zh-CN', 'zh-TW']);
      for (const [language, other] of Object.entries(t.others)) {
        expect(missingTexts(t.en, other), `${area} ${language}`).toEqual([]);
        expect(placeholderMismatches(t.en, other), `${area} ${language}`).toEqual([]);
      }
    }
    expect(Object.keys(files)).toHaveLength(18);
    for (const [file, m] of Object.entries(files)) expect(m.reviewed, file).toBe(false);
    for (const [file, text] of Object.entries(headers)) expect(text, file).toMatch(/^\/\/ Machine (translation, 2026-12-22\. Not reviewed \(CWBA-54\)|draft, not reviewed yet \(CWBA-1458\))/m);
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

/* CWBA-54 step D, last part: the report editors' texts (format editor, parameters, prompts, queries, rules). */

const editorFiles = import.meta.glob<{ reviewed?: boolean }>(['./{de,es,fr,zh-CN,ja,zh-TW}/reportEditors.ts'], { eager: true });
const editorHeaders = import.meta.glob<string>(['./{de,es,fr,zh-CN,ja,zh-TW}/reportEditors.ts'], { eager: true, query: '?raw', import: 'default' });
const twoRules: CondRule[] = [
  { id: 'a', kind: 'value', op: 'LT', values: [0.28] },
  { id: 'b', kind: 'rank', rank: { dir: 'top', n: 3, percent: true } },
];
const between: CondRule = { id: 'c', kind: 'value', op: 'BETWEEN', values: [1, 5] };
const prompt = (validation: Record<string, unknown>, dataType = 'STRING') =>
  ({ id: 'f', column: 'C', caption: 'Col', dataType, op: 'IN', values: [], prompt: { label: 'Year', multi: false, control: 'text', validation } }) as unknown as ReportFilter;
const queryPanel = (more: boolean, count = 1) => (
  <>
    <CantWriteQueries />
    <ApprovedSourceSelect label="Connection" what="connections" value="Old" onChange={() => {}} approved={[]} />
    <QueryPanel language="SQL" text="SELECT 1" onChange={() => {}} parameters={[{ name: 'region', insert: '${region}' }]} onRun={() => {}} running={false} canRun
      result={{ columns: [{ name: 'A' }], rows: Array.from({ length: count }, () => ['1']), more }} />
  </>
);

describe('report editor texts in the user’s language (CWBA-54)', () => {
  it('has every text in every language, with the same placeholders, marked as not reviewed', () => {
    expect(Object.keys(reportEditorTexts.others).sort()).toEqual(['de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pt-BR', 'zh-CN', 'zh-TW']);
    for (const [language, other] of Object.entries(reportEditorTexts.others)) {
      expect(missingTexts(reportEditorTexts.en, other), language).toEqual([]);
      expect(placeholderMismatches(reportEditorTexts.en, other), language).toEqual([]);
    }
    expect(Object.keys(editorFiles)).toHaveLength(6);
    for (const [file, m] of Object.entries(editorFiles)) expect(m.reviewed, file).toBe(false);
    for (const [file, text] of Object.entries(editorHeaders)) {
      expect(text, file).toMatch(/^\/\/ Machine (translation, 2026-12-22\. Not reviewed \(CWBA-54\)|draft, not reviewed yet \(CWBA-1458\))/m);
      expect(text.trimEnd().split('\n').pop(), file).toBe('export const reviewed = false;');
    }
  });

  it('keeps English exactly as before', () => {
    expect(rulesSummary(twoRules)).toBe('2 rules: below 0.28, top 3%');
    expect(rulesSummary([between, newRule('scale')])).toBe('2 rules: between 1 and 5, color scale');
    expect(rulesSummary([{ id: 'd', kind: 'bar' }])).toBe('1 rule: data bar');
    expect(ruleProblem({ id: 'x', kind: 'rank', rank: { dir: 'top', n: 0, percent: false } })).toBe('Enter a whole number, at least 1.');
    expect(CONTROL_LABEL.textarea).toBe('Multi-line text');
    expect(Object.keys(CONTROL_LABEL)).toEqual(['dropdown', 'list', 'radio', 'buttons', 'checkbox', 'text', 'textarea', 'date', 'datetime']);
    expect(controlOptions([], '')[0].label).toBe('Automatic');
    expect(PRESETS.number[3]).toEqual({ label: 'Negative in brackets', pattern: '#,##0;(#,##0)' });
    expect(PRESETS.date.map((p) => p.label)).toContain('Day month year');
    expect(validatePrompt(prompt({ min: '2000', max: '2030' }), ['1999'])).toBe("Year: '1999' must be between 2000 and 2030");
    expect(validatePrompt(prompt({ max: '2030' }), ['2031'])).toBe("Year: '2031' must be at most 2030");
    expect(validatePrompt(prompt({ required: true }), [''])).toBe('Year: a value is required');
    expect(validatePrompt(prompt({}, 'NUMERIC'), ['x'])).toBe("Year: 'x' is not a number");
    expect(validatePrompt(prompt({ pattern: '(' }), ['x'])).toBe('Year: the validation pattern is not valid');
    expect(reportEditorTexts('format.messageHelp', { examples: '$(FIELD)' })).toBe('Text with fields: $(FIELD)');
  });

  it('the query panel in English', async () => {
    await act(async () => root.render(queryPanel(true)));
    expect(host.textContent).toContain(' Writing report queries needs the Write Report Queries permission; ask an administrator. Queries are shown read-only.');
    expect(host.textContent).toContain('Old (not approved)');
    expect(host.textContent).toContain('No connections are approved for reports; an administrator approves them.');
    expect(host.textContent).toContain('Insert a parameter:');
    expect(host.textContent).toContain('Run query');
    expect(host.textContent).toContain('1 row shown; the query returns more.');
    await act(async () => root.render(queryPanel(false, 1234)));
    expect(host.textContent).toContain('1234 rows.');
    expect(labels()).toContain('Query rows');
  });

  it('follows the language without changing ids, patterns or values', () => {
    resetLanguage('de');
    expect(CONTROL_LABEL.dropdown).toBe('Dropdown-Liste');
    expect(Object.keys(CONTROL_LABEL)).toEqual(Object.keys(reportEditorTexts.en.controls));
    expect(PRESETS.number[0]).toEqual({ label: 'Ganze Zahl', pattern: '#,##0' });
    expect(rulesSummary(twoRules)).toBe('2 Regeln: unter 0.28, obere 3 %');
    expect(rulesSummary([between])).toBe('1 Regel: zwischen 1 und 5');
    expect(validatePrompt(prompt({ required: true, message: 'Bitte ein Jahr' }), [''])).toBe('Year: Bitte ein Jahr');
    resetLanguage('fr');
    expect(validatePrompt(prompt({ max: '2030' }), ['2031'])).toBe('Year : « 2031 » doit être au plus 2030');
    resetLanguage('es');
    expect(ruleProblem({ id: 'x', kind: 'value', op: 'LT', values: [] })).toBe('Introduzca un número.');
    resetLanguage('zh-CN');
    expect(rulesSummary(twoRules)).toBe('2 条规则：低于 0.28，前 3%');
    expect(PRESETS.date[0].pattern).toBe('yyyy-MM-dd');
  });

  it('shows the pseudo-locale', () => {
    resetLanguage('qps');
    expect(CONTROL_LABEL.list).toBe(pseudo('List'));
    expect(rulesSummary([newRule('icons')])).toBe(format(pseudo(editorsEn.rules.summary.count), { count: 1, n: '1', list: pseudo('arrows') }));
    expect(rulesSummary([newRule('icons')])).toContain(pseudo('arrows'));
    expect(PRESETS.message[0].label).toBe(pseudo('A field'));
  });

  it('the query panel in German and Chinese', async () => {
    resetLanguage('de');
    await act(async () => root.render(queryPanel(true, 2)));
    for (const text of ['Berechtigung „Write Report Queries“', 'Old (nicht freigegeben)', 'Für Berichte sind keine Verbindungen freigegeben', 'Parameter einfügen:', 'Abfrage ausführen', '2 Zeilen angezeigt; die Abfrage liefert mehr.']) expect(host.textContent).toContain(text);
    expect(labels()).toContain('Abfragezeilen');
    act(() => root.unmount());
    root = createRoot(host);
    resetLanguage('zh-CN');
    await act(async () => root.render(queryPanel(false, 3)));
    for (const text of ['“Write Report Queries”权限', 'Old（未批准）', '没有批准用于报表的连接', '插入参数：', '运行查询', '3 行。']) expect(host.textContent).toContain(text);
    expect(labels()).toContain('查询行');
  });
});
