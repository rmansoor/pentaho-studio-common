/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* CWBA-744: one CSRF wrapper for the Studio plugins' state-changing requests. */

type Call = { url: string; init: RequestInit };

function response(status: number, headers: Record<string, string> = {}) {
  return new Response(status === 204 ? null : '', { status, headers });
}

describe('csrfFetch', () => {
  let calls: Call[];
  let answers: Array<(c: Call) => Response>;

  beforeEach(() => {
    vi.resetModules();
    calls = [];
    answers = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit = {}) => {
        const c = { url, init };
        calls.push(c);
        const next = answers.shift();
        if (!next) throw new Error(`unexpected request ${url}`);
        return next(c);
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  const token = (value: string) => () => response(204, { 'X-CSRF-HEADER': 'X-CSRF-TOKEN', 'X-CSRF-TOKEN': value });
  const header = (c: Call, name: string) => new Headers(c.init.headers).get(name);

  it('sends the token with a state-changing request, and asks for it once per session', async () => {
    const { csrfFetch } = await import('./api');
    answers.push(token('t1'), () => response(200), () => response(200));
    await csrfFetch('/pentaho/plugin/x/api/a', { method: 'POST', body: '{}' });
    await csrfFetch('/pentaho/plugin/x/api/b', { method: 'delete' });
    expect(calls.map((c) => c.url)).toEqual([
      expect.stringContaining('/api/csrf/token?url='),
      '/pentaho/plugin/x/api/a',
      '/pentaho/plugin/x/api/b',
    ]);
    expect(header(calls[1], 'X-CSRF-TOKEN')).toBe('t1');
    expect(header(calls[2], 'X-CSRF-TOKEN')).toBe('t1');
    expect(calls[2].init.method).toBe('DELETE');
    expect(calls[1].init.credentials).toBe('same-origin');
  });

  it('sends a read as it is, without asking for a token', async () => {
    const { csrfFetch } = await import('./api');
    answers.push(() => response(200));
    await csrfFetch('/pentaho/api/repo/files/x');
    expect(calls).toHaveLength(1);
    expect(header(calls[0], 'X-CSRF-TOKEN')).toBeNull();
  });

  it('retries once with a fresh token when the CSRF check rejects the request', async () => {
    const { csrfFetch } = await import('./api');
    answers.push(token('old'), () => response(403, { 'X-CSRF-REJECTED': 'true' }), token('new'), () => response(200));
    const res = await csrfFetch('/pentaho/plugin/x/api/a', { method: 'PUT', body: 'x' });
    expect(res.status).toBe(200);
    expect(header(calls[3], 'X-CSRF-TOKEN')).toBe('new');
  });

  it('does not send again after any other 403', async () => {
    const { csrfFetch } = await import('./api');
    answers.push(token('t'), () => response(403));
    const res = await csrfFetch('/pentaho/plugin/x/api/a', { method: 'POST' });
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(2);
  });

  it('keeps the caller’s own headers', async () => {
    const { send } = await import('./api');
    answers.push(token('t'), () => response(200));
    await send('PATCH', '/pentaho/plugin/x/api/a', { headers: { 'Content-Type': 'application/json' } });
    expect(header(calls[1], 'Content-Type')).toBe('application/json');
    expect(header(calls[1], 'X-CSRF-TOKEN')).toBe('t');
    expect(calls[1].init.method).toBe('PATCH');
  });

  it('works when the server has no CSRF protection', async () => {
    const { csrfFetch } = await import('./api');
    answers.push(() => response(204), () => response(200));
    const res = await csrfFetch('/pentaho/plugin/x/api/a', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(header(calls[1], 'X-CSRF-TOKEN')).toBeNull();
  });
});
