/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { CONTEXT } from './api';
import { pathId } from './repo';
import { KIND_BY_EXT, NEW_BEAN, PLUGIN, type FileKind } from './types';

export interface Route {
  kind: FileKind | 'home';
  path: string | null; // repository path of the opened file
  mode: 'edit' | 'view';
}

/**
 * Reads where we are from the URL. Supported shapes:
 *   {ctx}/api/repos/analytics-studio/studio.new?type=analysis      -> new, edit (studio-reporting/reporting.new, ...)
 *   {ctx}/api/repos/:public:Steel Wheels:x.xview/xview.view        -> open, view (per-type perspectives)
 *   {ctx}/api/repos/:public:Steel Wheels:x.xview/xview.edit        -> open, edit
 *   {ctx}/content/analytics-studio/resources/web/index.html#type=report&path=...&mode=edit (dev / direct)
 */
export function parseRoute(loc: Location = window.location): Route {
  const qs = new URLSearchParams(loc.search);
  const hs = new URLSearchParams(loc.hash.replace(/^#/, ''));
  const m = loc.pathname.match(/\/api\/repos\/(.+)\/(?:studio|reporting|dashboards|xview|xtable|xboard)\.(new|view|edit)$/);
  let path: string | null = hs.get('path');
  let mode: Route['mode'] = (hs.get('mode') as Route['mode']) ?? (qs.get('mode') as Route['mode']) ?? 'edit';
  if (m && !Object.values(PLUGIN).includes(m[1])) {
    path = decodeURIComponent(m[1])
      .split(':')
      .filter(Boolean)
      .map((s) => s.replace(/\t/g, ':'))
      .join('/');
    path = '/' + path;
    mode = m[2] === 'view' ? 'view' : 'edit';
  }
  if (path) {
    const ext = path.split('.').pop()?.toLowerCase() ?? '';
    return { kind: KIND_BY_EXT[ext] ?? 'home', path, mode };
  }
  const type = (hs.get('type') ?? qs.get('type')) as FileKind | null;
  return { kind: type && ['analysis', 'report', 'dashboard'].includes(type) ? type : 'home', path: null, mode: 'edit' };
}

/** After "Save as", point the address bar at the saved file so reload / bookmarks work. */
export function setRouteToFile(path: string, mode: 'edit' | 'view' = 'edit') {
  try {
    window.history.replaceState(null, '', `${CONTEXT}/api/repos/${pathId(path)}/${extOf(path)}.${mode}`);
  } catch {
    /* ignore */
  }
}

export function studioUrl(kind: FileKind | null, path?: string | null, mode: 'edit' | 'view' = 'edit') {
  if (path) return `${CONTEXT}/api/repos/${pathId(path)}/${extOf(path)}.${mode}`;
  const k = kind ?? 'analysis';
  return `${CONTEXT}/api/repos/${PLUGIN[k]}/${NEW_BEAN[k]}?type=${k}`;
}

const extOf = (path: string) => path.split('.').pop()?.toLowerCase() ?? 'xview';
