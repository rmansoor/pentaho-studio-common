/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = { chartTypes: {
  table: '資料透視表',
  column: '柱形圖',
  stackedColumn: '堆積柱形圖',
  pctColumn: '百分比堆積柱形圖',
  bar: '條形圖',
  stackedBar: '堆積條形圖',
  pctBar: '百分比堆積條形圖',
  combo: '柱線組合圖',
  waterfall: '瀑布圖',
  line: '折線圖',
  area: '面積圖',
  stackedArea: '堆積面積圖',
  radar: '雷達圖',
  pie: '餅圖',
  donut: '圓環圖',
  treemap: '樹狀圖',
  sunburst: '旭日圖',
  funnel: '漏斗圖',
  scatter: '散點圖',
  bubble: '氣泡圖',
  heatmap: '熱力網格',
  boxplot: '箱線圖',
  geomap: '地圖（國家/地區）',
  regionmap: '地圖（某國的地區）',
  pointmap: '地圖（按緯度和經度的點）',
  usmap: '地圖（美國各州）',
  gauge: '儀表盤',
  kpi: 'KPI 卡片',
}, chartGroups: {
  Table: '表格',
  'Bar & column': '條形圖和柱形圖',
  'Line & area': '折線圖和麵積圖',
  'Part-to-whole': '部分與整體',
  Relationship: '關係',
  Other: '其他',
}, summary: {
  NONE: '無',
  SUM: '求和',
  AVERAGE: '平均值',
  COUNT: '計數',
  COUNT_DISTINCT: '非重複計數',
  MINIMUM: '最小值',
  MAXIMUM: '最大值',
}, aggregation: {
  NONE: '無（明細行）',
  SUM: '求和',
  AVERAGE: '平均值',
  COUNT: '計數',
  COUNT_DISTINCT: '非重複計數',
  MINIMUM: '最小值',
  MAXIMUM: '最大值',
}, operators: {
  EQUAL: '等於',
  NOT_EQUAL: '不等於',
  IN: '屬於',
  NOT_IN: '不屬於',
  GT: '大於',
  GTE: '至少',
  LT: '小於',
  LTE: '至多',
  BETWEEN: '介於',
  CONTAINS: '包含',
  NOT_CONTAINS: '不包含',
  BEGINS_WITH: '開頭是',
  ENDS_WITH: '結尾是',
  IS_NULL: '為空',
  NOT_NULL: '不為空',
}, filter: {
  described: '{caption} {op} {values}',
  describedEmpty: '{caption} {op}',
  any: '（任意）',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
