/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { PRESETS, messageSamples } from './formatPatterns';

describe('format patterns', () => {
  it('makes sample values for a message from how each field is formatted, keeping those given', () => {
    const s = messageSamples('Order $(ID) on $(DAY, date, MMMM dd, yyyy) for $(TOTAL, number, #,##0.00)', { ID: 'S10100' });
    expect(s.ID).toBe('S10100');
    expect(s.TOTAL).toBe('1234.5');
    expect(s.DAY).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.keys(messageSamples('no fields'))).toEqual([]);
  });

  it('has presets for each kind', () => {
    expect(PRESETS.number.some((p) => p.pattern.includes(';('))).toBe(true);
    expect(PRESETS.date.map((p) => p.pattern)).toContain('MMMM dd, yyyy');
  });
});
