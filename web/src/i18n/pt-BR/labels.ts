/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = { chartTypes: {
  table: 'Tabela dinâmica',
  column: 'Colunas',
  stackedColumn: 'Colunas empilhadas',
  pctColumn: 'Colunas 100% empilhadas',
  bar: 'Barras',
  stackedBar: 'Barras empilhadas',
  pctBar: 'Barras 100% empilhadas',
  combo: 'Combinado de colunas e linhas',
  waterfall: 'Cascata',
  line: 'Linhas',
  area: 'Área',
  stackedArea: 'Área empilhada',
  radar: 'Radar',
  pie: 'Pizza',
  donut: 'Rosca',
  treemap: 'Mapa de árvore',
  sunburst: 'Explosão solar',
  funnel: 'Funil',
  scatter: 'Dispersão',
  bubble: 'Bolhas',
  heatmap: 'Grade de calor',
  boxplot: 'Diagrama de caixa',
  geomap: 'Mapa geográfico (países)',
  regionmap: 'Mapa geográfico (regiões de um país)',
  pointmap: 'Mapa geográfico (pontos por latitude e longitude)',
  usmap: 'Mapa geográfico (estados dos EUA)',
  gauge: 'Medidor',
  kpi: 'Blocos de KPI',
}, chartGroups: {
  Table: 'Tabela',
  'Bar & column': 'Barras e colunas',
  'Line & area': 'Linhas e áreas',
  'Part-to-whole': 'Parte do todo',
  Relationship: 'Relação',
  Other: 'Outros',
}, summary: {
  NONE: 'Nenhum',
  SUM: 'Soma',
  AVERAGE: 'Média',
  COUNT: 'Contagem',
  COUNT_DISTINCT: 'Contagem distinta',
  MINIMUM: 'Mínimo',
  MAXIMUM: 'Máximo',
}, aggregation: {
  NONE: 'Nenhuma (linhas de detalhe)',
  SUM: 'Soma',
  AVERAGE: 'Média',
  COUNT: 'Contagem',
  COUNT_DISTINCT: 'Contagem distinta',
  MINIMUM: 'Mínimo',
  MAXIMUM: 'Máximo',
}, operators: {
  EQUAL: 'é igual a',
  NOT_EQUAL: 'é diferente de',
  IN: 'é um de',
  NOT_IN: 'não é um de',
  GT: 'maior que',
  GTE: 'no mínimo',
  LT: 'menor que',
  LTE: 'no máximo',
  BETWEEN: 'entre',
  CONTAINS: 'contém',
  NOT_CONTAINS: 'não contém',
  BEGINS_WITH: 'começa com',
  ENDS_WITH: 'termina com',
  IS_NULL: 'está vazio',
  NOT_NULL: 'não está vazio',
}, filter: {
  described: '{caption} {op} {values}',
  describedEmpty: '{caption} {op}',
  any: '(qualquer)',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
