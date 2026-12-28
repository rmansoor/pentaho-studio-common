/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ParameterFields, controlOptions, type ParameterSettings } from './ParameterFields';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const check = vi.fn<(f: string) => Promise<string>>();
function Page() {
  const [v, setV] = useState<ParameterSettings>({ label: 'Region', control: 'own-control', multi: true, required: false, formula: '' });
  return <><output>{JSON.stringify(v)}</output><ParameterFields value={v} onChange={(p) => setV({ ...v, ...p })} controls={[['dropdown', 'Drop-down']]} checkFormula={check} /></>;
}
const type = async (text: string) => {
  await act(async () => {
    const box = host.querySelector<HTMLInputElement>('input[aria-label="Default formula"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, text);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // in steps: React applies what a timer or an answer changed only when an act ends
  for (let i = 0; i < 12; i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
};
beforeEach(async () => {
  check.mockReset();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root.render(<QueryClientProvider client={new QueryClient()}><Page /></QueryClientProvider>));
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

it('keeps a control it doesn’t know', () => {
  expect(controlOptions([['dropdown', 'Drop-down']], 'own-control').map((o) => o.value)).toEqual(['', 'dropdown', 'own-control']);
  expect(controlOptions([['dropdown', 'Drop-down']], 'dropdown')).toHaveLength(2);
  expect(host.querySelector('output')!.textContent).toContain('own-control');
});

it('says what a default formula gives now, or why it can’t be used', async () => {
  check.mockResolvedValueOnce('Today this is: 2026-12-01');
  await type('TODAY()');
  expect(host.textContent).toContain('Today this is: 2026-12-01');
  check.mockRejectedValueOnce(new Error('Unknown function'));
  await type('TODAYS()');
  expect(host.querySelector('[role=alert]')!.textContent).toBe('Unknown function');
  expect(host.textContent).not.toContain('Today this is');
  await type('');
  expect(host.querySelector('[role=alert]')).toBeNull();
  expect(check).toHaveBeenCalledTimes(2);
});
