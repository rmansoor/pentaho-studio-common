/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = { chartTypes: {
  table: 'Tabella pivot',
  column: 'Istogramma',
  stackedColumn: 'Istogramma in pila',
  pctColumn: 'Istogramma in pila 100%',
  bar: 'Barre',
  stackedBar: 'Barre in pila',
  pctBar: 'Barre in pila 100%',
  combo: 'Combinato istogramma-linea',
  waterfall: 'Cascata',
  line: 'Linee',
  area: 'Area',
  stackedArea: 'Area in pila',
  radar: 'Radar',
  pie: 'Torta',
  donut: 'Ciambella',
  treemap: 'Mappa ad albero',
  sunburst: 'Sunburst',
  funnel: 'Imbuto',
  scatter: 'Dispersione',
  bubble: 'Bolle',
  heatmap: 'Griglia termica',
  boxplot: 'Box plot',
  geomap: 'Mappa geografica (paesi)',
  regionmap: 'Mappa geografica (regioni di un paese)',
  pointmap: 'Mappa geografica (punti per latitudine e longitudine)',
  usmap: 'Mappa geografica (stati USA)',
  gauge: 'Tachimetro',
  kpi: 'Riquadri KPI',
}, chartGroups: {
  Table: 'Tabella',
  'Bar & column': 'Barre e istogrammi',
  'Line & area': 'Linee e aree',
  'Part-to-whole': 'Parti del totale',
  Relationship: 'Relazione',
  Other: 'Altro',
}, summary: {
  NONE: 'Nessuno',
  SUM: 'Somma',
  AVERAGE: 'Media',
  COUNT: 'Conteggio',
  COUNT_DISTINCT: 'Conteggio distinti',
  MINIMUM: 'Minimo',
  MAXIMUM: 'Massimo',
}, aggregation: {
  NONE: 'Nessuno (righe di dettaglio)',
  SUM: 'Somma',
  AVERAGE: 'Media',
  COUNT: 'Conteggio',
  COUNT_DISTINCT: 'Conteggio distinti',
  MINIMUM: 'Minimo',
  MAXIMUM: 'Massimo',
}, operators: {
  EQUAL: 'è uguale a',
  NOT_EQUAL: 'è diverso da',
  IN: 'è uno tra',
  NOT_IN: 'non è uno tra',
  GT: 'maggiore di',
  GTE: 'almeno',
  LT: 'minore di',
  LTE: 'al massimo',
  BETWEEN: 'compreso tra',
  CONTAINS: 'contiene',
  NOT_CONTAINS: 'non contiene',
  BEGINS_WITH: 'inizia con',
  ENDS_WITH: 'finisce con',
  IS_NULL: 'è vuoto',
  NOT_NULL: 'non è vuoto',
}, filter: {
  described: '{caption} {op} {values}',
  describedEmpty: '{caption} {op}',
  any: '(qualsiasi)',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
