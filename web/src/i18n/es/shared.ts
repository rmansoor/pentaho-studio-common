// Machine translation, 2026-12-22. Not reviewed (CWBA-54).
/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import type { Shape } from '../../lib/i18n';
import type { en } from '../shared';

export const shared: Shape<typeof en> = {
  chart: {
    selectArea: 'Seleccionar un área',
    lasso: 'Lazo',
    selectRange: 'Seleccionar un rango',
    clearSelection: 'Borrar la selección',
  },
  sparkline: 'tendencia de {count} valores',
  value: { yes: 'Sí', no: 'No' },
  file: {
    queryHidden: 'Este informe ejecuta una consulta que no se le muestra, así que no puede guardar una copia aquí. Use Copiar en Archivos.',
    saved: 'Se guardó {name}',
    notKind: {
      analysis: '{path} no es un análisis de Studio',
      report: '{path} no es un informe de Studio',
      dashboard: '{path} no es un panel de Studio',
    },
    notFound: 'Archivo no encontrado: {path}',
    cannotOpen: 'No se pudo abrir {path}',
    notStudioFile: '{path} no es un archivo de Studio válido',
    cannotStore: 'El servidor aún no puede almacenar archivos de Studio: {detail}',
    saveFailed: 'Error al guardar ({status})',
  },
  session: {
    expired: 'Su sesión de {product} ha caducado. Vuelva a iniciar sesión.',
  },
  schedule: {
    failed: 'Error al programar ({status})',
    exportFailed: 'Error al exportar ({status})',
  },
  date: {
    choose: 'Elegir una fecha',
    previousMonth: 'Mes anterior',
    nextMonth: 'Mes siguiente',
    month: 'Mes',
    year: 'Año',
    clear: 'Borrar',
    today: 'Hoy',
  },
};

export const reviewed = false;
