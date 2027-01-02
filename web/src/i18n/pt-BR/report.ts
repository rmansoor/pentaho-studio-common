/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../report';

export const report: Shape<typeof en> = { view: {
  subreport: 'Sub-relatório: {name}',
  subreports: '{list} — mostrado no Layout de impressão e nas exportações',
}, model: {
  grandTotal: 'Total geral',
  groupTotal: 'Total de {value}',
  filterOn: '{aggregation} de {caption}',
}, aggFilter: {
  SUM: 'Total',
  AVERAGE: 'Média',
  COUNT: 'Contagem',
  COUNT_DISTINCT: 'Contagem distinta',
  MINIMUM: 'Mínimo',
  MAXIMUM: 'Máximo',
}, formula: {
  formula: 'Fórmula',
  enter: 'Informe uma fórmula.',
  invalid: 'A fórmula não é válida.',
  notChecked: 'Não foi possível verificar a fórmula: {error}',
  checking: 'Verificando…',
  valid: 'A fórmula é válida.',
  validUses: 'A fórmula é válida; usa {functions}.',
  validReads: 'A fórmula é válida; lê {fields}.',
  validUsesReads: 'A fórmula é válida; usa {functions}; lê {fields}.',
  evaluating: 'Avaliando…',
  evaluate: 'Avaliar com a primeira linha do relatório',
  result: 'Resultado:',
  empty: '(vazio)',
  rowUsed: 'Linha usada',
  noRow: 'Os dados do relatório não retornaram nenhuma linha (ou a fonte de dados não é executada na web), portanto os campos ficaram vazios.',
  fields: 'Campos',
  findField: 'Localizar um campo',
  noFieldMatches: 'Nenhum campo corresponde.',
  findFunction: 'Localizar uma função',
  category: 'Categoria',
  allCategories: 'Todas as categorias ({count})',
  functions: 'Funções',
  insert: 'Inserir',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
