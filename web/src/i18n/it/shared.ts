/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = { chart: {
  selectArea: 'Seleziona un’area',
  lasso: 'Lazo',
  selectRange: 'Seleziona un intervallo',
  clearSelection: 'Cancella la selezione',
}, sparkline: 'tendenza di {count} valori', value: {
  yes: 'Sì',
  no: 'No',
}, file: {
  queryHidden: 'Questo report esegue una query che non viene mostrata, quindi non è possibile salvarne una copia qui. Usare invece Copia in File.',
  saved: '{name} salvato',
  notKind: {
    analysis: '{path} non è un’analisi Studio',
    report: '{path} non è un report Studio',
    dashboard: '{path} non è una dashboard Studio',
  },
  notFound: 'File non trovato: {path}',
  cannotOpen: 'Impossibile aprire {path}',
  notStudioFile: '{path} non è un file Studio valido',
  cannotStore: 'Il server non può ancora memorizzare i file Studio: {detail}',
  saveFailed: 'Salvataggio non riuscito ({status})',
}, session: {
  expired: 'La sessione di {product} è scaduta. Accedere di nuovo.',
}, schedule: {
  failed: 'Pianificazione non riuscita ({status})',
  exportFailed: 'Esportazione non riuscita ({status})',
}, 
  date: {
    choose: 'Scegli una data',
    previousMonth: 'Mese precedente',
    nextMonth: 'Mese successivo',
    month: 'Mese',
    year: 'Anno',
    clear: 'Cancella',
    today: 'Oggi',
  },
};

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
