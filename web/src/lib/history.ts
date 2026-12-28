/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useCallback, useState } from 'react';

/** Value with undo/redo. `set` pushes a snapshot; `replace` swaps without history (e.g. after load). */
export function useHistory<T>(initial: T | null) {
  const [state, setState] = useState<{ past: T[]; present: T | null; future: T[] }>({
    past: [],
    present: initial,
    future: [],
  });
  const set = useCallback((next: T | ((prev: T) => T)) => {
    setState((s) => {
      if (s.present === null) return s;
      const value = typeof next === 'function' ? (next as (p: T) => T)(s.present) : next;
      if (value === s.present) return s;
      return { past: [...s.past.slice(-49), s.present], present: value, future: [] };
    });
  }, []);
  const replace = useCallback((value: T | null) => setState({ past: [], present: value, future: [] }), []);
  const undo = useCallback(
    () =>
      setState((s) =>
        s.past.length && s.present !== null
          ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] }
          : s,
      ),
    [],
  );
  const redo = useCallback(
    () =>
      setState((s) =>
        s.future.length && s.present !== null
          ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) }
          : s,
      ),
    [],
  );
  return {
    value: state.present,
    set,
    replace,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    dirtyCount: state.past.length,
  };
}

let seq = 0;
export const uid = (p = 'x') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
