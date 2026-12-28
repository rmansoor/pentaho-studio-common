/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { commonTexts as t } from '../i18n/common';
import { currentLocale } from '../lib/i18n';
import type { LevelField } from '../lib/types';

/** The server's code when Mondrian stopped the query at one of its result limits (CWBA-1226). */
export const TOO_MANY_VALUES = 'too-many-values';

/** Whether a query failed because the view combines more values than the server computes. */
export const isTooManyValues = (e: unknown): e is { code: string; size?: number } =>
  typeof e === 'object' && e !== null && (e as { code?: unknown }).code === TOO_MANY_VALUES;

const list = (fields: LevelField[]) => {
  const captions = fields.map((f) => f.caption);
  try {
    return new Intl.ListFormat(currentLocale(), { type: 'conjunction' }).format(captions);
  } catch {
    return captions.join(', ');
  }
};

/**
 * The view asks for more combinations than the server computes: say so in the user's language, name the fields on
 * rows and columns when known, and leave the layout as it is so the user can change it. Never the engine's text.
 */
export function TooManyValues({ size, rows = [], columns = [] }: { size?: number; rows?: LevelField[]; columns?: LevelField[] }) {
  return (
    <div role="alert" className="m-4 rounded-lg border border-line bg-surface p-4 text-sm text-ink">
      <p className="font-medium">{typeof size === 'number' ? t('tooMany.sized', { n: size }) : t('tooMany.unsized')}</p>
      {rows.length > 0 && <p className="mt-2 text-ink-soft">{t('tooMany.rows', { fields: list(rows) })}</p>}
      {columns.length > 0 && <p className="mt-1 text-ink-soft">{t('tooMany.columns', { fields: list(columns) })}</p>}
    </div>
  );
}
