/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportSpec } from '../lib/types';
import { hasTokens, resolveTokens, unknownToken } from './titleTokens';

const spec = {
  title: 'Sales – {prompt:f_line}',
  groups: [{ id: 'g', column: 'TERRITORY', caption: 'Territory' }],
  columns: [{ id: 'c', column: 'SALES', caption: 'Sales' }],
  filters: [
    { id: 'f_line', column: 'LINE', caption: 'Line', dataType: 'STRING', op: 'IN', values: ['Trains', 'Ships'], prompt: { label: 'Line', multi: true } },
    { id: 'f_plain', column: 'STATUS', caption: 'Status', dataType: 'STRING', op: 'IN', values: ['Shipped'] },
  ],
} as unknown as ReportSpec;

describe('title tokens (CWBA-176)', () => {
  it('fills prompt values, saved values and All', () => {
    expect(resolveTokens('Sales – {prompt:f_line}', spec, { f_line: ['Cars'] }, () => null)).toBe('Sales – Cars');
    expect(resolveTokens('Sales – {prompt:f_line}', spec, {}, () => null)).toBe('Sales – Trains, Ships');
    expect(resolveTokens('{prompt:f_line}', { ...spec, filters: [{ ...spec.filters[0], values: [] }] } as ReportSpec, {}, () => null)).toBe('All');
  });
  it('fills the first row field', () => {
    expect(resolveTokens('Top: {field:TERRITORY} ({field:SALES})', spec, {}, (f) => (f === 'TERRITORY' ? 'APAC' : 1200))).toBe('Top: APAC (1200)');
  });
  it('flags tokens the server would reject', () => {
    expect(unknownToken(spec.title, spec)).toBeNull();
    expect(unknownToken('{prompt:f_plain}', spec)).toBe('{prompt:f_plain}');
    expect(unknownToken('{field:NOPE}', spec)).toBe('{field:NOPE}');
    expect(hasTokens('plain')).toBe(false);
    expect(hasTokens('a {field:SALES}')).toBe(true);
  });
});
