/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { texts } from '../lib/i18n';
import { shared as de } from './de/shared';
import { shared as es } from './es/shared';
import { shared as fr } from './fr/shared';
import { shared as zhCN } from './zh-CN/shared';
import { shared as ja } from './ja/shared';
import { shared as zhTW } from './zh-TW/shared';
import { shared as itIT } from './it/shared';
import { shared as ko } from './ko/shared';
import { shared as nl } from './nl/shared';
import { shared as ptBR } from './pt-BR/shared';

/** Texts of the shared chart parts, value formats and file messages (CWBA-54). */
export const en = {
  chart: {
    selectArea: 'Select an area',
    lasso: 'Lasso',
    selectRange: 'Select a range',
    clearSelection: 'Clear the selection',
  },
  sparkline: 'trend of {count} values',
  value: { yes: 'Yes', no: 'No' },
  file: {
    queryHidden: 'This report runs a query that isn’t shown to you, so you can’t save a copy here. Use Copy in Files instead.',
    saved: 'Saved {name}',
    notKind: {
      analysis: '{path} is not a Studio analysis',
      report: '{path} is not a Studio report',
      dashboard: '{path} is not a Studio dashboard',
    },
    notFound: 'File not found: {path}',
    cannotOpen: 'Could not open {path}',
    notStudioFile: '{path} is not a valid Studio file',
    cannotStore: 'The server cannot store Studio files yet: {detail}',
    saveFailed: 'Saving failed ({status})',
  },
  session: {
    expired: 'Your {product} session has expired. Please sign in again.',
  },
  schedule: {
    failed: 'Scheduling failed ({status})',
    exportFailed: 'Export failed ({status})',
  },
  date: {
    choose: 'Choose a date',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    month: 'Month',
    year: 'Year',
    clear: 'Clear',
    today: 'Today',
  },
} as const;

export const sharedTexts = texts(en, { de, es, fr, 'zh-CN': zhCN, ja, 'zh-TW': zhTW, it: itIT, ko, nl, 'pt-BR': ptBR });
