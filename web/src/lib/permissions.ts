/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useEffect, useState } from 'react';
import { CONTEXT } from './api';

/*
 * Whether the user may create content (the platform's Create Content permission, org.pentaho.repository.create).
 * Without it the tools still open for exploring, but Save and Save as are off, with the reason, instead of a save the
 * server refuses (CWBA-783). Asked once per page; when the answer can't be had, saving stays on and the server decides.
 */
let asked: Promise<boolean> | null = null;

export function canCreateContent(): Promise<boolean> {
  asked ??= fetch(`${CONTEXT}/api/authorization/action/isauthorized?authAction=org.pentaho.repository.create`, {
    credentials: 'same-origin',
    headers: { Accept: 'text/plain' },
  })
    .then(async (res) => (res.ok ? (await res.text()).trim() !== 'false' : true))
    .catch(() => true);
  return asked;
}

/** For tests: forget the answer. */
export function resetCanCreateContent() {
  asked = null;
}

/** true or false once known; undefined while asking. */
export function useCanCreateContent(): boolean | undefined {
  const [allowed, setAllowed] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void canCreateContent().then((v) => live && setAllowed(v));
    return () => {
      live = false;
    };
  }, []);
  return allowed;
}
