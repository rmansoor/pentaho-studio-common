/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../analysis';

export const analysis: Shape<typeof en> = { fieldList: {
  fields: '欄位',
  measures: '度量',
  find: '查詢欄位',
  dragTitle: '拖到佈局中，或雙擊新增',
  actions: '欄位操作',
  addToRows: '新增到行',
  addToColumns: '新增到列',
  filter: '篩選…',
  addToMeasures: '新增到度量',
  help: '將欄位拖到佈局中、雙擊新增，或使用 ⋯ 檢視更多操作。',
}, layout: {
  rows: '行',
  xAxis: 'X 軸（行）',
  columns: '列',
  series: '系列（列）',
  measures: '度量',
  filters: '篩選器',
  dropLevels: '將級別拖放到此處',
  dropMeasures: '將度量拖放到此處',
  dropFilter: '拖放級別以進行篩選',
  options: '{label} 選項',
  remove: '移除 {label}',
}, view: {
  trend: '趨勢',
  total: '總計',
  loadingMap: '正在載入地圖…',
}, totals: {
  unavailable: '部分總計為空：使用這些篩選器時，多維資料集無法計算它們。',
  error: '部分總計為空：多維資料集在計算時報告了錯誤。',
  cut: '部分總計為空：結果過大。',
  failed: '部分總計無法載入，顯示為空：{error}',
}, totalType: {
  AGG: '總計',
  SUM: '求和',
  AVG: '平均值',
  MIN: '最小值',
  MAX: '最大值',
}, pivot: {
  total: '總計',
  subtotal: '{caption} 總計',
  measureTotal: '{measure} 總計',
  grand: {
    AGG: '總計',
    SUM: '總和',
    AVG: '總平均值',
    MIN: '總最小值',
    MAX: '總最大值',
  },
}, shown: {
  AGG: '總計',
  SUM: '所顯示行的總和',
  AVG: '所顯示行的平均值',
  MIN: '所顯示行中的最小值',
  MAX: '所顯示行中的最大值',
}, noRowsAbove: '此小計上方沒有行', describe: {
  chart: '{type}：{title}。',
  empty: '沒有資料。',
  values: '{measure} 的 {count, plural, other {# 個值}}。',
  range: '最高：{top}，{topValue}。最低：{bottom}，{bottomValue}。',
  trend: '從 {first}（{firstValue}）到 {last}（{lastValue}）。',
  one: '{label}：{value}。',
  series: '{count} 個系列：{names}。',
}, filter: {
  is: '{caption} 為 {values}',
  isNot: '{caption} 不為 {values}',
  contains: '{caption} 包含“{text}”',
  excludes: '{caption} 不包含“{text}”',
  top: '按 {measure} 排名前 {count} 的 {caption}',
  bottom: '按 {measure} 排名後 {count} 的 {caption}',
  last: '最後 {count} 個 {caption}',
  first: '最前 {count} 個 {caption}',
  relative: '{caption}：最近 {count} 個',
  relativeAsOf: '{caption}：截至 {date} 的最近 {count} 個',
  relativeBeforeCurrent: '{caption}：當前之前的最近 {count} 個',
  relativeBeforeCurrentAsOf: '{caption}：截至 {date}、當前之前的最近 {count} 個',
  measure: '{caption}，其中 {measure} {op} {value}',
  measureBetween: '{caption}，其中 {measure} 介於 {from} 和 {to} 之間',
}, conditional: {
  none: '無',
  'scale-gyr': '色階：綠–黃–紅',
  'scale-ryg': '色階：紅–黃–綠',
  'scale-byr': '色階：藍–黃–紅',
  'scale-ryb': '色階：紅–黃–藍',
  'bar-red': '資料條：紅色',
  'bar-green': '資料條：綠色',
  'bar-blue': '資料條：藍色',
  'arrow-gr': '趨勢箭頭：綠色向上 / 紅色向下',
  'arrow-rg': '趨勢箭頭：紅色向上 / 綠色向下',
}, chart: {
  chooseCountry: '請為地區地圖選擇一個國家。',
  needsLatLong: '點地圖需要兩個度量：先緯度，再經度（第三個度量決定點的大小）。',
  forecastStep: '+{n}',
  forecastOf: '{name} 預測',
  forecastLow: '下限',
  forecastBand: '區間',
  needsSumsHint: '需要求和或計數',
  waterfallSums: '瀑布圖會將各條累加為總計，而 {what} 無法相加。請選擇其他圖表型別，或選擇簡單求和或計數的度量。',
  stackedSums: '百分比堆積圖將每部分顯示為總計的佔比，而 {what} 無法相加。請選擇其他圖表型別，或選擇簡單求和或計數的度量。',
  and: '{list} 和 {last}',
  all: '全部',
  total: '總計',
  increase: '增加',
  decrease: '減少',
  notOnMap: '不在地圖上：{names}',
  topOfTotal: '{label} 佔總計',
}, build: {
  noMeasure: '請至少新增一個度量',
  notNumber: '篩選值必須是數字',
  noFormula: '計算度量“{name}”沒有公式',
  trendNotSet: '趨勢度量“{name}”尚未配置',
  badParameter: '引數名稱無效：{name}',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
