/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetLanguage } from '../lib/i18n';
import { AppHeader, KIND_META } from './AppHeader';
import { ErrorBox } from './ui';

/* CWBA-451: the parts every Studio page shares, in German. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  resetLanguage('en');
});

const header = () => (
  <AppHeader kind="report" title="Umsatz" path={null} dirty mode="edit" onMode={() => {}} onOpen={() => {}} onSave={() => {}} onSaveAs={() => {}} onSchedule={() => {}} />
);
const labels = () => [...host.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));

describe('shared Studio components in German (CWBA-451)', () => {
  it('the header', async () => {
    resetLanguage('de');
    await act(async () => root.render(header()));
    expect(host.textContent).toContain('Ungespeicherter Bericht');
    expect(host.textContent).toContain('Bearbeiten');
    expect(labels()).toEqual(expect.arrayContaining(['Neu', 'Öffnen…', 'Speichern (Strg+S)', 'Speichern unter…', 'Zeitplan…']));
    expect(KIND_META.dashboard.label).toBe('Dashboard');
    expect(KIND_META.analysis.label).toBe('Analyse');
  });

  it('stays English for English and for languages without texts', async () => {
    resetLanguage('ja');
    await act(async () => root.render(header()));
    expect(host.textContent).toContain('Unsaved report');
    expect(labels()).toContain('Save as…');
  });

  it('an error', async () => {
    resetLanguage('de');
    await act(async () => root.render(<ErrorBox error={new Error('boom')} />));
    expect(host.textContent).toContain('Etwas ist schiefgegangen');
  });
});
