/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { texts } from '../lib/i18n';
import { labels as de } from './de/labels';
import { labels as es } from './es/labels';
import { labels as fr } from './fr/labels';
import { labels as zhCN } from './zh-CN/labels';
import { labels as ja } from './ja/labels';
import { labels as zhTW } from './zh-TW/labels';
import { labels as itIT } from './it/labels';
import { labels as ko } from './ko/labels';
import { labels as nl } from './nl/labels';
import { labels as ptBR } from './pt-BR/labels';

/** Display names of chart types, summaries, aggregations and filter operators (CWBA-54). The ids stay the same in every language. */
export const en = {
  chartTypes: {
    table: 'Pivot table',
    column: 'Column',
    stackedColumn: 'Stacked column',
    pctColumn: '100% stacked column',
    bar: 'Bar',
    stackedBar: 'Stacked bar',
    pctBar: '100% stacked bar',
    combo: 'Column-line combo',
    waterfall: 'Waterfall',
    line: 'Line',
    area: 'Area',
    stackedArea: 'Stacked area',
    radar: 'Radar',
    pie: 'Pie',
    donut: 'Donut',
    treemap: 'Tree map',
    sunburst: 'Sunburst',
    funnel: 'Funnel',
    scatter: 'Scatter',
    bubble: 'Bubble',
    heatmap: 'Heat grid',
    boxplot: 'Box plot',
    geomap: 'Geo map (countries)',
    regionmap: 'Geo map (regions of a country)',
    pointmap: 'Geo map (points by latitude and longitude)',
    usmap: 'Geo map (US states)',
    gauge: 'Gauge',
    kpi: 'KPI tiles',
  },
  chartGroups: {
    Table: 'Table',
    'Bar & column': 'Bar & column',
    'Line & area': 'Line & area',
    'Part-to-whole': 'Part-to-whole',
    Relationship: 'Relationship',
    Other: 'Other',
  },
  summary: {
    NONE: 'None',
    SUM: 'Sum',
    AVERAGE: 'Average',
    COUNT: 'Count',
    COUNT_DISTINCT: 'Count distinct',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  aggregation: {
    NONE: 'None (detail rows)',
    SUM: 'Sum',
    AVERAGE: 'Average',
    COUNT: 'Count',
    COUNT_DISTINCT: 'Count distinct',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  operators: {
    EQUAL: 'equals',
    NOT_EQUAL: 'does not equal',
    IN: 'is one of',
    NOT_IN: 'is not one of',
    GT: 'greater than',
    GTE: 'at least',
    LT: 'less than',
    LTE: 'at most',
    BETWEEN: 'between',
    CONTAINS: 'contains',
    NOT_CONTAINS: 'does not contain',
    BEGINS_WITH: 'begins with',
    ENDS_WITH: 'ends with',
    IS_NULL: 'is empty',
    NOT_NULL: 'is not empty',
  },
  filter: {
    described: '{caption} {op} {values}',
    describedEmpty: '{caption} {op}',
    any: '(any)',
  },
} as const;

export const labelTexts = texts(en, { de, es, fr, 'zh-CN': zhCN, ja, 'zh-TW': zhTW, it: itIT, ko, nl, 'pt-BR': ptBR });
