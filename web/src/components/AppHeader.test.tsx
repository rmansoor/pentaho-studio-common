/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeader } from './AppHeader';
import { canCreateContent, resetCanCreateContent } from '../lib/permissions';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onSave = vi.fn();
const onSaveAs = vi.fn();

/** The server's answer to "may this user create content?". */
const answer = (body: string, ok = true) =>
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('isauthorized') ? new Response(body, { status: ok ? 200 : 500 }) : new Response('en_US'))));

async function show() {
  await act(async () =>
    root.render(<AppHeader kind="analysis" title="Sales" path={null} dirty={false} mode="edit" onOpen={() => {}} onSave={onSave} onSaveAs={onSaveAs} />),
  );
  await act(async () => {
    await canCreateContent();
  });
  const button = (name: RegExp) => [...host.querySelectorAll('button')].find((b) => name.test(b.getAttribute('aria-label') ?? ''))!;
  return { save: button(/^Save \(/), saveAs: button(/^Save as/) };
}

beforeEach(() => {
  resetCanCreateContent();
  onSave.mockReset();
  onSaveAs.mockReset();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('Save without Create Content (CWBA-783)', () => {
  it('keeps Save and Save as in place, off, with the reason, and says the tool is for exploring', async () => {
    answer('false');
    const { save, saveAs } = await show();
    for (const b of [save, saveAs]) {
      expect(b.getAttribute('aria-disabled')).toBe('true');
      expect(b.getAttribute('aria-label')).toContain('saving needs the Create Content permission');
      act(() => b.click());
    }
    expect(onSave).not.toHaveBeenCalled();
    expect(onSaveAs).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Explore only');
  });

  it('saves as before for someone who may create content', async () => {
    answer('true');
    const { save, saveAs } = await show();
    expect(save.hasAttribute('aria-disabled')).toBe(false);
    act(() => save.click());
    act(() => saveAs.click());
    expect(onSave).toHaveBeenCalledOnce();
    expect(onSaveAs).toHaveBeenCalledOnce();
    expect(host.textContent).not.toContain('Explore only');
  });

  it('leaves saving on when the server cannot say, and lets the save decide', async () => {
    answer('', false);
    const { save } = await show();
    expect(save.hasAttribute('aria-disabled')).toBe(false);
  });
});

// CWBA-1491: the tab's title is {document} · {module} · {product}, redrawn when the brand arrives
describe('the page title (CWBA-1491)', () => {
  it('names the document, the module and the product', async () => {
    const { loadBrand, resetBrand } = await import('../lib/brand');
    resetBrand();
    await act(async () => root.render(<AppHeader kind="report" title="Sales" path={null} dirty={false} mode="edit" onOpen={() => {}} onSave={() => {}} onSaveAs={() => {}} />));
    expect(document.title).toBe('Sales · Studio Reporting · Helix');
    await act(async () => root.render(<AppHeader kind="report" title="Sales" path={null} dirty mode="edit" onOpen={() => {}} onSave={() => {}} onSaveAs={() => {}} />));
    expect(document.title).toBe('• Sales · Studio Reporting · Helix');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ schema: 1, isDefault: false, name: 'Acme Analytics', shortName: 'Acme', css: '/pentaho/api/helix/brand.css?v=1' }), { status: 200 })));
    await act(async () => {
      await loadBrand();
    });
    expect(document.title).toBe('• Sales · Studio Reporting · Acme Analytics');
    resetBrand();
  });
});
