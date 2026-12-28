/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { MetaColumn, ReportSpec } from '../lib/types';
import { drillHref, urlFilters } from './drill';

describe('drill links (CWBA-101)', () => {
  it('builds the target URL with encoded row values', () => {
    const v = (f: string) => ({ T: 'APAC', C: "Côte d'Ivoire & co" })[f];
    expect(drillHref({ type: 'studio', target: '/home/admin/Studio split test/Customers by region.xtable', params: [{ name: 'BC_T', field: 'T' }] }, v))
      .toMatch(/\/api\/repos\/:home:admin:Studio%20split%20test:Customers%20by%20region\.xtable\/xtable\.view\?BC_T=APAC$/);
    expect(drillHref({ type: 'url', target: 'https://example.com/c', params: [{ name: 'name', field: 'C' }] }, v)).toBe('https://example.com/c?name=C%C3%B4te%20d\'Ivoire%20%26%20co');
    expect(drillHref({ type: 'prpt', target: '/public/A B.prpt' }, v)).toMatch(/\/api\/repos\/:public:A%20B\.prpt\/viewer$/);
  });
  it('applies URL parameters as filters', () => {
    const spec = { filters: [{ id: 'f1', column: 'X', op: 'IN', values: [] }] } as unknown as ReportSpec;
    const cols = new Map<string, MetaColumn>([['BC_T', { id: 'BC_T', name: 'Territory', category: 'c', dataType: 'STRING' } as MetaColumn]]);
    const r = urlFilters(spec, '?BC_T=APAC&BC_T=EMEA&f1=a&unknown=1&ts=', cols);
    expect(r.promptValues).toEqual({ f1: ['a'] });
    expect(r.extraFilters).toEqual([expect.objectContaining({ column: 'BC_T', op: 'IN', values: ['APAC', 'EMEA'] })]);
  });
});
