/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = { chart: {
  selectArea: '選擇區域',
  lasso: '套索',
  selectRange: '選擇範圍',
  clearSelection: '清除選擇',
}, sparkline: '{count} 個值的趨勢', value: {
  yes: '是',
  no: '否',
}, file: {
  queryHidden: '此報表執行的查詢不向您顯示，因此無法在此儲存副本。請改用“檔案”中的“複製”。',
  saved: '已儲存 {name}',
  notKind: {
    analysis: '{path} 不是 Studio 分析',
    report: '{path} 不是 Studio 報表',
    dashboard: '{path} 不是 Studio 儀表板',
  },
  notFound: '未找到檔案：{path}',
  cannotOpen: '無法開啟 {path}',
  notStudioFile: '{path} 不是有效的 Studio 檔案',
  cannotStore: '伺服器尚不能儲存 Studio 檔案：{detail}',
  saveFailed: '儲存失敗（{status}）',
}, session: {
  expired: '您的 {product} 會話已過期。請重新登入。',
}, schedule: {
  failed: '計劃失敗（{status}）',
  exportFailed: '匯出失敗（{status}）',
}, 
  date: {
    choose: '選擇日期',
    previousMonth: '上個月',
    nextMonth: '下個月',
    month: '月',
    year: '年',
    clear: '清除',
    today: '今天',
  },
};

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
