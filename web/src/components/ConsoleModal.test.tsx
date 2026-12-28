/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { Modal } from './ui';
import { notifyConsoleModal } from '../lib/consoleModal';

const realParent = Object.getOwnPropertyDescriptor(window, 'parent');
afterEach(() => {
  if (realParent) Object.defineProperty(window, 'parent', realParent);
  document.body.innerHTML = '';
});

function inConsole() {
  const notify = vi.fn();
  Object.defineProperty(window, 'parent', { configurable: true, value: { mantle_notifyGlasspaneListeners: notify } });
  return notify;
}

// CWBA-829: the console dims and blocks its chrome while a Studio dialog is open.
it('tells the console when a dialog opens and closes, once each', async () => {
  const notify = inConsole();
  const box = document.createElement('div');
  document.body.appendChild(box);
  const root = createRoot(box);
  const show = (open: boolean) => act(async () => root.render(<Modal open={open} onOpenChange={() => {}} title="Save">body</Modal>));
  await show(false);
  expect(notify).not.toHaveBeenCalled();
  await show(true);
  await show(true);
  expect(notify.mock.calls).toEqual([[true]]);
  await show(false);
  expect(notify.mock.calls).toEqual([[true], [false]]);
  await show(true);
  await act(async () => root.unmount()); // closing the tool with the dialog open
  expect(notify.mock.calls).toEqual([[true], [false], [true], [false]]);
});

it('does nothing outside the console', () => {
  expect(() => notifyConsoleModal(true)).not.toThrow(); // jsdom: the window is its own parent
  Object.defineProperty(window, 'parent', {
    configurable: true,
    get() {
      throw new DOMException('Blocked a frame from accessing a cross-origin frame', 'SecurityError');
    },
  });
  expect(() => notifyConsoleModal(true)).not.toThrow();
  Object.defineProperty(window, 'parent', { configurable: true, value: {} });
  expect(() => notifyConsoleModal(false)).not.toThrow();
});
