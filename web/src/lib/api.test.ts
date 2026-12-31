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

// CWBA-1283: the report data sources list is saved from the version that was read; a list changed meanwhile isn't
// overwritten, and the caller gets the list as it is now to re-apply its change on.
it('reads the sources list’s version and saves from it', async () => {
  const { sourcesApi } = await import('./api');
  const seen: { method: string; ifMatch: string | null }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/csrf/token')) return new Response(null, { status: 204 });
      const h = new Headers(init?.headers);
      seen.push({ method: init?.method ?? 'GET', ifMatch: h.get('If-Match') });
      if ((init?.method ?? 'GET') === 'GET') return new Response(JSON.stringify({ approved: { sql: [], olap: [] }, admin: true, author: true }), { headers: { ETag: '"v1"' } });
      return new Response(JSON.stringify({ sql: [{ name: 'Sales', label: 'Sales' }], olap: [] }), { headers: { ETag: '"v2"' } });
    }),
  );
  const info = await sourcesApi.list();
  expect(info.version).toBe('"v1"');
  const saved = await sourcesApi.save({ sql: [{ name: 'Sales', label: 'Sales' }], olap: [] }, info.version);
  expect(saved.version).toBe('"v2"');
  expect(saved.sql[0]!.name).toBe('Sales');
  expect(seen.at(-1)).toEqual({ method: 'PUT', ifMatch: '"v1"' });
});

it('treats a save without a version (428, CWBA-1391) like a changed list, with the list and its version', async () => {
  const { sourcesApi, SourcesChanged } = await import('./api');
  const now = { sql: [{ name: 'Sales', label: 'Sales' }], olap: [] };
  const seen: (string | null)[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/csrf/token')) return new Response(null, { status: 204 });
      seen.push(new Headers(init?.headers).get('If-Match'));
      return new Response(JSON.stringify({ error: 'Say which version…', code: 'required', approved: now }), { status: 428, headers: { ETag: '"v4"' } });
    }),
  );
  const e = await sourcesApi.save({ sql: [], olap: [] }, undefined).catch((x: unknown) => x);
  expect(seen).toEqual([null]);
  expect(e).toBeInstanceOf(SourcesChanged);
  const c = e as InstanceType<typeof SourcesChanged>;
  expect([c.status, c.code, c.version]).toEqual([428, 'required', '"v4"']);
  expect(c.approved).toEqual(now);
});

it('says the sources list changed, with the list as it is now and its version', async () => {
  const { sourcesApi, SourcesChanged } = await import('./api');
  const now = { sql: [{ name: 'Finance', label: 'Finance' }], olap: [] };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('/csrf/token')
        ? new Response(null, { status: 204 })
        : new Response(JSON.stringify({ error: 'Another administrator changed the report data sources. Reload and try again.', code: 'changed', approved: now }), { status: 409, headers: { ETag: '"v3"' } }),
    ),
  );
  const e = await sourcesApi.save({ sql: [], olap: [] }, '"v1"').catch((x: unknown) => x);
  expect(e).toBeInstanceOf(SourcesChanged);
  const c = e as InstanceType<typeof SourcesChanged>;
  expect([c.status, c.code, c.version]).toEqual([409, 'changed', '"v3"']);
  expect(c.approved).toEqual(now);
  expect(c.message).toContain('Another administrator changed');
});
