/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { buildChart } from './chart';
import { ensureRegionMap, getRegionNames, regionMapCountries, regionMapId, toRegionName } from './geo';
import type { PivotModel } from './pivot';
import type { AnalysisOptions } from './types';

/* CWBA-794: region maps of any country, point maps by latitude and longitude, and the size of the geo files. */

// every country's file as text, read the way the build reads it
const FILES = import.meta.glob<string>('../geo/admin1/*.json', { query: '?raw', import: 'default', eager: true });
const gzipped = async (text: string) => (await new Response(new Response(text).body!.pipeThrough(new CompressionStream('gzip'))).arrayBuffer()).byteLength;
const row = (c: string, values: (number | null)[]) => ({ kind: 'data', headers: [{ caption: c, member: { u: c, c } }], values });
const model = (rows: ReturnType<typeof row>[], measures: string[]) =>
  ({ rowLevels: [{ level: 'l', caption: 'Place' }], columns: measures.map((m, i) => ({ key: `c${i}`, path: [], measure: { caption: m }, measureIndex: i })), rows }) as unknown as PivotModel;
const opts = (o: Partial<AnalysisOptions> = {}) => ({ palette: 'studio', legend: 'none', dataLabels: false, ...o }) as unknown as AnalysisOptions;

describe('geo files (CWBA-794)', () => {
  it('has one file per country, within the 600 KB gzipped cap', async () => {
    const texts = Object.values(FILES);
    expect(texts.length).toBeGreaterThan(200);
    expect(regionMapCountries()).toContain('DE');
    const gz = (await Promise.all(texts.map(gzipped))).reduce((a, b) => a + b, 0);
    expect(gz).toBeLessThan(600 * 1024);
    // no single country is large
    expect(Math.max(...texts.map((x) => x.length))).toBeLessThan(200 * 1024);
  });

  it('loads a country’s regions and matches captions by name or ISO code', async () => {
    expect(await ensureRegionMap('de')).toBe(true);
    expect(await ensureRegionMap('XX')).toBe(false);
    expect(getRegionNames('DE')).toContain('Bavaria');
    expect(getRegionNames('DE')).toHaveLength(16);
    expect(toRegionName('BAVARIA', 'DE')).toBe('Bavaria');
    expect(toRegionName('DE-BY', 'DE')).toBe('Bavaria');
    expect(toRegionName('by', 'de')).toBe('Bavaria');
    expect(toRegionName('Atlantis', 'DE')).toBe('Atlantis');
    expect(regionMapId('de')).toBe('admin1-DE');
  });
});

describe('map charts (CWBA-794)', () => {
  it('colours a country’s regions and lists the ones not on the map', async () => {
    await ensureRegionMap('DE');
    const built = buildChart(model([row('DE-BY', [5]), row('Hesse', [3]), row('Atlantis', [1])], ['Sales']), 'regionmap', opts({ mapCountry: 'DE' }));
    const series = (built.option.series as { map: string; data: { name: string; value: number }[] }[])[0];
    expect(series.map).toBe('admin1-DE');
    expect(series.data.map((d) => [d.name, d.value])).toEqual([['Bavaria', 5], ['Hesse', 3]]);
    expect((built.option.title as { text: string }).text).toContain('Atlantis');
    // no country chosen: a hint instead of a map
    expect((buildChart(model([row('x', [1])], ['Sales']), 'regionmap', opts()).option.title as { text: string }).text).toMatch(/country/);
  });

  it('places points by latitude and longitude, sized by a third measure', () => {
    const built = buildChart(model([row('Berlin', [52.5, 13.4, 900]), row('Lima', [-12, -77, 100]), row('Nowhere', [95, 0, 1])], ['Lat', 'Lon', 'Sales']), 'pointmap', opts());
    const s = (built.option.series as { coordinateSystem: string; data: { name: string; value: number[] }[] }[])[0];
    expect(s.coordinateSystem).toBe('geo');
    expect(s.data.map((d) => [d.name, d.value])).toEqual([['Berlin', [13.4, 52.5, 900]], ['Lima', [-77, -12, 100]]]);
    expect((built.option.geo as { map: string }).map).toBe('world');
    expect((buildChart(model([row('Berlin', [52.5])], ['Lat']), 'pointmap', opts()).option.title as { text: string }).text).toMatch(/latitude/);
  });
});
