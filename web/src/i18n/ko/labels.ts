/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = { chartTypes: {
  table: '피벗 테이블',
  column: '세로 막대',
  stackedColumn: '누적 세로 막대',
  pctColumn: '100% 누적 세로 막대',
  bar: '가로 막대',
  stackedBar: '누적 가로 막대',
  pctBar: '100% 누적 가로 막대',
  combo: '세로 막대-꺾은선 혼합',
  waterfall: '폭포',
  line: '꺾은선',
  area: '영역',
  stackedArea: '누적 영역',
  radar: '방사형',
  pie: '원형',
  donut: '도넛',
  treemap: '트리맵',
  sunburst: '선버스트',
  funnel: '깔때기',
  scatter: '분산형',
  bubble: '거품형',
  heatmap: '히트 그리드',
  boxplot: '상자 그림',
  geomap: '지리 지도(국가)',
  regionmap: '지리 지도(국가 내 지역)',
  pointmap: '지리 지도(위도·경도 기준 점)',
  usmap: '지리 지도(미국 주)',
  gauge: '게이지',
  kpi: 'KPI 타일',
}, chartGroups: {
  Table: '테이블',
  'Bar & column': '가로 및 세로 막대',
  'Line & area': '꺾은선 및 영역',
  'Part-to-whole': '부분 대 전체',
  Relationship: '관계',
  Other: '기타',
}, summary: {
  NONE: '없음',
  SUM: '합계',
  AVERAGE: '평균',
  COUNT: '개수',
  COUNT_DISTINCT: '고유 개수',
  MINIMUM: '최솟값',
  MAXIMUM: '최댓값',
}, aggregation: {
  NONE: '없음(세부 행)',
  SUM: '합계',
  AVERAGE: '평균',
  COUNT: '개수',
  COUNT_DISTINCT: '고유 개수',
  MINIMUM: '최솟값',
  MAXIMUM: '최댓값',
}, operators: {
  EQUAL: '같음',
  NOT_EQUAL: '같지 않음',
  IN: '다음 중 하나',
  NOT_IN: '다음 중 어느 것도 아님',
  GT: '초과',
  GTE: '이상',
  LT: '미만',
  LTE: '이하',
  BETWEEN: '사이',
  CONTAINS: '포함',
  NOT_CONTAINS: '포함하지 않음',
  BEGINS_WITH: '다음으로 시작',
  ENDS_WITH: '다음으로 끝남',
  IS_NULL: '비어 있음',
  NOT_NULL: '비어 있지 않음',
}, filter: {
  described: '{caption} {op} {values}',
  describedEmpty: '{caption} {op}',
  any: '(모두)',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
