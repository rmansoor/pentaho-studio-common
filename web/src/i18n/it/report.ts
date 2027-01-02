/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = { view: {
  subreport: 'Sottoreport: {name}',
  subreports: '{list} — mostrato nel layout di stampa e nelle esportazioni',
}, model: {
  grandTotal: 'Totale complessivo',
  groupTotal: 'Totale {value}',
  filterOn: '{aggregation} di {caption}',
}, aggFilter: {
  SUM: 'Totale',
  AVERAGE: 'Media',
  COUNT: 'Conteggio',
  COUNT_DISTINCT: 'Conteggio distinti',
  MINIMUM: 'Minimo',
  MAXIMUM: 'Massimo',
}, formula: {
  formula: 'Formula',
  enter: 'Immettere una formula.',
  invalid: 'La formula non è valida.',
  notChecked: 'Impossibile controllare la formula: {error}',
  checking: 'Controllo…',
  valid: 'La formula è valida.',
  validUses: 'La formula è valida; usa {functions}.',
  validReads: 'La formula è valida; legge {fields}.',
  validUsesReads: 'La formula è valida; usa {functions}; legge {fields}.',
  evaluating: 'Valutazione…',
  evaluate: 'Valuta sulla prima riga del report',
  result: 'Risultato:',
  empty: '(vuoto)',
  rowUsed: 'Riga usata',
  noRow: 'I dati del report non hanno restituito righe (o la sua origine dati non viene eseguita sul web), quindi i campi erano vuoti.',
  fields: 'Campi',
  findField: 'Trova un campo',
  noFieldMatches: 'Nessun campo corrispondente.',
  findFunction: 'Trova una funzione',
  category: 'Categoria',
  allCategories: 'Tutte le categorie ({count})',
  functions: 'Funzioni',
  insert: 'Inserisci',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
