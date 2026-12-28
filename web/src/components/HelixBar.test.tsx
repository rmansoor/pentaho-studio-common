/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { pseudo } from '../lib/i18n';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HelixBar, consoleUrl } from './HelixBar';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const locale = vi.fn<() => Promise<Response>>();

async function show() {
  await act(async () => root.render(<HelixBar />));
  return [...host.querySelectorAll('a')].map((a) => ({ text: a.textContent!.trim(), href: a.getAttribute('href'), a }));
}

beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  locale.mockResolvedValue(new Response('en_US'));
  vi.stubGlobal('fetch', locale);
  window.history.replaceState(null, '', '/pentaho/content/studio-models/resources/web/index.html#/analysis/Sales');
  document.title = 'Sales – Studio Models';
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const PAGE = encodeURIComponent('/pentaho/content/studio-models/resources/web/index.html#/analysis/Sales');

describe('the way back to the console (CWBA-387)', () => {
  it('shows Home and Open in console when the page is open on its own', async () => {
    const [home, open] = await show();
    expect(home).toMatchObject({ text: 'Home', href: '/pentaho/console/home' });
    expect(open).toMatchObject({ text: 'Open in console', href: `/pentaho/console/content?url=${PAGE}&title=Sales` });
  });

  it('shows nothing, and asks the server nothing, inside the console', async () => {
    vi.spyOn(window, 'parent', 'get').mockReturnValue({} as Window);
    expect(await show()).toEqual([]);
    expect(host.innerHTML).toBe('');
    expect(locale).not.toHaveBeenCalled();
  });

  it('shows the pseudo-locale like every other shared text (CWBA-54)', async () => {
    locale.mockResolvedValue(new Response('qps_PLOC'));
    expect((await show()).map((l) => l.text)).toEqual([pseudo('Home'), pseudo('Open in console')]);
  });

  it("speaks the user's language on the server", async () => {
    locale.mockResolvedValue(new Response('de_DE'));
    expect((await show()).map((l) => l.text)).toEqual(['Startseite', 'In der Konsole öffnen']);
  });

  it("keeps the browser's language when the server's answer isn't a language", async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-AT');
    locale.mockResolvedValue(new Response('<html>Sign in</html>'));
    expect((await show())[0]!.text).toBe('Startseite');
  });

  it('opens what is on the page now, not what was there when the bar appeared', async () => {
    const [, open] = await show();
    window.history.replaceState(null, '', '/pentaho/api/repos/%3Apublic%3ASales.xboard/xboard.edit');
    document.title = '• Sales 2026 – Q1 – Studio Dashboards';
    open!.a.addEventListener('click', (e) => e.preventDefault());
    act(() => open!.a.click());
    expect(open!.a.getAttribute('href')).toBe(
      `/pentaho/console/content?url=${encodeURIComponent('/pentaho/api/repos/%3Apublic%3ASales.xboard/xboard.edit')}&title=${encodeURIComponent('Sales 2026 – Q1')}`,
    );
  });

  it.each([
    ['• Nightly load · Studio Pipelines', 'Nightly load'],
    ['Margins – Analytics Studio', 'Margins'],
    ['Studio Models', 'Studio Models'],
    ['Plan – Actual', 'Plan – Actual'],
  ])('names the tab after the page: %s', (pageTitle, title) => {
    expect(consoleUrl({ pathname: '/pentaho/x', search: '', hash: '' }, pageTitle)).toBe(`/pentaho/console/content?url=%2Fpentaho%2Fx&title=${encodeURIComponent(title)}`);
  });

  it('leaves the title out when the page has none', () => {
    expect(consoleUrl({ pathname: '/pentaho/x', search: '?a=1&b=2', hash: '' }, '')).toBe('/pentaho/console/content?url=%2Fpentaho%2Fx%3Fa%3D1%26b%3D2');
  });
});
