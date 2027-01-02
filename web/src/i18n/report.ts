/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { texts } from '../lib/i18n';
import { report as de } from './de/report';
import { report as es } from './es/report';
import { report as fr } from './fr/report';
import { report as zhCN } from './zh-CN/report';
import { report as ja } from './ja/report';
import { report as zhTW } from './zh-TW/report';
import { report as itIT } from './it/report';
import { report as ko } from './ko/report';
import { report as nl } from './nl/report';
import { report as ptBR } from './pt-BR/report';

/** The texts of the shared report parts (CWBA-54): the report table, the formula panel and the report model's lines. */
export const en = {
  view: {
    subreport: 'Sub-report: {name}',
    subreports: '{list} — shown in Print layout and exports',
  },
  model: {
    grandTotal: 'Grand total',
    /** A group footer's label when the report sets none. */
    groupTotal: '{value} total',
    filterOn: '{aggregation} of {caption}',
  },
  /** Totals a filter can compare, as in "Average of Sales". */
  aggFilter: {
    SUM: 'Total',
    AVERAGE: 'Average',
    COUNT: 'Count',
    COUNT_DISTINCT: 'Distinct count',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  formula: {
    formula: 'Formula',
    enter: 'Enter a formula.',
    invalid: 'The formula isn’t valid.',
    notChecked: 'The formula couldn’t be checked: {error}',
    checking: 'Checking…',
    valid: 'The formula is valid.',
    validUses: 'The formula is valid; uses {functions}.',
    validReads: 'The formula is valid; reads {fields}.',
    validUsesReads: 'The formula is valid; uses {functions}; reads {fields}.',
    evaluating: 'Evaluating…',
    evaluate: "Evaluate against the report's first row",
    result: 'Result:',
    empty: '(empty)',
    rowUsed: 'Row used',
    noRow: "The report's data returned no row (or its data source isn't run on the web), so fields were empty.",
    fields: 'Fields',
    findField: 'Find a field',
    noFieldMatches: 'No field matches.',
    findFunction: 'Find a function',
    category: 'Category',
    allCategories: 'All categories ({count})',
    functions: 'Functions',
    insert: 'Insert',
  },
} as const;

export const reportTexts = texts(en, { de, es, fr, 'zh-CN': zhCN, ja, 'zh-TW': zhTW, it: itIT, ko, nl, 'pt-BR': ptBR });
