/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFile, saveFile, setPageKind } from './repo';
import { QUERY_HIDDEN, useFileDocument } from './useFile';
import type { ReportSpec } from './types';

const toast = vi.hoisted(() => vi.fn());
vi.mock('../components/ui', () => ({ toast }));

let calls: { method: string; url: string; body?: unknown }[];
let answer: (url: string, method: string) => Response;
beforeEach(() => {
  calls = [];
  toast.mockClear();
  answer = () => new Response('{}');
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url.includes('/api/csrf/')) return new Response(null, { status: 204 });
    calls.push({ method, url, body: init?.body });
    return answer(url, method);
  });
});
afterEach(() => vi.unstubAllGlobals());
const fileCalls = () => calls.filter((c) => c.url.includes('/api/file?'));

/** CWBA-448: Studio pages open and save through their own plugin, so whoever may read a file can open it. */
describe('files', () => {
  it('reads through the page’s own plugin, whatever the file is', async () => {
    setPageKind('dashboard');
    await readFile('public/Steel Wheels/A & B.xview');
    expect(calls).toEqual([{ method: 'GET', url: '/pentaho/plugin/studio-dashboards/api/file?path=%2Fpublic%2FSteel%20Wheels%2FA%20%26%20B.xview', body: undefined }]);
  });

  it('shows the server’s reason for a refusal', async () => {
    answer = () => new Response(JSON.stringify({ error: 'You don’t have access to /a.xtable' }), { status: 403 });
    await expect(readFile('/a.xtable')).rejects.toMatchObject({ status: 403, message: 'You don’t have access to /a.xtable' });
    answer = () => new Response('<html>no</html>', { status: 404 });
    await expect(readFile('/a.xtable')).rejects.toMatchObject({ status: 404, message: 'File not found: /a.xtable' });
  });

  it('saves there too, and shows why it couldn’t', async () => {
    setPageKind('report');
    answer = (url) => (url.includes('/system/status') ? new Response('{"extensionsReady":true}') : new Response(null, { status: 200 }));
    await saveFile('/home/me/a.xtable', '{}');
    expect(fileCalls()).toEqual([{ method: 'PUT', url: '/pentaho/plugin/studio-reporting/api/file?path=%2Fhome%2Fme%2Fa.xtable', body: '{}' }]);
    answer = (url) => (url.includes('/system/status') ? new Response('{"extensionsReady":true}') : new Response('{"error":"You can’t save in /public."}', { status: 403 }));
    await expect(saveFile('/public/a.xtable', '{}')).rejects.toMatchObject({ status: 403, message: 'You can’t save in /public.' });
  });
});

describe('a report opened without its query', () => {
  // each test's page is closed after it, so its Ctrl+S listener doesn't answer the next test's key
  const roots: ReturnType<typeof createRoot>[] = [];
  afterEach(() => act(() => roots.splice(0).forEach((r) => r.unmount())));
  async function open(doc: object) {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    answer = () => new Response(JSON.stringify(doc));
    let file!: ReturnType<typeof useFileDocument<ReportSpec>>;
    const Probe = () => {
      file = useFileDocument<ReportSpec>('report', '/public/sql.xtable');
      return null;
    };
    const root = createRoot(document.createElement('div'));
    roots.push(root);
    await act(async () => root.render(createElement(Probe)));
    await vi.waitFor(() => expect(file.doc.value).toBeTruthy());
    return () => file;
  }

  it('can’t be saved or saved as a copy, and says what to do', async () => {
    const file = await open({ kind: 'report', title: 'R', queryHidden: true, source: { type: 'sql', name: 'S' } });
    act(() => file().setSaveAsOpen(true));
    expect(file().saveAsOpen).toBe(false);
    await act(() => file().saveTo('/home/me/copy.xtable'));
    expect(fileCalls().filter((c) => c.method === 'PUT')).toEqual([]);
    expect(toast.mock.calls).toEqual([[QUERY_HIDDEN, 'error'], [QUERY_HIDDEN, 'error']]);
  });

  it('saves nothing in View mode, Ctrl+S included (CWBA-860)', async () => {
    const file = await open({ kind: 'report', title: 'R', source: { type: 'sql', name: 'S', query: 'select 1' } });
    act(() => file().setReadOnly(true));
    calls = [];
    const key = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true });
    await act(async () => {
      window.dispatchEvent(key);
      await file().save();
    });
    expect(key.defaultPrevented).toBe(true);
    expect(calls).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
  });

  it('doesn’t keep anyone else from Save as', async () => {
    const file = await open({ kind: 'report', title: 'R', source: { type: 'sql', name: 'S', query: 'select 1' } });
    act(() => file().setSaveAsOpen(true));
    expect(file().saveAsOpen).toBe(true);
  });
});
