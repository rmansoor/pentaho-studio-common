/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataPicker } from './DataPicker';
import { FileDialog } from './FileDialog';
import { resetCanCreateContent } from '../lib/permissions';
import type { DataChoice } from '../lib/dataPicker';

/* CWBA-830: the data picker and the file dialog every Studio tool shares. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let mayCreate = 'true';
let datasetList: unknown[] = [];
let editable: Record<string, number | boolean> = {};
const accessAsked: string[] = [];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const TREE: Record<string, { name: string; folder: boolean }[]> = {
  '/home/suzy': [
    { name: 'Reports', folder: true },
    { name: 'Sales.xview', folder: false },
    { name: 'notes.txt', folder: false },
  ],
  '/home/suzy/Reports': [],
  '/public': [{ name: 'Steel Wheels', folder: true }],
  '/public/Steel Wheels': [],
};
const pathOf = (id: string) => '/' + decodeURIComponent(id).split(':').filter(Boolean).join('/');

beforeEach(() => {
  mayCreate = 'true';
  datasetList = [];
  editable = {};
  accessAsked.length = 0;
  resetCanCreateContent();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const url = String(input);
      if (url.includes('isauthorized')) return new Response(mayCreate);
      if (url.includes('/api/session/userName')) return new Response('suzy');
      if (url.includes('/olap/cubes'))
        return json([
          { catalog: 'SteelWheels', cube: 'SteelWheelsSales' },
          { catalog: 'SampleData', cube: 'Sales' },
          { catalog: 'Lake', cube: 'Sales' },
        ]);
      if (url.includes('/meta/models')) return json([]);
      const access = /\/data-access\/api\/v2\/datasets\/([^/?]+)\/access/.exec(url);
      if (access) {
        const id = decodeURIComponent(access[1]!);
        accessAsked.push(id);
        const e = editable[id];
        return typeof e === 'number' ? json({ code: 'not-found' }, e) : json({ canEdit: e === true });
      }
      if (url.includes('/data-access/api/v2/datasets')) return json({ datasets: datasetList });
      const tree = /\/api\/repo\/files\/([^/]+)\/tree/.exec(url);
      if (tree) {
        const folder = pathOf(tree[1]!);
        return json({ file: { name: folder, path: folder, folder: true }, children: (TREE[folder] ?? []).map((f) => ({ file: { ...f, path: `${folder}/${f.name}` } })) });
      }
      return new Response('en_US');
    }),
  );
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const settle = async () => {
  for (let i = 0; i < 6; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
};
const render = async (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>));
  await settle();
};
const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const byText = (sel: string, text: string | RegExp) => all(sel).find((e) => (typeof text === 'string' ? e.textContent?.trim() === text : text.test(e.textContent ?? '')));
const click = async (el: HTMLElement | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.click());
  await settle();
};
const type = async (input: HTMLInputElement, value: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
};

describe('DataPicker', () => {
  it('groups data by catalog, says Data rather than Cube, and names repeats by their catalog', async () => {
    const picked: DataChoice[] = [];
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={(c) => void picked.push(c)} preview={false} />);
    const groups = all('[role="listbox"] [role="group"]').map((g) => [g.getAttribute('aria-label'), all('[role="option"]').filter((o) => g.contains(o)).map((o) => o.querySelector('.font-medium')!.textContent)]);
    expect(groups).toEqual([
      ['Lake', ['Sales · Lake']],
      ['SampleData', ['Sales · SampleData']],
      ['SteelWheels', ['SteelWheelsSales']],
    ]);
    expect(document.body.textContent).not.toMatch(/cube/i);
    // keyboard: down picks the first, Enter uses it
    const list = document.querySelector<HTMLElement>('[role="listbox"]')!;
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
    expect(all('[role="option"]')[0]!.getAttribute('aria-selected')).toBe('true');
    await act(async () => list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    await settle();
    expect(picked).toEqual([{ kind: 'cube', cube: { catalog: 'Lake', cube: 'Sales' } }]);
  });

  it('searches, and says when nothing matches', async () => {
    await render(<DataPicker open onClose={() => {}} kinds={['cube']} onPick={() => {}} preview={false} />);
    await type(document.querySelector<HTMLInputElement>('input[aria-label="Search data"]')!, 'steel');
    expect(all('[role="option"]').map((o) => o.querySelector('.font-medium')!.textContent)).toEqual(['SteelWheelsSales']);
    await type(document.querySelector<HTMLInputElement>('input[aria-label="Search data"]')!, 'zzz');
    expect(document.body.textContent).toContain('Nothing matches.');
  });
});

/* CWBA-1039: a published dataset Analysis can't use is listed with why, not dropped. */
describe('DataPicker: datasets a tool can’t use', () => {
  const review = { id: 'ds-review', name: 'review-sales', published: { domainId: 'review-sales.xmi', catalogName: 'review-sales' } };
  const analysable = { id: 'ds-lake', name: 'Lake sales', published: { domainId: 'lake.xmi', catalogName: 'Lake' } };

  it('lists a dataset without a cube under “Can’t be used here”, with a link for those who may change it', async () => {
    datasetList = [analysable, review];
    editable = { 'ds-review': true };
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={() => {}} preview={false} />);
    const rows = all('[data-testid="unusable-dataset"]');
    expect(rows.map((r) => r.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['review-salesNothing to analyse: its model has no measures. Open in Datasets']);
    expect(byText('h3', 'Can’t be used here')).toBeTruthy();
    expect(rows[0]!.querySelector('a')!.getAttribute('href')).toBe('/pentaho/console/datasets/ds-review');
    expect(all('[role="option"]').map((o) => o.textContent)).not.toContainEqual(expect.stringContaining('review-sales'));
    expect(all('[role="option"]').some((o) => o.textContent?.includes('Lake sales'))).toBe(true);
    expect(document.body.textContent).not.toMatch(/cube/i);
    // asked for this row only: the usable dataset isn't asked about
    expect(accessAsked).toEqual(['ds-review']);
  });

  it('asks the owner instead when the server says the user may not change it, or can’t say', async () => {
    datasetList = [review, { ...review, id: 'ds-old', name: 'old server' }];
    editable = { 'ds-review': false, 'ds-old': 404 };
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={() => {}} preview={false} />);
    const rows = all('[data-testid="unusable-dataset"]');
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.querySelector('a')).toBeNull();
      expect(row.textContent).toContain('Ask the dataset’s owner to add a measure.');
    }
  });
});

