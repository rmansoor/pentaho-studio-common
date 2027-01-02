/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = { view: {
  subreport: 'サブレポート：{name}',
  subreports: '{list} — 印刷レイアウトとエクスポートに表示',
}, model: {
  grandTotal: '総計',
  groupTotal: '{value} の合計',
  filterOn: '{caption} の {aggregation}',
}, aggFilter: {
  SUM: '合計',
  AVERAGE: '平均',
  COUNT: 'カウント',
  COUNT_DISTINCT: '一意の件数',
  MINIMUM: '最小',
  MAXIMUM: '最大',
}, formula: {
  formula: 'フォーミュラ',
  enter: '数式を入力してください。',
  invalid: '数式が無効です。',
  notChecked: '数式を確認できませんでした：{error}',
  checking: '確認中…',
  valid: '数式は有効です。',
  validUses: '数式は有効です。使用関数：{functions}。',
  validReads: '数式は有効です。参照フィールド：{fields}。',
  validUsesReads: '数式は有効です。使用関数：{functions}。参照フィールド：{fields}。',
  evaluating: '評価中…',
  evaluate: 'レポートの最初の行に対して評価',
  result: '結果：',
  empty: '（空）',
  rowUsed: '使用した行',
  noRow: 'レポートのデータが行を返さなかった（またはデータソースが Web 上で実行されない）ため、フィールドは空でした。',
  fields: 'フィールド',
  findField: 'フィールドを検索',
  noFieldMatches: '一致するフィールドはありません。',
  findFunction: '関数を検索',
  category: 'カテゴリ',
  allCategories: 'すべてのカテゴリ（{count}）',
  functions: 'ファンクション',
  insert: '挿入',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
