/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = { view: {
  subreport: 'Subrapport: {name}',
  subreports: '{list} — getoond in Afdrukindeling en exports',
}, model: {
  grandTotal: 'Eindtotaal',
  groupTotal: 'Totaal {value}',
  filterOn: '{aggregation} van {caption}',
}, aggFilter: {
  SUM: 'Totaal',
  AVERAGE: 'Gemiddelde',
  COUNT: 'Aantal',
  COUNT_DISTINCT: 'Aantal uniek',
  MINIMUM: 'Minimum',
  MAXIMUM: 'Maximum',
}, formula: {
  formula: 'Formule',
  enter: 'Voer een formule in.',
  invalid: 'De formule is niet geldig.',
  notChecked: 'De formule kon niet worden gecontroleerd: {error}',
  checking: 'Controleren…',
  valid: 'De formule is geldig.',
  validUses: 'De formule is geldig; gebruikt {functions}.',
  validReads: 'De formule is geldig; leest {fields}.',
  validUsesReads: 'De formule is geldig; gebruikt {functions}; leest {fields}.',
  evaluating: 'Evalueren…',
  evaluate: 'Evalueren tegen de eerste rij van het rapport',
  result: 'Resultaat:',
  empty: '(leeg)',
  rowUsed: 'Gebruikte rij',
  noRow: 'De gegevens van het rapport hebben geen rij opgeleverd (of de gegevensbron wordt niet op het web uitgevoerd), dus de velden waren leeg.',
  fields: 'Velden',
  findField: 'Een veld zoeken',
  noFieldMatches: 'Geen overeenkomend veld.',
  findFunction: 'Een functie zoeken',
  category: 'Categorie',
  allCategories: 'Alle categorieën ({count})',
  functions: 'Functies',
  insert: 'Invoegen',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
