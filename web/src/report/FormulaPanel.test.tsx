/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FormulaPanel, fieldRef, quoteFieldRefs, useFormulaCheck, type FormulaCatalog, type FormulaCheck, type FormulaField } from './FormulaPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const fn = (name: string, restricted?: string) => ({ name, description: `${name} of values`, parameters: [{ name: 'a', mandatory: true }, { name: 'b', mandatory: true }, { name: 'c', mandatory: false }], repeats: false, ...(restricted ? { restricted } : {}) });
const catalog: FormulaCatalog = { count: 2, categories: [{ name: 'Math', functions: [fn('MOD')] }, { name: 'Database', functions: [fn('SINGLEVALUEQUERY', 'It runs a query.')] }] };
let host: HTMLDivElement;
let root: Root;
let check: ReturnType<typeof vi.fn<(f: string) => Promise<FormulaCheck>>>;

function Page({ equals, fields = [{ name: 'PAID', label: 'Paid' }] }: { equals: boolean; fields?: FormulaField[] }) {
  const [text, setText] = useState('');
  const state = useFormulaCheck(text, true, check);
  return <><output>{state.problem ?? 'ready'}</output><FormulaPanel text={text} onChange={setText} state={state} catalog={catalog} fields={fields} leadingEquals={equals} /></>;
}
const show = (equals = false, fields?: FormulaField[]) => act(async () => root.render(<QueryClientProvider client={new QueryClient()}><Page equals={equals} fields={fields} /></QueryClientProvider>));
const area = () => host.querySelector('textarea')!;
const status = () => host.querySelector('output')!.textContent;
const button = (name: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === name);
const option = (name: string) => [...host.querySelectorAll<HTMLElement>('[role=option]')].find((b) => b.textContent === name)!;
// in steps: React applies what a timer or an answer changed only when an act ends
const settle = async () => { for (let i = 0; i < 10; i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); }); };

beforeEach(() => {
  check = vi.fn(async (): Promise<FormulaCheck> => ({ ok: true }));
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

it('can be saved only once the server found the text as it is now valid', async () => {
  await show();
  expect(status()).toBe('Enter a formula.');
  await act(async () => button('Paid')!.click());
  expect(area().value).toBe('[PAID]');
  expect(status()).toBe('Checking…');
  await settle();
  expect(status()).toBe('ready');
  check.mockResolvedValue({ ok: false, error: { message: 'Unknown field', start: 0, end: 6 } });
  await act(async () => button('Paid')!.click());
  expect(status()).toBe('Checking…');
  await settle();
  expect(status()).toBe('Unknown field');
  expect(host.querySelector('mark')?.textContent).toBe('[PAID]');
});

it('can’t be saved when the check itself fails', async () => {
  check.mockRejectedValue(new Error('no connection'));
  await show();
  await act(async () => button('Paid')!.click());
  await settle();
  expect(status()).toContain('couldn’t be checked: no connection');
});

it('inserts a function with its arguments and the cursor at the first, and "=" where formulas start with it', async () => {
  await show(true);
  await act(async () => option('MOD').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
  expect(area().value).toBe('=MOD(; )');
  await act(async () => { await new Promise((r) => requestAnimationFrame(r)); });
  expect(area().selectionStart).toBe('=MOD('.length);
});

it('doesn’t insert a function the server refuses, and says why', async () => {
  await show();
  await act(async () => option('SINGLEVALUEQUERY').click());
  await act(async () => option('SINGLEVALUEQUERY').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
  expect(area().value).toBe('');
  expect(host.textContent).toContain('It runs a query.');
  expect(button('Insert')).toBeUndefined();
});

const MDX = ['[Measures].[Margin]', '[Procedure].[Procedure Category]', 'PAID'];

it('refers to a field by [name], quoted when the name has brackets or quotes (MDX fields)', () => {
  expect(fieldRef('PAID')).toBe('[PAID]');
  expect(fieldRef('Customer Name')).toBe('[Customer Name]');
  expect(fieldRef('[Measures].[Margin]')).toBe('["[Measures].[Margin]"]');
  expect(fieldRef('say "hi"')).toBe('["say ""hi"""]');
});

it('quotes MDX field names written bare, and leaves strings and quoted references alone', () => {
  expect(quoteFieldRefs('=[Measures].[Margin] / [PAID]', MDX)).toBe('=["[Measures].[Margin]"] / [PAID]');
  expect(quoteFieldRefs('=[[Measures].[Margin]] * 2', MDX)).toBe('=["[Measures].[Margin]"] * 2');
  expect(quoteFieldRefs('=["[Measures].[Margin]"] & "[Measures].[Margin]"', MDX)).toBe('=["[Measures].[Margin]"] & "[Measures].[Margin]"');
  expect(quoteFieldRefs('=IF([Procedure].[Procedure Category] = "Lab"; [Measures].[Margin]; 0)', MDX))
    .toBe('=IF(["[Procedure].[Procedure Category]"] = "Lab"; ["[Measures].[Margin]"]; 0)');
  expect(quoteFieldRefs('=[Measures].[Other]', MDX)).toBe('=[Measures].[Other]');
  expect(quoteFieldRefs('=[PAID] * 2', ['PAID'])).toBe('=[PAID] * 2');
});

it('inserts an MDX field in the form that parses, and fixes one typed bare when leaving the text', async () => {
  await show(true, [{ name: '[Measures].[Margin]' }, { name: 'PAID', label: 'Paid' }]);
  await act(async () => { button('[Measures].[Margin]')!.click(); });
  expect(area().value).toBe('=["[Measures].[Margin]"]');
  // the box doesn't have the focus: the next field goes at the end, not before the "="
  await act(async () => { area().blur(); });
  await act(async () => { button('Paid')!.click(); });
  expect(area().value).toBe('=["[Measures].[Margin]"][PAID]');
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  await act(async () => { set.call(area(), '=[Measures].[Margin] * 2'); area().dispatchEvent(new Event('input', { bubbles: true })); });
  await act(async () => { area().focus(); area().blur(); });
  expect(area().value).toBe('=["[Measures].[Margin]"] * 2');
});

