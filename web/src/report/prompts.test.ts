/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import type { ReportFilter } from '../lib/types';
import { cascadeWhere, dependents, promptControl, validatePrompt } from './prompts';

const f = (over: Partial<ReportFilter> & { prompt?: ReportFilter['prompt'] }) => ({ id: 'f', column: 'C', caption: 'Col', dataType: 'STRING', op: 'IN', values: [], ...over }) as ReportFilter;

describe('prompts (CWBA-103)', () => {
  it('rejects impossible dates with a message', () => {
    const d = f({ dataType: 'DATE', op: 'GTE', prompt: { label: 'From', multi: false } });
    expect(promptControl(d)).toBe('date');
    expect(validatePrompt(d, ['2004-02-30'])).toBe("From: '2004-02-30' is not a valid date (yyyy-mm-dd)");
    expect(validatePrompt(d, ['2004-02-29'])).toBeNull();
  });
  it('applies min/max/required/pattern with the prompt message', () => {
    const d = f({ dataType: 'DATE', op: 'GTE', prompt: { label: 'From', multi: false, validation: { required: true, min: '2003-01-01', max: '2005-12-31', message: 'Pick 2003-2005' } } });
    expect(validatePrompt(d, ['2006-01-01'])).toBe('From: Pick 2003-2005');
    expect(validatePrompt(d, [''])).toBe('From: Pick 2003-2005');
    const t = f({ prompt: { label: 'Code', multi: false, control: 'text', validation: { pattern: 'S\\d{2}_\\d{4}' } } });
    expect(validatePrompt(t, ['S10_1678'])).toBeNull();
    expect(validatePrompt(t, ['x'])).toBe("Code: 'x' is not in the expected form");
  });
  it('cascades from the parent prompt and resets children', () => {
    const region = f({ id: 'r', column: 'TERRITORY', prompt: { label: 'Region', multi: false } });
    const country = f({ id: 'c', column: 'COUNTRY', prompt: { label: 'Country', multi: false, dependsOn: ['r'] } });
    const customer = f({ id: 'k', column: 'CUSTOMER', prompt: { label: 'Customer', multi: false, dependsOn: ['c'] } });
    const all = [region, country, customer];
    expect(cascadeWhere(customer, all, { c: ['France'] })).toEqual([{ column: 'COUNTRY', values: ['France'] }]);
    expect(cascadeWhere(country, all, {})).toEqual([]);
    expect(dependents('r', all)).toEqual(['c', 'k']);
  });
});
