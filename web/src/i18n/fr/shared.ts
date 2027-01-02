// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = {
  chart: {
    selectArea: 'Sélectionner une zone',
    lasso: 'Lasso',
    selectRange: 'Sélectionner une plage',
    clearSelection: 'Effacer la sélection',
  },
  sparkline: 'tendance de {count} valeurs',
  value: { yes: 'Oui', no: 'Non' },
  file: {
    queryHidden: 'Ce rapport exécute une requête qui ne vous est pas montrée, vous ne pouvez donc pas en enregistrer une copie ici. Utilisez plutôt Copier dans Fichiers.',
    saved: '{name} enregistré',
    notKind: {
      analysis: '{path} n’est pas une analyse Studio',
      report: '{path} n’est pas un rapport Studio',
      dashboard: '{path} n’est pas un tableau de bord Studio',
    },
    notFound: 'Fichier introuvable : {path}',
    cannotOpen: 'Impossible d’ouvrir {path}',
    notStudioFile: '{path} n’est pas un fichier Studio valide',
    cannotStore: 'Le serveur ne peut pas encore stocker de fichiers Studio : {detail}',
    saveFailed: 'Échec de l’enregistrement ({status})',
  },
  session: {
    expired: 'Votre session {product} a expiré. Reconnectez-vous.',
  },
  schedule: {
    failed: 'Échec de la planification ({status})',
    exportFailed: 'Échec de l’export ({status})',
  },
  date: {
    choose: 'Choisir une date',
    previousMonth: 'Mois précédent',
    nextMonth: 'Mois suivant',
    month: 'Mois',
    year: 'Année',
    clear: 'Effacer',
    today: 'Aujourd’hui',
  },
};

export const reviewed = false;