describe('DataPicker as a list in another dialog', () => {
  it('reports each selection at once, shows the caller’s selection, and has no buttons', async () => {
    const selected: DataChoice[] = [];
    const value: DataChoice = { kind: 'cube', cube: { catalog: 'SteelWheels', cube: 'SteelWheelsSales' } };
    await render(<DataPicker open onClose={() => {}} kinds={['cube']} onSelect={(c) => void selected.push(c)} value={value} preview={false} />);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(all('section button').filter((b) => /Use this data|Cancel/.test(b.textContent ?? ''))).toEqual([]);
    expect(all('[role="option"][aria-selected="true"]').map((o) => o.querySelector('.font-medium')!.textContent)).toEqual(['SteelWheelsSales']);
    await click(all('[role="option"]')[0]);
    expect(selected).toEqual([{ kind: 'cube', cube: { catalog: 'Lake', cube: 'Sales' } }]);
  });
});

describe('FileDialog', () => {
  const save = (onChoose: (p: string) => void | Promise<unknown>, initialPath?: string) =>
    render(<FileDialog open onOpenChange={() => {}} mode="save" extensions={['xview']} title="Save as" initialPath={initialPath} defaultName="Sales" onChoose={onChoose} />);
  const saveButton = () => byText('button', 'Save') as HTMLButtonElement;
  const nameInput = () => document.querySelector<HTMLInputElement>('input[placeholder]')!;

  it('shows the folder as a breadcrumb and a tree, with a sentence-case name label', async () => {
    await save(() => {});
    expect(all('nav[aria-label="Folder path"] li').map((l) => l.textContent?.replace('/', '').trim())).toEqual(['Home', 'suzy']);
    expect(all('[role="treeitem"] > div .truncate').map((e) => e.textContent)).toEqual(['Home', 'Reports', 'Public']);
    expect(byText('label', 'File name')).toBeTruthy();
    await click(byText('[role="tree"] button', 'Reports'));
    expect(document.querySelector('[aria-current="location"]')!.textContent).toBe('Reports');
  });

  it('asks before replacing a file of the same name', async () => {
    const onChoose = vi.fn();
    await save(onChoose);
    await click(saveButton());
    expect(onChoose).not.toHaveBeenCalled();
    expect(document.querySelector('[role="alertdialog"]')!.textContent).toContain('Replace “Sales.xview”?');
    await click(byText('[role="alertdialog"] button', 'Replace'));
    expect(onChoose).toHaveBeenCalledWith('/home/suzy/Sales.xview');
  });

  it('saves the same file again without asking', async () => {
    const onChoose = vi.fn();
    await save(onChoose, '/home/suzy/Sales.xview');
    await click(saveButton());
    expect(onChoose).toHaveBeenCalledWith('/home/suzy/Sales.xview');
  });

  it('explains a name it can’t take', async () => {
    await save(() => {});
    await type(nameInput(), 'a/b');
    expect(document.body.textContent).toContain('A name can’t contain');
    expect(saveButton().disabled).toBe(true);
  });

  it('keeps the name and says why when the server refuses the folder', async () => {
    const { ApiError } = await import('../lib/api');
    const onOpenChange = vi.fn();
    await render(
      <FileDialog open onOpenChange={onOpenChange} mode="save" extensions={['xview']} title="Save as" defaultName="Q4" onChoose={() => Promise.reject(new ApiError(403, 'Forbidden'))} />,
    );
    await click(saveButton());
    expect(document.querySelector('[role="alert"]')!.textContent).toContain('You can’t save in this folder');
    expect(nameInput().value).toBe('Q4');
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it('without Create Content, Save is off with the reason (explore only)', async () => {
    mayCreate = 'false';
    await save(() => {});
    expect(saveButton().disabled).toBe(true);
    expect(document.body.textContent).toContain('saving needs the Create Content permission');
  });
});
