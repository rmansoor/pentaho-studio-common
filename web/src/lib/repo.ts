/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { ApiError, CONTEXT, getJson, send } from './api';
import { KIND_BY_EXT, PLUGIN, type FileKind } from './types';
import { sharedTexts as tx } from '../i18n/shared';

/** Repository path "/public/Steel Wheels/x.xview" -> path id ":public:Steel Wheels:x.xview" (encoded). */
export function pathId(path: string): string {
  const id = path
    .split('/')
    .filter(Boolean)
    .map((s) => s.replace(/:/g, '\t')) // platform escapes ':' in names as tab
    .join(':');
  return encodeURIComponent(':' + id).replace(/%3A/g, ':');
}

export interface RepoFile {
  name: string;
  path: string;
  title?: string;
  folder: boolean;
  hidden?: boolean;
  lastModifiedDate?: string;
}
interface TreeDto {
  file: RepoFile & Record<string, unknown>;
  children?: TreeDto[];
}

/**
 * Files are opened and saved through the plugin that shows the page, as the signed-in user (CWBA-448): whoever may
 * read a file can open it. Set by the page's document ({@link useFileDocument}); until then, the file's own plugin.
 */
let pagePlugin: string | null = null;
export const setPageKind = (kind: FileKind) => {
  pagePlugin = PLUGIN[kind];
};
const fileUrl = (path: string) =>
  `${CONTEXT}/plugin/${pagePlugin ?? PLUGIN[KIND_BY_EXT[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'analysis']}/api/file?path=${encodeURIComponent(path.startsWith('/') ? path : `/${path}`)}`;

/** The server's message for the user, or `fallback` when it sent none. */
async function failure(res: Response, fallback: string): Promise<ApiError> {
  const error = await res
    .json()
    .then((b: { error?: unknown }) => b?.error)
    .catch(() => null);
  return new ApiError(res.status, typeof error === 'string' && error ? error : fallback);
}

export async function readFile(path: string): Promise<string> {
  const res = await fetch(fileUrl(path), { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) throw await failure(res, res.status === 404 ? tx('file.notFound', { path }) : tx('file.cannotOpen', { path }));
  return res.text();
}

export async function readJsonFile<T>(path: string): Promise<T> {
  const t = await readFile(path);
  try {
    return JSON.parse(t) as T;
  } catch {
    throw new Error(tx('file.notStudioFile', { path }));
  }
}

/**
 * Makes sure the server knows the file extension being saved (self-heals if plugin start-up raced the
 * importer). Asks the plugin that owns the extension.
 */
async function ensureExtensions(path: string): Promise<void> {
  const kind = KIND_BY_EXT[path.split('.').pop()?.toLowerCase() ?? ''];
  if (!kind) return;
  try {
    const s = await getJson<{ extensionsReady: boolean; extensions: string }>(`${CONTEXT}/plugin/${PLUGIN[kind]}/api/system/status`);
    if (!s.extensionsReady) throw new ApiError(500, tx('file.cannotStore', { detail: s.extensions }));
  } catch (e) {
    if (e instanceof ApiError && e.status === 500) throw e;
    /* older backend without the status endpoint: try the save anyway */
  }
}

export async function saveFile(path: string, content: string): Promise<void> {
  await ensureExtensions(path);
  const res = await send('PUT', fileUrl(path), {
    headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
    body: content,
  });
  if (!res.ok) throw await failure(res, tx('file.saveFailed', { status: String(res.status) }));
  // Let PUC refresh its file browser if we're inside it.
  try {
    const top = window.top as unknown as { mantle_refreshRepository?: () => void };
    top?.mantle_refreshRepository?.();
  } catch {
    /* cross-origin or not in PUC */
  }
}

export async function listFolder(path: string): Promise<RepoFile[]> {
  const tree = await getJson<TreeDto>(
    `${CONTEXT}/api/repo/files/${pathId(path)}/tree?depth=1&showHidden=false&filter=*`,
  );
  return (tree.children ?? [])
    .map((c) => c.file)
    .sort((a, b) => (a.folder === b.folder ? a.name.localeCompare(b.name) : a.folder ? -1 : 1));
}

export async function exists(path: string): Promise<boolean> {
  const res = await fetch(`${CONTEXT}/api/repo/files/${pathId(path)}/properties`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  return res.ok && (await res.text()).length > 0;
}

let cachedUser: string | null = null;
export async function currentUser(): Promise<string> {
  if (cachedUser) return cachedUser;
  try {
    const res = await fetch(`${CONTEXT}/api/session/userName`, { credentials: 'same-origin' });
    if (res.ok) cachedUser = (await res.text()).trim();
  } catch {
    /* ignore */
  }
  return cachedUser || 'admin';
}

export async function homeFolder(): Promise<string> {
  return `/home/${await currentUser()}`;
}

/** URL that opens a repository file in the matching Pentaho viewer (works for any content type). */
export function viewerUrl(path: string, perspective = 'viewer'): string {
  return `${CONTEXT}/api/repos/${pathId(path)}/${perspective}`;
}
