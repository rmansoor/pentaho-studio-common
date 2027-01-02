/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = { view: {
  subreport: '하위 보고서: {name}',
  subreports: '{list} — 인쇄 레이아웃과 내보내기에 표시',
}, model: {
  grandTotal: '총합계',
  groupTotal: '{value} 합계',
  filterOn: '{caption}의 {aggregation}',
}, aggFilter: {
  SUM: '합계',
  AVERAGE: '평균',
  COUNT: '개수',
  COUNT_DISTINCT: '고유 개수',
  MINIMUM: '최솟값',
  MAXIMUM: '최댓값',
}, formula: {
  formula: '수식',
  enter: '수식을 입력하세요.',
  invalid: '수식이 올바르지 않습니다.',
  notChecked: '수식을 확인할 수 없습니다: {error}',
  checking: '확인하는 중…',
  valid: '수식이 올바릅니다.',
  validUses: '수식이 올바릅니다. 사용 함수: {functions}.',
  validReads: '수식이 올바릅니다. 읽는 필드: {fields}.',
  validUsesReads: '수식이 올바릅니다. 사용 함수: {functions}. 읽는 필드: {fields}.',
  evaluating: '계산하는 중…',
  evaluate: '보고서의 첫 번째 행으로 계산',
  result: '결과:',
  empty: '(비어 있음)',
  rowUsed: '사용한 행',
  noRow: '보고서 데이터에서 반환된 행이 없거나 데이터 원본이 웹에서 실행되지 않아 필드가 비어 있었습니다.',
  fields: '필드',
  findField: '필드 찾기',
  noFieldMatches: '일치하는 필드가 없습니다.',
  findFunction: '함수 찾기',
  category: '범주',
  allCategories: '모든 범주({count})',
  functions: '함수',
  insert: '삽입',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
