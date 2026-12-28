// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = {
  view: {
    subreport: '子报表：{name}',
    subreports: '{list} — 在打印布局和导出中显示',
  },
  model: {
    grandTotal: '总计',
    groupTotal: '{value} 总计',
    filterOn: '{caption}的{aggregation}',
  },
  aggFilter: {
    SUM: '总计',
    AVERAGE: '平均值',
    COUNT: '计数',
    COUNT_DISTINCT: '非重复计数',
    MINIMUM: '最小值',
    MAXIMUM: '最大值',
  },
  formula: {
    formula: '公式',
    enter: '请输入公式。',
    invalid: '公式无效。',
    notChecked: '无法检查公式：{error}',
    checking: '正在检查…',
    valid: '公式有效。',
    validUses: '公式有效；使用 {functions}。',
    validReads: '公式有效；读取 {fields}。',
    validUsesReads: '公式有效；使用 {functions}；读取 {fields}。',
    evaluating: '正在计算…',
    evaluate: '用报表的第一行计算',
    result: '结果：',
    empty: '（空）',
    rowUsed: '使用的行',
    noRow: '报表数据未返回任何行（或其数据源不在 Web 上运行），因此字段为空。',
    fields: '字段',
    findField: '查找字段',
    noFieldMatches: '没有匹配的字段。',
    findFunction: '查找函数',
    category: '类别',
    allCategories: '所有类别（{count}）',
    functions: '函数',
    insert: '插入',
  },
};

export const reviewed = false;
