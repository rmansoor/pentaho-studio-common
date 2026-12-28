// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = {
  chartTypes: {
    table: 'Tabla dinámica',
    column: 'Columnas',
    stackedColumn: 'Columnas apiladas',
    pctColumn: 'Columnas apiladas al 100 %',
    bar: 'Barras',
    stackedBar: 'Barras apiladas',
    pctBar: 'Barras apiladas al 100 %',
    combo: 'Columnas y línea',
    waterfall: 'Cascada',
    line: 'Líneas',
    area: 'Áreas',
    stackedArea: 'Áreas apiladas',
    radar: 'Radial',
    pie: 'Circular',
    donut: 'Anillo',
    treemap: 'Mapa de árbol',
    sunburst: 'Proyección solar',
    funnel: 'Embudo',
    scatter: 'Dispersión',
    bubble: 'Burbujas',
    heatmap: 'Mapa de calor',
    boxplot: 'Diagrama de caja',
    geomap: 'Mapa (países)',
    regionmap: 'Mapa (regiones de un país)',
    pointmap: 'Mapa (puntos por latitud y longitud)',
    usmap: 'Mapa (estados de EE. UU.)',
    gauge: 'Indicador',
    kpi: 'Mosaicos de KPI',
  },
  chartGroups: {
    Table: 'Tabla',
    'Bar & column': 'Barras y columnas',
    'Line & area': 'Líneas y áreas',
    'Part-to-whole': 'Partes de un todo',
    Relationship: 'Relación',
    Other: 'Otros',
  },
  summary: {
    NONE: 'Ninguno',
    SUM: 'Suma',
    AVERAGE: 'Promedio',
    COUNT: 'Recuento',
    COUNT_DISTINCT: 'Recuento único',
    MINIMUM: 'Mínimo',
    MAXIMUM: 'Máximo',
  },
  aggregation: {
    NONE: 'Ninguna (filas de detalle)',
    SUM: 'Suma',
    AVERAGE: 'Promedio',
    COUNT: 'Recuento',
    COUNT_DISTINCT: 'Recuento único',
    MINIMUM: 'Mínimo',
    MAXIMUM: 'Máximo',
  },
  operators: {
    EQUAL: 'es igual a',
    NOT_EQUAL: 'no es igual a',
    IN: 'es uno de',
    NOT_IN: 'no es uno de',
    GT: 'mayor que',
    GTE: 'al menos',
    LT: 'menor que',
    LTE: 'como máximo',
    BETWEEN: 'entre',
    CONTAINS: 'contiene',
    NOT_CONTAINS: 'no contiene',
    BEGINS_WITH: 'empieza por',
    ENDS_WITH: 'termina en',
    IS_NULL: 'está vacío',
    NOT_NULL: 'no está vacío',
  },
  filter: {
    described: '{caption} {op} {values}',
    describedEmpty: '{caption} {op}',
    any: '(cualquiera)',
  },
};

export const reviewed = false;
