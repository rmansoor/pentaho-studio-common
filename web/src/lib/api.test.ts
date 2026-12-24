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
