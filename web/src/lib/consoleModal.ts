/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useEffect } from 'react';

type GlassPaneHost = { mantle_notifyGlasspaneListeners?: (shown: boolean) => void };

/**
 * Tell the Helix console that a modal dialog opened or closed in this tool (CWBA-829), so it dims and
 * blocks its own chrome (top bar, search, New, menu, tabs) behind the dialog. The console counts the
 * calls, so nested dialogs work; the classic console's common-ui Glasspane.js used the same call.
 * Does nothing outside the console (opened on its own, or in a frame the console didn't make).
 */
export function notifyConsoleModal(open: boolean) {
  try {
    if (window.parent === window) return;
    const host = window.parent as unknown as GlassPaneHost;
    if (typeof host.mantle_notifyGlasspaneListeners === 'function') host.mantle_notifyGlasspaneListeners(open);
  } catch {
    // Another origin's window, or the console went away: nothing to tell.
  }
}

/** While `open`, the console behind this tool is dimmed and blocked; one "closed" for every "opened". */
export function useConsoleModal(open: boolean) {
  useEffect(() => {
    if (!open) return;
    notifyConsoleModal(true);
    return () => notifyConsoleModal(false);
  }, [open]);
}
