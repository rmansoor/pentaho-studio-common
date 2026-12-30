/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { choiceKey, displayNames, pickerSections, usefulDescription, type DataChoice, type DatasetItem } from './dataPicker';
import type { CubeRef, ModelRef } from './types';

/* CWBA-830: the data picker every Studio tool shares. */

const models: ModelRef[] = [
  { domain: 'steel-wheels.xmi', model: 'BV_ORDERS', name: 'Orders', description: 'BM_MODEL' },
  { domain: 'sample-data.xmi', model: 'BV_ORDERS', name: 'Orders', description: 'Orders with their lines and customers' },
  { domain: 'sample-data.xmi', model: 'BV_HR', name: 'Human resources' },
];
const cubes: CubeRef[] = [
  { catalog: 'SteelWheels', cube: 'SteelWheelsSales' },
  { catalog: 'SampleData', cube: 'Quadrant Analysis' },
  { catalog: 'Sales lake', cube: 'Sales' },
];
const datasets: DatasetItem[] = [
  { id: 'd1', name: 'Sales', published: { domainId: 'sales-lake.xmi', catalogName: 'Sales lake' }, certification: { by: 'pat', at: '2026-12-01' } },
  { id: 'd2', name: 'Draft', published: null },
];
const base = { datasets, models, cubes, used: [], onlyCertified: false, search: '' };

describe('pickerSections', () => {
  it('groups all data by its model or catalog, without .xmi', () => {
    const s = pickerSections(base);
    expect(s.groups.map((g) => [g.label, g.items.length])).toEqual([
      ['sample-data', 2],
      ['SampleData', 1],
      ['steel-wheels', 1],
      ['SteelWheels', 1],
    ]);
  });

  it('offers only what the tool can use: Analysis gets cubes and datasets with a cube, Reporting tables', () => {
    const analysis = pickerSections({ ...base, kinds: ['dataset', 'cube'] });
    expect(analysis.models).toEqual([]);
    expect(analysis.cubes.map((c) => c.kind === 'cube' && c.cube.cube)).toEqual(['SteelWheelsSales', 'Quadrant Analysis']);
    // the dataset publishes the Sales lake cube: it is offered as the dataset, not twice
    expect(analysis.certified.map(choiceKey)).toEqual(['d:d1']);
    const reporting = pickerSections({ ...base, datasets: [], kinds: ['model'] });
    expect(reporting.cubes).toEqual([]);
    expect(reporting.models).toHaveLength(3);
  });

  it('lists a published dataset the tool can’t use, with why, instead of dropping it (CWBA-1039)', () => {
    const noCube: DatasetItem = { id: 'd3', name: 'Reviews', published: { domainId: 'sample-data.xmi', catalogName: 'Reviews' } };
    const input = { ...base, datasets: [...datasets, noCube] };
    const analysis = pickerSections({ ...input, kinds: ['dataset', 'cube'] });
    expect(analysis.unusable).toEqual([{ dataset: noCube, reason: 'noCube' }]);
    // the server's reason, when it gives one (CWBA-1271)
    const why = (reason: string) => pickerSections({ ...base, datasets: [{ ...noCube, published: { ...noCube.published!, analysis: { available: false, reason } } }], kinds: ['dataset', 'cube'] }).unusable[0]!.reason;
    expect(why('ROW_SECURITY')).toBe('rowSecurity');
    expect(why('NO_MEASURES')).toBe('noMeasures');
    expect(why('SOMETHING_NEW')).toBe('noCube');
    expect([...analysis.certified, ...analysis.others].map(choiceKey)).toEqual(['d:d1']);
    // Dashboards and Reporting read its model: usable there
    const dashboards = pickerSections({ ...input, kinds: ['dataset', 'model', 'cube'] });
    expect(dashboards.unusable).toEqual([]);
    expect(dashboards.others.map(choiceKey)).toEqual(['d:d3']);
    // a tool reading models, and the model isn't readable: listed, with a general reason
    const tables = pickerSections({ ...input, models: [], kinds: ['dataset', 'model'] });
    expect(tables.unusable.map((u) => [u.dataset.id, u.reason])).toEqual([['d1', 'notAvailable'], ['d3', 'notAvailable']]);
    // the same filters as the other sections
    expect(pickerSections({ ...input, kinds: ['dataset', 'cube'], onlyCertified: true }).unusable).toEqual([]);
    expect(pickerSections({ ...input, kinds: ['dataset', 'cube'], search: 'zzz' }).unusable).toEqual([]);
  });

  it('finds by name, model or catalog, whatever the case or accents', () => {
    expect(pickerSections({ ...base, search: 'STEEL' }).groups.map((g) => g.label)).toEqual(['steel-wheels', 'SteelWheels']);
    expect(pickerSections({ ...base, search: 'résources' }).models).toHaveLength(1);
    expect(pickerSections({ ...base, search: 'resources' }).models).toHaveLength(1);
  });

  it('lists a not yet published dataset apart, and only certified ones when asked', () => {
    expect(pickerSections(base).unpublished.map((d) => d.id)).toEqual(['d2']);
    expect(pickerSections({ ...base, onlyCertified: true }).unpublished).toEqual([]);
  });
});

describe('names and descriptions', () => {
  it('adds the model to a name that repeats, and only then', () => {
    const all: DataChoice[] = models.map((model) => ({ kind: 'model', model }));
    const names = displayNames(all);
    expect(all.map((c) => names.get(choiceKey(c)))).toEqual(['Orders · steel-wheels', 'Orders · sample-data', 'Human resources']);
  });

  it('hides generated or repeated descriptions', () => {
    expect(usefulDescription('BM_MODEL')).toBeNull();
    expect(usefulDescription('MODEL_1')).toBeNull();
    expect(usefulDescription('  ')).toBeNull();
    expect(usefulDescription('Orders', 'orders')).toBeNull();
    expect(usefulDescription('Orders with their lines', 'Orders')).toBe('Orders with their lines');
  });
});
