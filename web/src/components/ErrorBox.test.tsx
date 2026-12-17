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
});
