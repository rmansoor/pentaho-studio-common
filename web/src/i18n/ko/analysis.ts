/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../analysis';

export const analysis: Shape<typeof en> = { fieldList: {
  fields: '필드',
  measures: '측정값',
  find: '필드 찾기',
  dragTitle: '레이아웃으로 끌어 오거나 두 번 클릭하여 추가',
  actions: '필드 작업',
  addToRows: '행에 추가',
  addToColumns: '열에 추가',
  filter: '필터…',
  addToMeasures: '측정값에 추가',
  help: '필드를 레이아웃으로 끌어 오거나 두 번 클릭하여 추가합니다. 추가 작업은 ⋯를 사용하세요.',
}, layout: {
  rows: '행',
  xAxis: 'X축(행)',
  columns: '열',
  series: '계열(열)',
  measures: '측정값',
  filters: '필터',
  dropLevels: '여기에 수준 놓기',
  dropMeasures: '여기에 측정값 놓기',
  dropFilter: '필터링할 수준을 놓으세요',
  options: '{label} 옵션',
  remove: '{label} 제거',
}, view: {
  trend: '추세',
  total: '합계',
  loadingMap: '지도 로드 중…',
}, totals: {
  unavailable: '일부 합계가 비어 있습니다. 이 필터로는 큐브가 합계를 계산할 수 없습니다.',
  error: '일부 합계가 비어 있습니다. 계산하는 중 큐브에서 오류를 보고했습니다.',
  cut: '일부 합계가 비어 있습니다. 결과가 너무 큽니다.',
  failed: '일부 합계를 로드할 수 없어 비어 있습니다: {error}',
}, totalType: {
  AGG: '합계',
  SUM: '합',
  AVG: '평균',
  MIN: '최소',
  MAX: '최대',
}, pivot: {
  total: '합계',
  subtotal: '{caption} 합계',
  measureTotal: '{measure} 합계',
  grand: {
    AGG: '총합계',
    SUM: '전체 합',
    AVG: '전체 평균',
    MIN: '전체 최소',
    MAX: '전체 최대',
  },
}, shown: {
  AGG: '합계',
  SUM: '표시된 행의 합',
  AVG: '표시된 행의 평균',
  MIN: '표시된 행 중 최솟값',
  MAX: '표시된 행 중 최댓값',
}, noRowsAbove: '이 소계 위에는 행이 없습니다', describe: {
  chart: '{type}: {title}.',
  empty: '데이터가 없습니다.',
  values: '{measure}의 {count, plural, one {값 #개} other {값 #개}}.',
  range: '최고: {top}, {topValue}. 최저: {bottom}, {bottomValue}.',
  trend: '{first}, {firstValue}부터 {last}, {lastValue}까지.',
  one: '{label}: {value}.',
  series: '계열 {count}개: {names}.',
}, filter: {
  is: '{caption}이(가) {values}임',
  isNot: '{caption}이(가) {values}이(가) 아님',
  contains: '{caption}에 “{text}” 포함',
  excludes: '{caption}에서 “{text}” 제외',
  top: '{measure} 기준 상위 {count}개 {caption}',
  bottom: '{measure} 기준 하위 {count}개 {caption}',
  last: '마지막 {count}개 {caption}',
  first: '처음 {count}개 {caption}',
  relative: '{caption}: 최근 {count}',
  relativeAsOf: '{caption}: {date} 기준 최근 {count}',
  relativeBeforeCurrent: '{caption}: 현재 이전 최근 {count}',
  relativeBeforeCurrentAsOf: '{caption}: {date} 기준 현재 이전 최근 {count}',
  measure: '{caption}: {measure} {op} {value}',
  measureBetween: '{caption}: {measure} 값이 {from}~{to}',
}, conditional: {
  none: '없음',
  'scale-gyr': '색조: 녹색–노란색–빨간색',
  'scale-ryg': '색조: 빨간색–노란색–녹색',
  'scale-byr': '색조: 파란색–노란색–빨간색',
  'scale-ryb': '색조: 빨간색–노란색–파란색',
  'bar-red': '데이터 막대: 빨간색',
  'bar-green': '데이터 막대: 녹색',
  'bar-blue': '데이터 막대: 파란색',
  'arrow-gr': '추세 화살표: 녹색 상승 / 빨간색 하락',
  'arrow-rg': '추세 화살표: 빨간색 상승 / 녹색 하락',
}, chart: {
  chooseCountry: '지역 지도에 표시할 국가를 선택하세요.',
  needsLatLong: '점 지도에는 측정값 두 개가 필요합니다. 위도, 경도 순서입니다(세 번째 측정값은 점 크기를 정합니다).',
  forecastStep: '+{n}',
  forecastOf: '{name} 예측',
  forecastLow: '하한',
  forecastBand: '구간',
  needsSumsHint: '합계 또는 개수 필요',
  waterfallSums: '폭포 차트는 막대를 더해 합계를 만드는데, {what}은(는) 더할 수 없습니다. 다른 차트 유형을 선택하거나 단순 합계 또는 개수인 측정값을 선택하세요.',
  stackedSums: '100% 누적 차트는 각 부분을 합계에 대한 비율로 표시하는데, {what}은(는) 더할 수 없습니다. 다른 차트 유형을 선택하거나 단순 합계 또는 개수인 측정값을 선택하세요.',
  and: '{list} 및 {last}',
  all: '전체',
  total: '합계',
  increase: '증가',
  decrease: '감소',
  notOnMap: '지도에 없음: {names}',
  topOfTotal: '전체 중 상위 {label}',
}, build: {
  noMeasure: '측정값을 하나 이상 추가하세요',
  notNumber: '필터 값은 숫자여야 합니다',
  noFormula: '계산 측정값 "{name}"에 수식이 없습니다',
  trendNotSet: '추세 측정값 "{name}"이(가) 구성되지 않았습니다',
  badParameter: '잘못된 매개변수 이름 {name}',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
