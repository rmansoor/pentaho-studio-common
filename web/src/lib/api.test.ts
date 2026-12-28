/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, expect, it, vi } from 'vitest';
import { ApiError, getJson } from './api';
import { resetLanguage } from './i18n';

afterEach(() => {
  vi.unstubAllGlobals();
  resetLanguage();
});

// CWBA-864: the signed-out message is in the user's language and names Helix, not Pentaho.
it('says the Helix session expired, in the user’s language', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
  const english = await getJson('/x').catch((e: unknown) => e);
  expect(english).toBeInstanceOf(ApiError);
  expect((english as ApiError).status).toBe(401);
  expect((english as ApiError).message).toBe('Your Helix session has expired. Please sign in again.');

  resetLanguage('de');
  const german = await getJson('/x').catch((e: ApiError) => e.message);
  expect(german).toBe('Ihre Helix-Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.');
  expect(german).not.toMatch(/pentaho/i);
});

// CWBA-1226: a failure the server names keeps its code and size, so the page can say what to do.
it('keeps the server’s code and size of a failure', async () => {
  const body = JSON.stringify({ error: 'This view combines too many values.', code: 'too-many-values', size: 24129900000 });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 422 })));
  const e = (await getJson('/x').catch((x: unknown) => x)) as ApiError;
  expect(e.status).toBe(422);
  expect(e.message).toBe('This view combines too many values.');
  expect(e.code).toBe('too-many-values');
  expect(e.size).toBe(24129900000);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('plain failure', { status: 500 })));
  const plain = (await getJson('/x').catch((x: unknown) => x)) as ApiError;
  expect(plain.message).toBe('plain failure');
  expect(plain.code).toBeUndefined();
});
