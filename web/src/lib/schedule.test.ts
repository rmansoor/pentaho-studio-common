/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { describe, expect, it } from 'vitest';
import { formatJobParams, toggleJobParams } from './schedule';

describe('formatJobParams (CWBA-858)', () => {
  it('sends the chosen format as the job parameter the background actions read', () => {
    expect(formatJobParams('csv')).toEqual([{ name: 'outputFormat', type: 'string', stringValue: ['csv'] }]);
  });

  it('sends nothing for dashboards, which have no format to choose', () => {
    expect(formatJobParams(undefined)).toEqual([]);
  });

  it('keeps format-only toggles to the chosen format', () => {
    const plain = { param: 'csvPlainRows', label: 'Plain rows only', formats: ['csv' as const] };
    expect(toggleJobParams([plain], { csvPlainRows: true }, 'pdf')).toEqual([]);
    expect(toggleJobParams([plain], { csvPlainRows: true }, 'csv')).toHaveLength(1);
  });
});
