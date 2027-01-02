/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../analysis';

export const analysis: Shape<typeof en> = { fieldList: {
  fields: 'フィールド',
  measures: 'メジャー',
  find: 'フィールドを検索',
  dragTitle: 'レイアウトにドラッグするか、ダブルクリックして追加',
  actions: 'フィールドの操作',
  addToRows: '行に追加',
  addToColumns: '列に追加',
  filter: 'フィルター…',
  addToMeasures: 'メジャーに追加',
  help: 'フィールドをレイアウトにドラッグするか、ダブルクリックして追加します。その他の操作は ⋯ から行えます。',
}, layout: {
  rows: '行',
  xAxis: 'X 軸（行）',
  columns: 'カラム',
  series: '系列（列）',
  measures: 'メジャー',
  filters: 'フィルター',
  dropLevels: 'ここにレベルをドロップ',
  dropMeasures: 'ここにメジャーをドロップ',
  dropFilter: 'レベルをドロップしてフィルター',
  options: '{label} のオプション',
  remove: '{label} を削除',
}, view: {
  trend: 'トレンド',
  total: '合計',
  loadingMap: 'マップを読み込み中…',
}, totals: {
  unavailable: '一部の合計が空欄です：これらのフィルターではキューブが算出できません。',
  error: '一部の合計が空欄です：算出中にキューブがエラーを報告しました。',
  cut: '一部の合計が空欄です：結果が大きすぎます。',
  failed: '一部の合計を読み込めなかったため空欄です：{error}',
}, totalType: {
  AGG: '合計',
  SUM: '合計',
  AVG: '平均',
  MIN: '最小',
  MAX: '最大',
}, pivot: {
  total: '合計',
  subtotal: '{caption} の合計',
  measureTotal: '{measure} の合計',
  grand: {
    AGG: '総計',
    SUM: '総合計',
    AVG: '全体平均',
    MIN: '全体最小',
    MAX: '全体最大',
  },
}, shown: {
  AGG: '合計',
  SUM: '表示行の合計',
  AVG: '表示行の平均',
  MIN: '表示行の最小値',
  MAX: '表示行の最大値',
}, noRowsAbove: 'この小計の上に行がありません', describe: {
  chart: '{type}：{title}。',
  empty: 'データがありません。',
  values: '{measure} の {count, plural, one {# 個の値} other {# 個の値}}。',
  range: '最大：{top}、{topValue}。最小：{bottom}、{bottomValue}。',
  trend: '{first}、{firstValue} から {last}、{lastValue} まで。',
  one: '{label}：{value}。',
  series: '{count} 系列：{names}。',
}, filter: {
  is: '{caption} が {values}',
  isNot: '{caption} が {values} ではない',
  contains: '{caption} に「{text}」を含む',
  excludes: '{caption} に「{text}」を含まない',
  top: '{measure} による上位 {count} の {caption}',
  bottom: '{measure} による下位 {count} の {caption}',
  last: '最後の {count} {caption}',
  first: '最初の {count} {caption}',
  relative: '{caption}：過去 {count}',
  relativeAsOf: '{caption}：{date} 時点の過去 {count}',
  relativeBeforeCurrent: '{caption}：現在より前の過去 {count}',
  relativeBeforeCurrentAsOf: '{caption}：{date} 時点の現在より前の過去 {count}',
  measure: '{caption}（{measure} {op} {value}）',
  measureBetween: '{caption}（{measure} が {from} から {to} の範囲）',
}, conditional: {
  none: 'なし',
  'scale-gyr': 'カラースケール：緑–黄–赤',
  'scale-ryg': 'カラースケール：赤–黄–緑',
  'scale-byr': 'カラースケール：青–黄–赤',
  'scale-ryb': 'カラースケール：赤–黄–青',
  'bar-red': 'データバー：赤',
  'bar-green': 'データバー：緑',
  'bar-blue': 'データバー：青',
  'arrow-gr': 'トレンド矢印：上昇は緑 / 下降は赤',
  'arrow-rg': 'トレンド矢印：上昇は赤 / 下降は緑',
}, chart: {
  chooseCountry: '地域マップの国を選択してください。',
  needsLatLong: 'ポイントマップには 2 つのメジャー（緯度、経度の順）が必要です（3 つ目でポイントのサイズを指定）。',
  forecastStep: '+{n}',
  forecastOf: '{name} の予測',
  forecastLow: '下限',
  forecastBand: 'バンド',
  needsSumsHint: '合計またはカウントが必要',
  waterfallSums: 'ウォーターフォールチャートはバーを合計まで積み上げますが、{what} は合計できません。別のチャートの種類か、単純な合計またはカウントのメジャーを選択してください。',
  stackedSums: '100% 積み上げチャートは各部分を合計に対する割合で表示しますが、{what} は合計できません。別のチャートの種類か、単純な合計またはカウントのメジャーを選択してください。',
  and: '{list} と {last}',
  all: 'すべて',
  total: '合計',
  increase: '増加',
  decrease: '減少',
  notOnMap: 'マップ上にないもの：{names}',
  topOfTotal: '合計の上位 {label}',
}, build: {
  noMeasure: 'メジャーを 1 つ以上追加してください',
  notNumber: 'フィルター値は数値である必要があります',
  noFormula: '計算メジャー「{name}」に数式がありません',
  trendNotSet: 'トレンドメジャー「{name}」が設定されていません',
  badParameter: '無効なパラメーター名 {name}',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
