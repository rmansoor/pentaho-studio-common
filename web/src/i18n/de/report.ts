// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = {
  view: {
    subreport: 'Unterbericht: {name}',
    subreports: '{list} – wird im Drucklayout und in Exporten angezeigt',
  },
  model: {
    grandTotal: 'Gesamtsumme',
    groupTotal: '{value} gesamt',
    filterOn: '{aggregation} von {caption}',
  },
  aggFilter: {
    SUM: 'Summe',
    AVERAGE: 'Durchschnitt',
    COUNT: 'Anzahl',
    COUNT_DISTINCT: 'Anzahl eindeutiger Werte',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  formula: {
    formula: 'Formel',
    enter: 'Geben Sie eine Formel ein.',
    invalid: 'Die Formel ist ungültig.',
    notChecked: 'Die Formel konnte nicht geprüft werden: {error}',
    checking: 'Wird geprüft…',
    valid: 'Die Formel ist gültig.',
    validUses: 'Die Formel ist gültig; verwendet {functions}.',
    validReads: 'Die Formel ist gültig; liest {fields}.',
    validUsesReads: 'Die Formel ist gültig; verwendet {functions}; liest {fields}.',
    evaluating: 'Wird ausgewertet…',
    evaluate: 'Mit der ersten Zeile des Berichts auswerten',
    result: 'Ergebnis:',
    empty: '(leer)',
    rowUsed: 'Verwendete Zeile',
    noRow: 'Die Daten des Berichts lieferten keine Zeile (oder seine Datenquelle wird im Web nicht ausgeführt), daher waren die Felder leer.',
    fields: 'Felder',
    findField: 'Feld suchen',
    noFieldMatches: 'Kein Feld passt.',
    findFunction: 'Funktion suchen',
    category: 'Kategorie',
    allCategories: 'Alle Kategorien ({count})',
    functions: 'Funktionen',
    insert: 'Einfügen',
  },
};

export const reviewed = false;
