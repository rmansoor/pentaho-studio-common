// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = {
  chartTypes: {
    table: '数据透视表',
    column: '柱形图',
    stackedColumn: '堆积柱形图',
    pctColumn: '百分比堆积柱形图',
    bar: '条形图',
    stackedBar: '堆积条形图',
    pctBar: '百分比堆积条形图',
    combo: '柱线组合图',
    waterfall: '瀑布图',
    line: '折线图',
    area: '面积图',
    stackedArea: '堆积面积图',
    radar: '雷达图',
    pie: '饼图',
    donut: '圆环图',
    treemap: '树状图',
    sunburst: '旭日图',
    funnel: '漏斗图',
    scatter: '散点图',
    bubble: '气泡图',
    heatmap: '热力网格',
    boxplot: '箱线图',
    geomap: '地图（国家/地区）',
    regionmap: '地图（某国的地区）',
    pointmap: '地图（按纬度和经度的点）',
    usmap: '地图（美国各州）',
    gauge: '仪表盘',
    kpi: 'KPI 卡片',
  },
  chartGroups: {
    Table: '表格',
    'Bar & column': '条形图和柱形图',
    'Line & area': '折线图和面积图',
    'Part-to-whole': '部分与整体',
    Relationship: '关系',
    Other: '其他',
  },
  summary: {
    NONE: '无',
    SUM: '求和',
    AVERAGE: '平均值',
    COUNT: '计数',
    COUNT_DISTINCT: '非重复计数',
    MINIMUM: '最小值',
    MAXIMUM: '最大值',
  },
  aggregation: {
    NONE: '无（明细行）',
    SUM: '求和',
    AVERAGE: '平均值',
    COUNT: '计数',
    COUNT_DISTINCT: '非重复计数',
    MINIMUM: '最小值',
    MAXIMUM: '最大值',
  },
  operators: {
    EQUAL: '等于',
    NOT_EQUAL: '不等于',
    IN: '属于',
    NOT_IN: '不属于',
    GT: '大于',
    GTE: '至少',
    LT: '小于',
    LTE: '至多',
    BETWEEN: '介于',
    CONTAINS: '包含',
    NOT_CONTAINS: '不包含',
    BEGINS_WITH: '开头是',
    ENDS_WITH: '结尾是',
    IS_NULL: '为空',
    NOT_NULL: '不为空',
  },
  filter: {
    described: '{caption} {op} {values}',
    describedEmpty: '{caption} {op}',
    any: '（任意）',
  },
};

export const reviewed = false;
