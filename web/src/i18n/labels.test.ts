/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, describe, expect, it } from 'vitest';
import { CHART_TYPES } from '../lib/chart';
import { missingTexts, placeholderMismatches, pseudo, resetLanguage } from '../lib/i18n';
import { AGG_LABEL, OP_LABEL, SUMMARY_LABEL, describeReportFilter } from '../report/reportModel';
import type { ReportFilter } from '../lib/types';
import { labelTexts } from './labels';

const files = import.meta.glob<{ reviewed?: boolean }>(['./{de,es,fr,zh-CN,ja,zh-TW}/labels.ts'], { eager: true });

describe('chart, summary, aggregation and operator names in the user’s language (CWBA-54)', () => {
  afterEach(() => resetLanguage('en'));

  it('has every name in every language, with the same placeholders, marked as not reviewed', () => {
    expect(Object.keys(labelTexts.others).sort()).toEqual(['de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pt-BR', 'zh-CN', 'zh-TW']);
    for (const [language, other] of Object.entries(labelTexts.others)) {
      expect(missingTexts(labelTexts.en, other), language).toEqual([]);
      expect(placeholderMismatches(labelTexts.en, other), language).toEqual([]);
    }
    expect(Object.keys(files)).toHaveLength(6);
    for (const [file, m] of Object.entries(files)) expect(m.reviewed, file).toBe(false);
  });

  it('keeps English exactly as before', () => {
    expect(CHART_TYPES.find((c) => c.id === 'pctColumn')).toMatchObject({ label: '100% stacked column', group: 'Bar & column', groupLabel: 'Bar & column' });
    expect(AGG_LABEL.NONE).toBe('None (detail rows)');
    expect(SUMMARY_LABEL.COUNT_DISTINCT).toBe('Count distinct');
    expect(OP_LABEL.NOT_IN).toBe('is not one of');
    expect(Object.keys(OP_LABEL)).toContain('BEGINS_WITH');
  });

  it('follows the language without changing ids or groups', () => {
    resetLanguage('de_DE');
    const pie = CHART_TYPES.find((c) => c.id === 'pie')!;
    expect(pie).toMatchObject({ id: 'pie', label: 'Kreis', group: 'Part-to-whole', groupLabel: 'Anteile' });
    expect(AGG_LABEL.SUM).toBe('Summe');
    resetLanguage('fr_FR');
    expect(OP_LABEL.IS_NULL).toBe('est vide');
    resetLanguage('zh_CN');
    expect(SUMMARY_LABEL.AVERAGE).toBe('平均值');
  });

  it('describes a filter as one sentence in the language, and in the pseudo-locale', () => {
    const f = { column: 'C', caption: 'Region', op: 'IN', values: [] } as unknown as ReportFilter;
    const english = describeReportFilter(f);
    expect(english).toMatch(/is one of \(any\)$/);
    resetLanguage('es_ES');
    expect(describeReportFilter(f)).toMatch(/es uno de \(cualquiera\)$/);
    resetLanguage('qps');
    expect(OP_LABEL.IN).toBe(pseudo('is one of'));
    expect(CHART_TYPES[0]!.label).toBe(pseudo('Pivot table'));
  });
});
