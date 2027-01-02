/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DateInput, formatDay, monthGrid } from './DateInput';
import { setLanguage } from '../lib/i18n';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
  setLanguage('en-US');
});

const button = (name: RegExp | string) =>
  [...document.querySelectorAll('button')].find((b) => (typeof name === 'string' ? b.getAttribute('aria-label') === name : name.test(b.getAttribute('aria-label') ?? '')))!;

function open(label: string, onChange: (v: string) => void = () => {}) {
  act(() => root.render(<DateInput value="2026-03-05" onChange={onChange} label={label} />));
  act(() => {
    button(new RegExp(label)).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    button(new RegExp(label)).click();
  });
}

describe('DateInput (CWBA-1463)', () => {
  it('lays out a month from the locale’s first day of the week', () => {
    // March 2026 starts on a Sunday
    expect(monthGrid(2026, 2, 0).slice(0, 2)).toEqual([1, 2]);
    expect(monthGrid(2026, 2, 1).slice(0, 7)).toEqual([null, null, null, null, null, null, 1]);
    expect(monthGrid(2026, 1, 1).length % 7).toBe(0);
  });

  it('shows the month and day names in the chosen language; Japanese weeks start on Sunday', () => {
    setLanguage('ja');
    expect(formatDay('2026-03-05')).toBe('2026/03/05');
    const onChange = vi.fn();
    open('開始', onChange);
    const month = document.querySelector('select') as HTMLSelectElement;
    expect(month.selectedOptions[0]!.textContent).toBe('3月');
    expect([...month.options].map((o) => o.textContent).slice(0, 2)).toEqual(['1月', '2月']);
    expect(document.querySelector('th')!.getAttribute('abbr')).toBe('日曜日');
    act(() => button('2026/03/09').click());
    expect(onChange).toHaveBeenCalledWith('2026-03-09');
  });

  it('starts the week on Monday in German', () => {
    setLanguage('de-DE');
    open('Von');
    expect(document.querySelector('th')!.getAttribute('abbr')).toBe('Montag');
    expect((document.querySelector('select') as HTMLSelectElement).selectedOptions[0]!.textContent).toBe('März');
  });
});
