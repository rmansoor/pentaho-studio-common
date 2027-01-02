// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = {
  chart: {
    selectArea: '选择区域',
    lasso: '套索',
    selectRange: '选择范围',
    clearSelection: '清除选择',
  },
  sparkline: '{count} 个值的趋势',
  value: { yes: '是', no: '否' },
  file: {
    queryHidden: '此报表运行的查询不向您显示，因此无法在此保存副本。请改用“文件”中的“复制”。',
    saved: '已保存 {name}',
    notKind: {
      analysis: '{path} 不是 Studio 分析',
      report: '{path} 不是 Studio 报表',
      dashboard: '{path} 不是 Studio 仪表板',
    },
    notFound: '未找到文件：{path}',
    cannotOpen: '无法打开 {path}',
    notStudioFile: '{path} 不是有效的 Studio 文件',
    cannotStore: '服务器尚不能存储 Studio 文件：{detail}',
    saveFailed: '保存失败（{status}）',
  },
  session: {
    expired: '您的 {product} 会话已过期。请重新登录。',
  },
  schedule: {
    failed: '计划失败（{status}）',
    exportFailed: '导出失败（{status}）',
  },
  date: {
    choose: '选择日期',
    previousMonth: '上个月',
    nextMonth: '下个月',
    month: '月',
    year: '年',
    clear: '清除',
    today: '今天',
  },
};

export const reviewed = false;
