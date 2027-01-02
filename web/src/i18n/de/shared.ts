// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = {
  chart: {
    selectArea: 'Bereich auswählen',
    lasso: 'Lasso',
    selectRange: 'Spanne auswählen',
    clearSelection: 'Auswahl aufheben',
  },
  sparkline: 'Verlauf von {count} Werten',
  value: { yes: 'Ja', no: 'Nein' },
  file: {
    queryHidden: 'Dieser Bericht führt eine Abfrage aus, die Ihnen nicht angezeigt wird, daher können Sie hier keine Kopie speichern. Verwenden Sie stattdessen „Kopieren“ unter „Dateien“.',
    saved: '{name} gespeichert',
    notKind: {
      analysis: '{path} ist keine Studio-Analyse',
      report: '{path} ist kein Studio-Bericht',
      dashboard: '{path} ist kein Studio-Dashboard',
    },
    notFound: 'Datei nicht gefunden: {path}',
    cannotOpen: '{path} konnte nicht geöffnet werden',
    notStudioFile: '{path} ist keine gültige Studio-Datei',
    cannotStore: 'Der Server kann noch keine Studio-Dateien speichern: {detail}',
    saveFailed: 'Speichern fehlgeschlagen ({status})',
  },
  session: {
    expired: 'Ihre {product}-Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.',
  },
  schedule: {
    failed: 'Planen fehlgeschlagen ({status})',
    exportFailed: 'Export fehlgeschlagen ({status})',
  },
  date: {
    choose: 'Datum auswählen',
    previousMonth: 'Vorheriger Monat',
    nextMonth: 'Nächster Monat',
    month: 'Monat',
    year: 'Jahr',
    clear: 'Löschen',
    today: 'Heute',
  },
};

export const reviewed = false;
