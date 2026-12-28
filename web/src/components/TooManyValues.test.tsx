/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import { resetLanguage } from '../lib/i18n';
import type { LevelField } from '../lib/types';
import { TooManyValues, isTooManyValues } from './TooManyValues';

afterEach(() => resetLanguage('en'));

const field = (caption: string): LevelField => ({ level: `[${caption}].[${caption}]`, hierarchy: `[${caption}]`, caption });
const rows = ['Phone Primary', 'Country', 'Account Manager', 'Department'].map(field);
const text = (el: React.ReactElement) => renderToStaticMarkup(el).replace(/<[^>]+>/g, '\n');

// CWBA-1226/1227: Mondrian's result limit reaches the page as a code, not the engine's text.
it('knows the server’s answer for a view with too many values', () => {
  expect(isTooManyValues(new ApiError(422, 'This view combines too many values.', 'too-many-values', 24129900000))).toBe(true);
  expect(isTooManyValues(new ApiError(500, 'Mondrian Error: Size of CrossJoin result (24,129,900,000) exceeded limit'))).toBe(false);
  expect(isTooManyValues(null)).toBe(false);
});

it('says what to do and names the fields, in the user’s language', () => {
  const en = text(<TooManyValues size={24129900000} rows={rows} columns={[field('Years')]} />);
  expect(en).toContain('This view combines too many values (about 24,129,900,000). Add a filter or move a field to Filters.');
  expect(en).toContain('On rows: Phone Primary, Country, Account Manager, and Department');
  expect(en).toContain('On columns: Years');
  expect(en).not.toMatch(/Mondrian|CrossJoin|went wrong/);
  resetLanguage('de');
  const de = text(<TooManyValues size={24129900000} rows={rows} />);
  expect(de).toContain('Diese Ansicht kombiniert zu viele Werte (etwa 24.129.900.000).');
  expect(de).toContain('In den Zeilen: Phone Primary, Country, Account Manager und Department');
  expect(de).not.toContain('In den Spalten');
});
