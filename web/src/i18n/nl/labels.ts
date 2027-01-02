/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../labels';

export const labels: Shape<typeof en> = { chartTypes: {
  table: 'Draaitabel',
  column: 'Kolom',
  stackedColumn: 'Gestapelde kolom',
  pctColumn: '100% gestapelde kolom',
  bar: 'Balk',
  stackedBar: 'Gestapelde balk',
  pctBar: '100% gestapelde balk',
  combo: 'Combinatie kolom-lijn',
  waterfall: 'Waterval',
  line: 'Lijn',
  area: 'Vlak',
  stackedArea: 'Gestapeld vlak',
  radar: 'Radar',
  pie: 'Cirkel',
  donut: 'Ring',
  treemap: 'Boomstructuurkaart',
  sunburst: 'Zonnestraal',
  funnel: 'Trechter',
  scatter: 'Spreiding',
  bubble: 'Bel',
  heatmap: 'Warmteraster',
  boxplot: 'Boxplot',
  geomap: 'Geografische kaart (landen)',
  regionmap: 'Geografische kaart (regio’s van een land)',
  pointmap: 'Geografische kaart (punten op breedte- en lengtegraad)',
  usmap: 'Geografische kaart (Amerikaanse staten)',
  gauge: 'Meter',
  kpi: 'KPI-tegels',
}, chartGroups: {
  Table: 'Tabel',
  'Bar & column': 'Balk en kolom',
  'Line & area': 'Lijn en vlak',
  'Part-to-whole': 'Deel van geheel',
  Relationship: 'Relatie',
  Other: 'Anders',
}, summary: {
  NONE: 'Geen',
  SUM: 'Som',
  AVERAGE: 'Gemiddelde',
  COUNT: 'Aantal',
  COUNT_DISTINCT: 'Aantal uniek',
  MINIMUM: 'Minimum',
  MAXIMUM: 'Maximum',
}, aggregation: {
  NONE: 'Geen (detailrijen)',
  SUM: 'Som',
  AVERAGE: 'Gemiddelde',
  COUNT: 'Aantal',
  COUNT_DISTINCT: 'Aantal uniek',
  MINIMUM: 'Minimum',
  MAXIMUM: 'Maximum',
}, operators: {
  EQUAL: 'is gelijk aan',
  NOT_EQUAL: 'is niet gelijk aan',
  IN: 'is een van',
  NOT_IN: 'is niet een van',
  GT: 'groter dan',
  GTE: 'minstens',
  LT: 'kleiner dan',
  LTE: 'hoogstens',
  BETWEEN: 'tussen',
  CONTAINS: 'bevat',
  NOT_CONTAINS: 'bevat niet',
  BEGINS_WITH: 'begint met',
  ENDS_WITH: 'eindigt op',
  IS_NULL: 'is leeg',
  NOT_NULL: 'is niet leeg',
}, filter: {
  described: '{caption} {op} {values}',
  describedEmpty: '{caption} {op}',
  any: '(alle)',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
