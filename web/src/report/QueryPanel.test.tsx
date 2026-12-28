/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ApprovedSourceSelect, QueryPanel, QueryRows, mdxParameter, sqlParameter } from './QueryPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
const show = (ui: React.ReactNode) => act(async () => root.render(ui));
beforeEach(() => { host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

function Page({ readOnly = false }: { readOnly?: boolean }) {
  const [text, setText] = useState('SELECT * FROM T WHERE R = ');
  return <QueryPanel language="SQL" text={text} onChange={setText} readOnly={readOnly} parameters={[{ name: 'region', insert: sqlParameter('region') }]} onRun={() => {}} running={false} canRun={!readOnly} result={null} />;
}

it('inserts a parameter where the cursor is, as a placeholder that is bound', async () => {
  await show(<Page />);
  const area = host.querySelector('textarea')!;
  area.setSelectionRange(area.value.length, area.value.length);
  await act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'region')!.click());
  expect(area.value).toBe('SELECT * FROM T WHERE R = ${region}');
  expect(mdxParameter('Year', true)).toBe('Parameter("Year", NUMERIC, 0)');
  expect(mdxParameter('Region', false)).toBe('Parameter("Region", STRING, "")');
});

it('nothing can be changed or run when it is read-only', async () => {
  await show(<Page readOnly />);
  expect(host.querySelector('textarea')!.disabled).toBe(true);
  expect([...host.querySelectorAll('button')].every((b) => b.disabled)).toBe(true);
});

it('shows an empty value as null, and that there are more rows', async () => {
  await show(<QueryRows result={{ columns: [{ name: 'A' }, { name: 'B' }], rows: [['', null]], more: true }} />);
  expect([...host.querySelectorAll('td')].map((t) => t.textContent)).toEqual(['', 'null']);
  expect(host.textContent).toContain('1 row shown; the query returns more');
});

it('shows why a query failed and no rows from before', async () => {
  await show(<QueryRows result={{ columns: [{ name: 'A' }], rows: [['1']], error: 'Only one SELECT is allowed' }} />);
  expect(host.querySelector('[role=alert]')!.textContent).toBe('Only one SELECT is allowed');
  expect(host.querySelector('table')).toBeNull();
});

it('says when a report’s connection isn’t approved, but not while the list loads', async () => {
  const select = (loading: boolean) => show(<ApprovedSourceSelect label="Connection" what="connections" value="Old" onChange={() => {}} approved={[]} loading={loading} />);
  await select(true);
  expect(host.textContent).not.toContain('approved');
  await select(false);
  expect(host.textContent).toContain('Old (not approved)');
  expect(host.textContent).toContain('No connections are approved');
});
