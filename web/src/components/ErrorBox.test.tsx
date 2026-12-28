/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api';
import { ErrorBox } from './ui';

const shown = (error: unknown) => renderToStaticMarkup(<ErrorBox error={error} />);

describe('ErrorBox', () => {
  it('shows a refusal as the server words it, not as a fault (CWBA-472)', () => {
    const html = shown(new ApiError(403, 'Diese Daten können nicht geöffnet werden.'));
    expect(html).toContain('Diese Daten können nicht geöffnet werden.');
    expect(html).not.toContain('Something went wrong');
  });

  it('keeps the general box for faults and bare status lines', () => {
    expect(shown(new ApiError(500, 'no connection'))).toContain('Something went wrong');
    expect(shown(new ApiError(403, '403 Forbidden'))).toContain('Something went wrong');
  });

  it('says a view combines too many values in the user’s words, not the engine’s (CWBA-1227)', () => {
    const html = shown(new ApiError(422, 'This view combines too many values.', 'too-many-values', 24129900000));
    expect(html).toContain('This view combines too many values (about 24,129,900,000). Add a filter or move a field to Filters.');
    expect(html).not.toContain('Something went wrong');
    expect(shown(new ApiError(422, 'x', 'too-many-values'))).toContain('This view combines too many values. Add a filter');
  });
});
