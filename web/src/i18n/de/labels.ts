// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = {
  chartTypes: {
    table: 'Pivot-Tabelle',
    column: 'Säulen',
    stackedColumn: 'Gestapelte Säulen',
    pctColumn: 'Säulen gestapelt 100 %',
    bar: 'Balken',
    stackedBar: 'Gestapelte Balken',
    pctBar: 'Balken gestapelt 100 %',
    combo: 'Säulen und Linie',
    waterfall: 'Wasserfall',
    line: 'Linie',
    area: 'Fläche',
    stackedArea: 'Gestapelte Fläche',
    radar: 'Netz',
    pie: 'Kreis',
    donut: 'Ring',
    treemap: 'Treemap',
    sunburst: 'Sunburst',
    funnel: 'Trichter',
    scatter: 'Punkte',
    bubble: 'Blasen',
    heatmap: 'Heatmap',
    boxplot: 'Boxplot',
    geomap: 'Karte (Länder)',
    regionmap: 'Karte (Regionen eines Landes)',
    pointmap: 'Karte (Punkte nach Breiten- und Längengrad)',
    usmap: 'Karte (US-Bundesstaaten)',
    gauge: 'Tacho',
    kpi: 'KPI-Kacheln',
  },
  chartGroups: {
    Table: 'Tabelle',
    'Bar & column': 'Balken und Säulen',
    'Line & area': 'Linie und Fläche',
    'Part-to-whole': 'Anteile',
    Relationship: 'Zusammenhang',
    Other: 'Weitere',
  },
  summary: {
    NONE: 'Keine',
    SUM: 'Summe',
    AVERAGE: 'Durchschnitt',
    COUNT: 'Anzahl',
    COUNT_DISTINCT: 'Anzahl eindeutig',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  aggregation: {
    NONE: 'Keine (Detailzeilen)',
    SUM: 'Summe',
    AVERAGE: 'Durchschnitt',
    COUNT: 'Anzahl',
    COUNT_DISTINCT: 'Anzahl eindeutig',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  operators: {
    EQUAL: 'ist gleich',
    NOT_EQUAL: 'ist ungleich',
    IN: 'ist einer von',
    NOT_IN: 'ist keiner von',
    GT: 'größer als',
    GTE: 'mindestens',
    LT: 'kleiner als',
    LTE: 'höchstens',
    BETWEEN: 'zwischen',
    CONTAINS: 'enthält',
    NOT_CONTAINS: 'enthält nicht',
    BEGINS_WITH: 'beginnt mit',
    ENDS_WITH: 'endet mit',
    IS_NULL: 'ist leer',
    NOT_NULL: 'ist nicht leer',
  },
  filter: {
    described: '{caption} {op} {values}',
    describedEmpty: '{caption} {op}',
    any: '(beliebig)',
  },
};

export const reviewed = false;
