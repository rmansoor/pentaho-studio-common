/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = { chart: {
  selectArea: 'Selecionar uma área',
  lasso: 'Laço',
  selectRange: 'Selecionar um intervalo',
  clearSelection: 'Limpar a seleção',
}, sparkline: 'tendência de {count} valores', value: {
  yes: 'Sim',
  no: 'Não',
}, file: {
  queryHidden: 'Este relatório executa uma consulta que não é mostrada a você, portanto não é possível salvar uma cópia aqui. Em vez disso, use Copiar em Arquivos.',
  saved: '{name} salvo',
  notKind: {
    analysis: '{path} não é uma análise do Studio',
    report: '{path} não é um relatório do Studio',
    dashboard: '{path} não é um painel do Studio',
  },
  notFound: 'Arquivo não encontrado: {path}',
  cannotOpen: 'Não foi possível abrir {path}',
  notStudioFile: '{path} não é um arquivo válido do Studio',
  cannotStore: 'O servidor ainda não pode armazenar arquivos do Studio: {detail}',
  saveFailed: 'Falha ao salvar ({status})',
}, session: {
  expired: 'Sua sessão do {product} expirou. Entre novamente.',
}, schedule: {
  failed: 'Falha no agendamento ({status})',
  exportFailed: 'Falha na exportação ({status})',
}, 
  date: {
    choose: 'Escolha uma data',
    previousMonth: 'Mês anterior',
    nextMonth: 'Próximo mês',
    month: 'Mês',
    year: 'Ano',
    clear: 'Limpar',
    today: 'Hoje',
  },
};

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
