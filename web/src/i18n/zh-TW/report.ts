/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = { view: {
  subreport: '子報表：{name}',
  subreports: '{list} — 在列印佈局和匯出中顯示',
}, model: {
  grandTotal: '總計',
  groupTotal: '{value} 總計',
  filterOn: '{caption}的{aggregation}',
}, aggFilter: {
  SUM: '總計',
  AVERAGE: '平均值',
  COUNT: '計數',
  COUNT_DISTINCT: '非重複計數',
  MINIMUM: '最小值',
  MAXIMUM: '最大值',
}, formula: {
  formula: '公式',
  enter: '請輸入公式。',
  invalid: '公式無效。',
  notChecked: '無法檢查公式：{error}',
  checking: '正在檢查…',
  valid: '公式有效。',
  validUses: '公式有效；使用 {functions}。',
  validReads: '公式有效；讀取 {fields}。',
  validUsesReads: '公式有效；使用 {functions}；讀取 {fields}。',
  evaluating: '正在計算…',
  evaluate: '用報表的第一行計算',
  result: '結果：',
  empty: '（空）',
  rowUsed: '使用的行',
  noRow: '報表資料未返回任何行（或其資料來源不在 Web 上執行），因此欄位為空。',
  fields: '欄位',
  findField: '查詢欄位',
  noFieldMatches: '沒有匹配的欄位。',
  findFunction: '查詢函式',
  category: '類別',
  allCategories: '所有類別（{count}）',
  functions: '函式',
  insert: '插入',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
