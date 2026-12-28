/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CondRule } from '../lib/types';
import { RulesDialog, newRule, ruleProblem, rulesSummary } from './RulesDialog';

vi.mock('../components/ui', async (original) => ({
  ...(await original<typeof import('../components/ui')>()),
  Modal: ({ open = true, title, children, footer }: { open?: boolean; title: string; children: ReactNode; footer?: ReactNode }) => (open ? <div role="dialog" aria-label={title}>{children}{footer}</div> : null),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onApply = vi.fn<(r: CondRule[]) => void>();
const rules: CondRule[] = [{ id: 'a', kind: 'value', op: 'LT', values: [0.28], style: { color: '#c62828' } }, { id: 'b', kind: 'rank', rank: { dir: 'top', n: 1, percent: false }, style: { bold: true } }];
const show = (max?: number) => act(async () => root.render(
  <RulesDialog open title="Paid %" rules={rules} onApply={onApply} onCancel={() => {}} scopes={[{ value: '', label: 'The whole report' }]} scope="" max={max}
    sample={{ rows: [{ label: 'A', value: 0.2, text: '20%' }, { label: 'B', value: 0.3, text: '30%' }], note: 'South region' }} />));
const button = (name: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name)!;
const click = (b: HTMLElement) => act(async () => b.click());
const type = (label: string, v: string) => act(async () => {
  const box = host.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(box, v);
  box.dispatchEvent(new Event('input', { bubbles: true }));
});
beforeEach(() => { onApply.mockReset(); host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

it('shows the rules on the data, and gives them back in their new order', async () => {
  await show();
  const cells = [...host.querySelectorAll<HTMLElement>('table td:last-child')];
  expect(cells.map((c) => [c.style.color !== '', c.style.fontWeight])).toEqual([[true, ''], [false, '700']]);
  expect(host.textContent).toContain('South region');
  await click(button('Move down'));
  await click(button('Apply'));
  expect(onApply.mock.calls[0][0].map((r) => r.id)).toEqual(['b', 'a']);
});

it('an emptied number isn’t taken as 0', async () => {
  await show();
  await type('Value', '');
  expect(button('Apply').hasAttribute('disabled')).toBe(true);
  expect(host.textContent).toContain('Enter a number.');
  await type('Value', '-1.5');
  await click(button('Apply'));
  expect(onApply.mock.calls[0][0][0].values).toEqual([-1.5]);
});

it('adds no more rules than the report can take', async () => {
  await show(3);
  await click(button('Arrows'));
  expect(button('Add a rule').hasAttribute('disabled')).toBe(true);
  await click(button('Apply'));
  expect(onApply.mock.calls[0][0].map((r) => r.kind)).toEqual(['value', 'rank', 'icons']);
});

it('says in a few words which rules a column has, and what is wrong with one', () => {
  expect(rulesSummary(undefined)).toBe('None');
  expect(rulesSummary([rules[0]])).toBe('1 rule: below 0.28');
  expect(rulesSummary([...rules, newRule('icons')])).toBe('3 rules: below 0.28, top 1, arrows');
  expect(ruleProblem({ id: 'x', kind: 'value', op: 'BETWEEN', values: [5, 1] })).toContain('smaller');
  expect(ruleProblem({ id: 'x', kind: 'rank', rank: { dir: 'top', n: 120, percent: true } })).toContain('100');
  expect(ruleProblem({ id: 'x', kind: 'rank', rank: { dir: 'top', n: 120, percent: false } })).toBeNull();
});
