/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = {
  view: {
    subreport: 'Sous-rapport : {name}',
    subreports: '{list} — affiché dans la mise en page d’impression et les exports',
  },
  model: {
    grandTotal: 'Total général',
    groupTotal: 'Total {value}',
    filterOn: '{aggregation} de {caption}',
  },
  aggFilter: {
    SUM: 'Total',
    AVERAGE: 'Moyenne',
    COUNT: 'Nombre',
    COUNT_DISTINCT: 'Nombre distinct',
    MINIMUM: 'Minimum',
    MAXIMUM: 'Maximum',
  },
  formula: {
    formula: 'Formule',
    enter: 'Saisissez une formule.',
    invalid: 'La formule n’est pas valide.',
    notChecked: 'La formule n’a pas pu être vérifiée : {error}',
    checking: 'Vérification…',
    valid: 'La formule est valide.',
    validUses: 'La formule est valide ; utilise {functions}.',
    validReads: 'La formule est valide ; lit {fields}.',
    validUsesReads: 'La formule est valide ; utilise {functions} ; lit {fields}.',
    evaluating: 'Évaluation…',
    evaluate: 'Évaluer sur la première ligne du rapport',
    result: 'Résultat :',
    empty: '(vide)',
    rowUsed: 'Ligne utilisée',
    noRow: 'Les données du rapport n’ont renvoyé aucune ligne (ou sa source de données n’est pas exécutée sur le web), les champs étaient donc vides.',
    fields: 'Champs',
    findField: 'Rechercher un champ',
    noFieldMatches: 'Aucun champ ne correspond.',
    findFunction: 'Rechercher une fonction',
    category: 'Catégorie',
    allCategories: 'Toutes les catégories ({count})',
    functions: 'Fonctions',
    insert: 'Insérer',
  },
};

export const reviewed = false;
