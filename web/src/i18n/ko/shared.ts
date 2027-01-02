/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = { chart: {
  selectArea: '영역 선택',
  lasso: '올가미',
  selectRange: '범위 선택',
  clearSelection: '선택 해제',
}, sparkline: '값 {count}개의 추세', value: {
  yes: '예',
  no: '아니요',
}, file: {
  queryHidden: '이 보고서는 사용자에게 표시되지 않는 쿼리를 실행하므로 여기서 사본을 저장할 수 없습니다. 대신 파일에서 복사를 사용하세요.',
  saved: '{name} 저장됨',
  notKind: {
    analysis: '{path}은(는) Studio 분석이 아닙니다',
    report: '{path}은(는) Studio 보고서가 아닙니다',
    dashboard: '{path}은(는) Studio 대시보드가 아닙니다',
  },
  notFound: '파일을 찾을 수 없음: {path}',
  cannotOpen: '{path}을(를) 열 수 없습니다',
  notStudioFile: '{path}은(는) 올바른 Studio 파일이 아닙니다',
  cannotStore: '서버에서 아직 Studio 파일을 저장할 수 없습니다: {detail}',
  saveFailed: '저장 실패({status})',
}, session: {
  expired: '{product} 세션이 만료되었습니다. 다시 로그인하세요.',
}, schedule: {
  failed: '예약 실패({status})',
  exportFailed: '내보내기 실패({status})',
}, 
  date: {
    choose: '날짜 선택',
    previousMonth: '이전 달',
    nextMonth: '다음 달',
    month: '월',
    year: '연도',
    clear: '지우기',
    today: '오늘',
  },
};

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
