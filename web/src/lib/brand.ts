/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { CONTEXT } from './api';
import { notifyTextChange, setProductValues } from './i18n';

/**
 * CWBA-1490 (BR-12, epic CWBA-1477): the server's brand on a Studio page. GET {CONTEXT}/api/helix/brand (anyone, also
 * before sign-in; contract brand-v1.openapi.yaml in pentaho-platform) gives the names and the URL of brand.css, the
 * design tokens that override the ones compiled in from @helix/ui. The page never waits for it: it draws with Helix's
 * names and colours, and redraws its texts when the brand arrives. The Helix default, a failed call or a wrong answer
 * leave everything as it is.
 */

const HELIX = { name: 'Helix', shortName: 'Helix' };

let brand = HELIX;
let loading: Promise<void> | null = null;
setProductValues(() => ({ product: brand.name, shortName: brand.shortName }));

/** The product's name for texts ({product}): the brand's, Helix until it is read or when there is none. */
export const brandName = (): string => brand.name;
/** The short name ({shortName}), as in "{shortName} console". */
export const brandShortName = (): string => brand.shortName;

/** A style sheet address on this server only: a path, or this page's own origin. */
function sameOrigin(css: string): boolean {
  try {
    const url = new URL(css, window.location.href);
    return url.origin === window.location.origin && (url.protocol === 'http:' || url.protocol === 'https:');
  } catch {
    return false;
  }
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Reads the brand once per page; later calls give the same promise. Never rejects. */
export function loadBrand(): Promise<void> {
  loading ??= fetch(`${CONTEXT}/api/helix/brand`, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    .then(async (r) => (r.ok ? ((await r.json()) as Record<string, unknown>) : null))
    .then((b) => {
      if (!b || b.isDefault === true) return;
      const name = text(b.name);
      if (!name) return;
      brand = { name, shortName: text(b.shortName) ?? name };
      const css = text(b.css);
      // as the server gives it (with ?v=<hash>), never built from the name; only from this server
      if (css && sameOrigin(css) && !document.head.querySelector('link[data-helix-brand]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = css;
        link.setAttribute('data-helix-brand', '');
        document.head.appendChild(link);
      }
      notifyTextChange();
    })
    .catch(() => {});
  return loading;
}

/**
 * CWBA-1491: a Studio page's title, `{document} · {module} · {product}`, or `{module} · {product}` without a document
 * (as the console's; people with several tabs need the module). `dirty` puts the unsaved mark first.
 */
export function studioTitle(module: string, document?: string | null, dirty = false): string {
  const doc = document?.trim();
  return `${dirty ? '• ' : ''}${doc ? `${doc} · ` : ''}${module} · ${brand.name}`;
}

/** For tests: forget the brand and its style sheet. */
export function resetBrand() {
  loading = null;
  brand = HELIX;
  document.head.querySelectorAll('link[data-helix-brand]').forEach((l) => l.remove());
}
