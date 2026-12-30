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
  const noMeasures = { available: false, reason: 'NO_MEASURES' };
  const review = { id: 'ds-review', name: 'review-sales', published: { domainId: 'review-sales.xmi', catalogName: 'review-sales', analysis: noMeasures } };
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

  it('says “Row security” for a dataset kept out of analysis by its row rules, with no link and nothing asked (CWBA-1271)', async () => {
    const secured = { id: 'ds-retail', name: 'Retail: sales by customer region', published: { domainId: 'r.xmi', catalogName: 'Retail: sales', analysis: { available: false, reason: 'ROW_SECURITY' } } };
    datasetList = [secured];
    editable = { 'ds-retail': true };
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={() => {}} preview={false} />);
    const rows = all('[data-testid="unusable-dataset"]');
    expect(rows.map((r) => r.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Retail: sales by customer regionRow security: an analysis would show every row. Use it in a report.',
    ]);
    expect(rows[0]!.querySelector('a')).toBeNull();
    expect(accessAsked).toEqual([]);
    expect(document.body.textContent).not.toContain('no measures');
  });

  it('says only “Not offered for analysis” when the server doesn’t say why (older data-access)', async () => {
    datasetList = [{ ...review, published: { domainId: 'review-sales.xmi', catalogName: 'review-sales' } }];
    editable = { 'ds-review': false };
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={() => {}} preview={false} />);
    expect(all('[data-testid="unusable-dataset"]').map((r) => r.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'review-salesNot offered for analysis. Ask the dataset’s owner.',
    ]);
  });
});

describe('DataPicker: one list (CWBA-1271)', () => {
  const lake = { id: 'ds-lake', name: 'Lake sales', published: { domainId: 'lake.xmi', catalogName: 'Lake' }, certification: { by: 'pat', at: '2026-12-01' } };
  const orders = { id: 'ds-orders', name: 'Orders', published: { domainId: 'o.xmi', catalogName: 'Orders' } };
  const draft = { id: 'ds-draft', name: 'Draft', published: null };
  const secured = { id: 'ds-sec', name: 'Secured', published: { domainId: 's.xmi', catalogName: 'Secured', analysis: { available: false, reason: 'ROW_SECURITY' } } };
  const groupsShown = () => all('[role="group"]').map((g) => g.getAttribute('aria-label'));

  it('lists datasets and data sources together, without the Datasets / All data switch', async () => {
    datasetList = [lake, orders, draft, secured];
    // Orders has no cube on this server, but it isn't marked: it is listed apart as well
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={() => {}} preview={false} oneList />);
    expect(document.querySelector('[role="tablist"]')).toBeNull();
    expect(groupsShown()).toEqual(['Certified datasets', 'SampleData', 'SteelWheels']);
    expect(byText('div', 'Data sources')).toBeTruthy();
    const options = all('[role="option"]').map((o) => o.textContent ?? '');
    expect(options[0]).toContain('Lake sales');
    // the Lake catalog is the dataset's: offered once, as the dataset
    expect(options.filter((o) => o.includes('Sales'))).toHaveLength(2);
    expect(byText('h3', 'Not published yet')).toBeTruthy();
    expect(all('[data-testid="unusable-dataset"]').map((r) => r.textContent?.trim().split('.')[0])).toEqual(['OrdersNot offered for analysis', 'SecuredRow security: an analysis would show every row']);
  });

  it('searches across datasets and data sources', async () => {
    datasetList = [lake, orders];
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={() => {}} preview={false} oneList />);
    await type(document.querySelector('input')!, 'steel');
    expect(all('[role="option"]').map((o) => o.textContent)).toEqual([expect.stringContaining('SteelWheelsSales')]);
    await type(document.querySelector('input')!, 'zzz');
    expect(document.body.textContent).toContain('Nothing matches.');
  });

  it('keeps the switch where one list isn’t asked for (Reporting, Dashboards)', async () => {
    datasetList = [lake];
    await render(<DataPicker open onClose={() => {}} kinds={['dataset', 'cube']} onPick={() => {}} preview={false} />);
    expect(document.querySelector('[role="tablist"]')).toBeTruthy();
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
