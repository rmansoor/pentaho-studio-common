/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = {
  chartTypes: {
    table: 'Tableau croisé',
    column: 'Histogramme',
    stackedColumn: 'Histogramme empilé',
    pctColumn: 'Histogramme empilé 100 %',
    bar: 'Barres',
    stackedBar: 'Barres empilées',
    pctBar: 'Barres empilées 100 %',
    combo: 'Histogramme et courbe',
    waterfall: 'Cascade',
    line: 'Courbe',
    area: 'Aires',
    stackedArea: 'Aires empilées',
    radar: 'Radar',
    pie: 'Secteurs',
    donut: 'Anneau',
    treemap: 'Compartimentage',
    sunburst: 'Rayons de soleil',
    funnel: 'Entonnoir',
    scatter: 'Nuage de points',
    bubble: 'Bulles',
    heatmap: 'Carte de chaleur',
    boxplot: 'Boîte à moustaches',
    geomap: 'Carte (pays)',
    regionmap: 'Carte (régions d’un pays)',
    pointmap: 'Carte (points par latitude et longitude)',
    usmap: 'Carte (États des É.-U.)',
    gauge: 'Jauge',
    kpi: 'Tuiles KPI',
  },
  chartGroups: {
    Table: 'Tableau',
    'Bar & column': 'Barres et histogrammes',
    'Line & area': 'Courbes et aires',
    'Part-to-whole': 'Parts d’un tout',
    Relationship: 'Relation',
    Other: 'Autres',
  },
  summary: {
    NONE: 'Aucun',
    SUM: 'Somme',
    AVERAGE: 'Moyenne',
    COUNT: 'Nombre',
    COUNT_DISTINCT: 'Nombre distinct',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  aggregation: {
    NONE: 'Aucune (lignes de détail)',
    SUM: 'Somme',
    AVERAGE: 'Moyenne',
    COUNT: 'Nombre',
    COUNT_DISTINCT: 'Nombre distinct',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  operators: {
    EQUAL: 'est égal à',
    NOT_EQUAL: 'est différent de',
    IN: 'est l’un de',
    NOT_IN: 'n’est aucun de',
    GT: 'supérieur à',
    GTE: 'au moins',
    LT: 'inférieur à',
    LTE: 'au plus',
    BETWEEN: 'entre',
    CONTAINS: 'contient',
    NOT_CONTAINS: 'ne contient pas',
    BEGINS_WITH: 'commence par',
    ENDS_WITH: 'se termine par',
    IS_NULL: 'est vide',
    NOT_NULL: 'n’est pas vide',
  },
  filter: {
    described: '{caption} {op} {values}',
    describedEmpty: '{caption} {op}',
    any: '(tous)',
  },
};

export const reviewed = false;
