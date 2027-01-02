/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = { chart: {
  selectArea: '範囲を選択',
  lasso: '投げ縄',
  selectRange: '範囲を選択',
  clearSelection: '選択を解除',
}, sparkline: '{count} 個の値の推移', value: {
  yes: 'はい',
  no: 'いいえ',
}, file: {
  queryHidden: 'このレポートは表示されないクエリを実行するため、ここにコピーを保存できません。代わりに「ファイル」の「コピー」を使用してください。',
  saved: '{name} を保存しました',
  notKind: {
    analysis: '{path} は Studio のアナリシスではありません',
    report: '{path} は Studio のレポートではありません',
    dashboard: '{path} は Studio のダッシュボードではありません',
  },
  notFound: 'ファイルが見つかりません: {path}',
  cannotOpen: '{path} を開けませんでした',
  notStudioFile: '{path} は有効な Studio ファイルではありません',
  cannotStore: 'サーバーはまだ Studio ファイルを保存できません: {detail}',
  saveFailed: '保存に失敗しました({status})',
}, session: {
  expired: '{product} のセッションの有効期限が切れました。もう一度サインインしてください。',
}, schedule: {
  failed: 'スケジュールの設定に失敗しました({status})',
  exportFailed: 'エクスポートに失敗しました({status})',
}, 
  date: {
    choose: '日付を選択',
    previousMonth: '前の月',
    nextMonth: '次の月',
    month: '月',
    year: '年',
    clear: 'クリア',
    today: '今日',
  },
};

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
