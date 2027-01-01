/* SPDX-FileCopyrightText: 2027 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { expect, it } from 'vitest';
// CWBA-1491: a component that shows texts redraws when the language or the brand's name changes
import { act as reactAct } from 'react';
import { createRoot as mkRoot } from 'react-dom/client';
import { notifyTextChange, useTextChange } from './i18n';
it('redraws a component on a text change (CWBA-1491)', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let renders = 0;
  function Probe() {
    useTextChange();
    renders++;
    return null;
  }
  const el = document.body.appendChild(document.createElement('div'));
  const r = mkRoot(el);
  await reactAct(async () => r.render(<Probe />));
  const before = renders;
  await reactAct(async () => notifyTextChange());
  expect(renders).toBeGreaterThan(before);
  reactAct(() => r.unmount());
  el.remove();
});
