/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { brandName, brandShortName, loadBrand, resetBrand } from './brand';
import { onLanguageChange, resetLanguage } from './i18n';
import { sharedTexts } from '../i18n/shared';
import { ApiError, getJson } from './api';

// CWBA-1490 (BR-12): the Studio pages take the server's brand (GET /api/helix/brand, contract brand-v1)
const ACME = {
  schema: 1, tenant: 'default', id: 'acme', revision: 3, hash: 'a1b2c3d4e5f60718', isDefault: false,
  name: 'Acme Analytics', shortName: 'Acme', logos: {}, css: '/pentaho/api/helix/brand.css?v=a1b2c3d4e5f60718',
};
const DEFAULT = { ...ACME, id: null, revision: 0, hash: '0000000000000000', isDefault: true, name: 'Helix', shortName: 'Helix', css: '/pentaho/api/helix/brand.css?v=0000000000000000' };
const answer = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
const brandLinks = () => [...document.head.querySelectorAll('link[data-helix-brand]')] as HTMLLinkElement[];

beforeEach(() => {
  window.history.replaceState(null, '', '/pentaho/content/studio-models/resources/web/index.html');
  document.head.innerHTML = '<link rel="stylesheet" href="/pentaho/content/studio-models/resources/web/assets/index.css">';
});
afterEach(() => {
  resetBrand();
  resetLanguage();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the brand loader (CWBA-1490)', () => {
  it('adds the brand style sheet last in the head, with the href as the server gives it, and takes the names', async () => {
    const fetch = answer(ACME);
    vi.stubGlobal('fetch', fetch);
    await loadBrand();
    expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe('/pentaho/api/helix/brand');
    const links = brandLinks();
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute('href')).toBe(ACME.css);
    expect(links[0]!.rel).toBe('stylesheet');
    expect(document.head.lastElementChild).toBe(links[0]);
    expect(brandName()).toBe('Acme Analytics');
    expect(brandShortName()).toBe('Acme');
    // once per page
    await loadBrand();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(brandLinks()).toHaveLength(1);
  });

  it('adds nothing for the Helix default, a failed call or a wrong answer; the names stay Helix', async () => {
    for (const fetch of [answer(DEFAULT), vi.fn(async () => new Response('', { status: 500 })), vi.fn(async () => new Response('<html>', { status: 200 })), vi.fn(async () => { throw new TypeError('offline'); }), answer({ name: 42 })]) {
      resetBrand();
      vi.stubGlobal('fetch', fetch);
      await loadBrand();
      expect(brandLinks()).toHaveLength(0);
      expect(brandName()).toBe('Helix');
      expect(brandShortName()).toBe('Helix');
    }
  });

  it('adds no style sheet from another site', async () => {
    for (const css of ['https://evil.example/brand.css', '//evil.example/brand.css', 'javascript:alert(1)']) {
      resetBrand();
      vi.stubGlobal('fetch', answer({ ...ACME, css }));
      await loadBrand();
      expect(brandLinks(), css).toHaveLength(0);
      // the names are still the brand's: only the style sheet is refused
      expect(brandName()).toBe('Acme Analytics');
    }
  });

  it('never holds the page: a slow brand call leaves it on the default until the answer comes', async () => {
    vi.useFakeTimers();
    let release!: (r: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => { release = r; })));
    const loading = loadBrand();
    await vi.advanceTimersByTimeAsync(3500);
    expect(brandName()).toBe('Helix');
    expect(brandLinks()).toHaveLength(0);
    const redraw = vi.fn();
    const stop = onLanguageChange(redraw);
    redraw.mockClear();
    release(new Response(JSON.stringify(ACME), { status: 200 }));
    await loading;
    expect(brandName()).toBe('Acme Analytics');
    expect(redraw).toHaveBeenCalled();
    stop();
  });
});

describe('texts with the brand name (CWBA-1490)', () => {
  it('fills {product} and {shortName} in every shared text, Helix before the brand is read', async () => {
    expect(sharedTexts('session.expired')).toBe('Your Helix session has expired. Please sign in again.');
    vi.stubGlobal('fetch', answer(ACME));
    await loadBrand();
    expect(sharedTexts('session.expired')).toBe('Your Acme Analytics session has expired. Please sign in again.');
    resetLanguage('de');
    expect(sharedTexts('session.expired')).toBe('Ihre Acme Analytics-Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.');
  });

  it('says the brand’s session expired on a 401', async () => {
    vi.stubGlobal('fetch', answer(ACME));
    await loadBrand();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
    const e = (await getJson('/x').catch((x: unknown) => x)) as ApiError;
    expect(e.message).toBe('Your Acme Analytics session has expired. Please sign in again.');
  });
});

describe('page titles (CWBA-1491)', () => {
  it('is {document} · {module} · {product}, or {module} · {product}', async () => {
    const { studioTitle } = await import('./brand');
    expect(studioTitle('Studio Models')).toBe('Studio Models · Helix');
    expect(studioTitle('Studio Pipelines', 'Nightly load')).toBe('Nightly load · Studio Pipelines · Helix');
    expect(studioTitle('Studio Pipelines', 'Nightly load', true)).toBe('• Nightly load · Studio Pipelines · Helix');
    vi.stubGlobal('fetch', answer(ACME));
    await loadBrand();
    expect(studioTitle('Studio Models')).toBe('Studio Models · Acme Analytics');
  });
});
