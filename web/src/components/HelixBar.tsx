/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { House, PanelsTopLeft } from 'lucide-react';
import { useEffect, useState, type SyntheticEvent } from 'react';
import { CONTEXT } from '../lib/api';
import { format, languageOf, onLanguageChange, pseudo, PSEUDO, type Language } from '../lib/i18n';
import { brandName, brandShortName, loadBrand, studioTitle } from '../lib/brand';
import { commonTexts } from '../i18n/common';

type BarTexts = { label: string; home: string; open: string };
/** The bar's texts in a language, English when it has none. */
const textsIn = (language: Language): BarTexts => {
  const en = commonTexts.en.helixBar as BarTexts;
  // CWBA-1490: "{shortName} console", the brand's name
  const names = { shortName: brandShortName(), product: brandShortName() };
  // the pseudo-locale (CWBA-54): English made longer and accented, as every other shared text
  if (language === PSEUDO) return { label: format(pseudo(en.label), names), home: pseudo(en.home), open: pseudo(en.open) };
  const texts = (commonTexts.others[language]?.helixBar ?? en) as BarTexts;
  return { ...texts, label: format(texts.label, names) };
};

/** A Studio module's name, as index.html titles the page before anything else sets it. */
const MODULE = /^(Analytics Studio|Studio \w+)$/;

/** This page in a console tab. The page's title without the unsaved mark and the product name is the tab's name. */
export function consoleUrl(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location, pageTitle = document.title) {
  // CWBA-1491: "{document} · {module} · {product}" (the brand's name last), and the older "{document} – {module}"
  const bare = pageTitle.replace(/^• /, '').trim();
  const product = ` · ${brandName()}`;
  const withoutProduct = bare.endsWith(product) ? bare.slice(0, -product.length) : bare;
  const title = withoutProduct.replace(/ [–·] (Analytics Studio|Studio \w+)$/, '').trim();
  const qs = `url=${encodeURIComponent(loc.pathname + loc.search + loc.hash)}`;
  return `${CONTEXT}/console/content?${qs}${title ? `&title=${encodeURIComponent(title)}` : ''}`;
}

/**
 * The way back to the Helix console (CWBA-387), for a Studio page that is open on its own: from a bookmark, a pasted
 * link or "Open in new window". Shows nothing inside the console, or in any other page's frame. Every plugin's App
 * renders it first.
 */
export function HelixBar() {
  // CWBA-1490: every plugin renders this first, so every Studio page takes the brand, also inside the console's frame
  useEffect(() => {
    void loadBrand();
  }, []);
  // CWBA-1491: a landing page keeps its module name as the title (index.html); that becomes {module} · {product}. A
  // page that set its own title (with a document, or already with the product) is left alone.
  useEffect(
    () =>
      onLanguageChange(() => {
        // "Studio Models" (index.html), or "Studio Models · Helix" set before the brand's name arrived
        const module = document.title.trim().split(' · ')[0]!;
        const landing = MODULE.test(module) && document.title.trim().split(' · ').length <= 2;
        if (landing) document.title = studioTitle(module);
      }),
    [],
  );
  return window.parent === window ? <Bar /> : null;
}

function Bar() {
  const [language, setLanguage] = useState<Language>(() => languageOf(navigator.language));
  // redrawn when the brand's name arrives (CWBA-1490)
  const [, redraw] = useState(0);
  useEffect(() => onLanguageChange(() => redraw((n) => n + 1)), []);
  // the user's language on the server, as in the console; the browser's if it can't be read
  useEffect(() => {
    let on = true;
    fetch(`${CONTEXT}/api/system/locale`, { credentials: 'same-origin' })
      .then(async (r) => (r.ok ? (await r.text()).trim() : ''))
      .then((locale) => {
        if (on && /^[a-z]{2,3}([_-]\w+)*$/i.test(locale)) setLanguage(languageOf(locale));
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, []);
  // the address and title change without this component knowing, so the link is set when it is used
  const refresh = (e: SyntheticEvent<HTMLAnchorElement>) => {
    e.currentTarget.href = consoleUrl();
  };
  const text = textsIn(language);
  const link = 'flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium text-ink-soft no-underline hover:bg-sunken hover:text-ink';
  return (
    <nav aria-label={text.label} lang={commonTexts.others[language] ? language : 'en'} className="no-print flex h-8 shrink-0 items-center gap-1 border-b border-line bg-surface px-3">
      <a href={`${CONTEXT}/console/home`} className={link}>
        <House size={14} aria-hidden="true" /> {text.home}
      </a>
      <a href={consoleUrl()} onPointerDown={refresh} onFocus={refresh} onContextMenu={refresh} onClick={refresh} className={link}>
        <PanelsTopLeft size={14} aria-hidden="true" /> {text.open}
      </a>
    </nav>
  );
}
