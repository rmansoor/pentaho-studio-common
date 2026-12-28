/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = {
  view: {
    subreport: 'Subinforme: {name}',
    subreports: '{list} — se muestra en el diseño de impresión y en las exportaciones',
  },
  model: {
    grandTotal: 'Total general',
    groupTotal: 'Total de {value}',
    filterOn: '{aggregation} de {caption}',
  },
  aggFilter: {
    SUM: 'Total',
    AVERAGE: 'Promedio',
    COUNT: 'Recuento',
    COUNT_DISTINCT: 'Recuento de distintos',
    MINIMUM: 'Mínimo',
    MAXIMUM: 'Máximo',
  },
  formula: {
    formula: 'Fórmula',
    enter: 'Introduzca una fórmula.',
    invalid: 'La fórmula no es válida.',
    notChecked: 'No se pudo comprobar la fórmula: {error}',
    checking: 'Comprobando…',
    valid: 'La fórmula es válida.',
    validUses: 'La fórmula es válida; usa {functions}.',
    validReads: 'La fórmula es válida; lee {fields}.',
    validUsesReads: 'La fórmula es válida; usa {functions}; lee {fields}.',
    evaluating: 'Evaluando…',
    evaluate: 'Evaluar con la primera fila del informe',
    result: 'Resultado:',
    empty: '(vacío)',
    rowUsed: 'Fila utilizada',
    noRow: 'Los datos del informe no devolvieron ninguna fila (o su origen de datos no se ejecuta en la web), así que los campos estaban vacíos.',
    fields: 'Campos',
    findField: 'Buscar un campo',
    noFieldMatches: 'Ningún campo coincide.',
    findFunction: 'Buscar una función',
    category: 'Categoría',
    allCategories: 'Todas las categorías ({count})',
    functions: 'Funciones',
    insert: 'Insertar',
  },
};

export const reviewed = false;
