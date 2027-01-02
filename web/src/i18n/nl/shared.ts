/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = { chart: {
  selectArea: 'Een gebied selecteren',
  lasso: 'Lasso',
  selectRange: 'Een bereik selecteren',
  clearSelection: 'Selectie wissen',
}, sparkline: 'trend van {count} waarden', value: {
  yes: 'Ja',
  no: 'Nee',
}, file: {
  queryHidden: 'Dit rapport voert een query uit die u niet te zien krijgt, dus u kunt hier geen kopie opslaan. Gebruik in plaats daarvan Kopiëren in Bestanden.',
  saved: '{name} opgeslagen',
  notKind: {
    analysis: '{path} is geen Studio-analyse',
    report: '{path} is geen Studio-rapport',
    dashboard: '{path} is geen Studio-dashboard',
  },
  notFound: 'Bestand niet gevonden: {path}',
  cannotOpen: 'Kan {path} niet openen',
  notStudioFile: '{path} is geen geldig Studio-bestand',
  cannotStore: 'De server kan nog geen Studio-bestanden opslaan: {detail}',
  saveFailed: 'Opslaan mislukt ({status})',
}, session: {
  expired: 'Uw {product}-sessie is verlopen. Meld u opnieuw aan.',
}, schedule: {
  failed: 'Plannen mislukt ({status})',
  exportFailed: 'Exporteren mislukt ({status})',
}, 
  date: {
    choose: 'Kies een datum',
    previousMonth: 'Vorige maand',
    nextMonth: 'Volgende maand',
    month: 'Maand',
    year: 'Jaar',
    clear: 'Wissen',
    today: 'Vandaag',
  },
};

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
