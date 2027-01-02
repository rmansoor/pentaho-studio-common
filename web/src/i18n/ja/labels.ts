/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = { chartTypes: {
  table: 'ピボットテーブル',
  column: 'カラム',
  stackedColumn: '積み上げ縦棒',
  pctColumn: '100% 積み上げ縦棒',
  bar: '横棒',
  stackedBar: '積み上げ横棒',
  pctBar: '100% 積み上げ横棒',
  combo: '縦棒・折れ線の複合',
  waterfall: 'ウォーターフォール',
  line: '折れ線',
  area: '面',
  stackedArea: '積み上げ面',
  radar: 'レーダー',
  pie: '円',
  donut: 'ドーナツ',
  treemap: 'ツリーマップ',
  sunburst: 'サンバースト',
  funnel: 'じょうご',
  scatter: '散布図',
  bubble: 'バブル',
  heatmap: 'ヒートグリッド',
  boxplot: '箱ひげ図',
  geomap: '地理マップ（国）',
  regionmap: '地理マップ（国内の地域）',
  pointmap: '地理マップ（緯度・経度によるポイント）',
  usmap: '地理マップ（米国の州）',
  gauge: 'ゲージ',
  kpi: 'KPI タイル',
}, chartGroups: {
  Table: 'テーブル',
  'Bar & column': '横棒・縦棒',
  'Line & area': '折れ線・面',
  'Part-to-whole': '構成比',
  Relationship: '相関',
  Other: 'その他',
}, summary: {
  NONE: 'なし',
  SUM: '合計',
  AVERAGE: '平均',
  COUNT: 'カウント',
  COUNT_DISTINCT: '一意の件数',
  MINIMUM: '最小',
  MAXIMUM: '最大',
}, aggregation: {
  NONE: 'なし（明細行）',
  SUM: '合計',
  AVERAGE: '平均',
  COUNT: 'カウント',
  COUNT_DISTINCT: '一意の件数',
  MINIMUM: '最小',
  MAXIMUM: '最大',
}, operators: {
  EQUAL: '等しい',
  NOT_EQUAL: '等しくない',
  IN: '次のいずれか',
  NOT_IN: '次のいずれでもない',
  GT: 'より大きい',
  GTE: '以上',
  LT: 'より小さい',
  LTE: '以下',
  BETWEEN: '範囲内',
  CONTAINS: '含む',
  NOT_CONTAINS: '含まない',
  BEGINS_WITH: 'で始まる',
  ENDS_WITH: 'で終わる',
  IS_NULL: '空である',
  NOT_NULL: '空でない',
}, filter: {
  described: '{caption} {op} {values}',
  describedEmpty: '{caption} {op}',
  any: '（任意）',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
