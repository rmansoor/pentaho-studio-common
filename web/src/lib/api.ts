/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { PLUGIN, type FileKind } from './types';
import { sharedTexts } from '../i18n/shared';
import type {
  CellSetJson,
  CubeMeta,
  CubeRef,
  MetaModel,
  MetaQueryResult,
  ModelRef,
  OlapMember,
} from './types';

/** Webapp context path, derived from wherever the SPA was served ("/pentaho" by default). */
export const CONTEXT: string = (() => {
  const p = window.location.pathname;
  for (const marker of ['/api/repos/', '/content/', '/plugin/', '/api/']) {
    const i = p.indexOf(marker);
    if (i >= 0) return p.substring(0, i);
  }
  return '/pentaho';
})();

/** REST base of the plugin that owns a document type. */
export const pluginApi = (kind: FileKind) => `${CONTEXT}/plugin/${PLUGIN[kind]}/api`;
/** Analysis (OLAP) API: analytics-studio. */
export const API = pluginApi('analysis');
/** Metadata (report model) API: studio-reporting. */
export const META_API = pluginApi('report');

export class ApiError extends Error {
  status: number;
  /** The server's code for the kind of failure, when it gives one (for example "too-many-values", CWBA-1226). */
  code?: string;
  /** How large the request was, when the server counts it (for example the combinations a view asked for). */
  size?: number;
  constructor(status: number, message: string, code?: string, size?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.size = size;
  }
}

/** Whether an answer is the server's refusal in a sentence for the user, not just a status line such as "403 Forbidden". */
export const isRefusal = (e: unknown): e is ApiError => e instanceof ApiError && e.status === 403 && !!e.message && !/^403\b/.test(e.message);

async function handle<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    throw new ApiError(401, sharedTexts('session.expired'));
  }
  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    let code: string | undefined;
    let size: number | undefined;
    try {
      const body = JSON.parse(text);
      msg = body.error ?? text;
      if (typeof body.code === 'string') code = body.code;
      if (typeof body.size === 'number' && Number.isFinite(body.size)) size = body.size;
    } catch {
      /* plain text */
    }
    // Tomcat error pages are noisy HTML; keep the gist.
    if (typeof msg !== 'string') msg = text;
    if (msg.startsWith('<')) msg = `${res.status} ${res.statusText}`;
    throw new ApiError(res.status, msg || `${res.status} ${res.statusText}`, code, size);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
  return handle<T>(res);
}

/*
 * CSRF (same convention as the Helix console): GET {ctx}/api/csrf/token?url=<absolute target>
 * answers 204 with X-CSRF-HEADER + X-CSRF-TOKEN when protection is on, and with neither when off.
 * The token is per session: cached, and refetched once when the server's CSRF check rejects a write
 * (403 with X-CSRF-REJECTED; CWBA-396, CWBA-744).
 */
let csrfCache: Promise<Record<string, string>> | null = null;
async function fetchCsrf(target: string): Promise<Record<string, string>> {
  try {
    const abs = new URL(target, window.location.origin).href;
    const r = await fetch(`${CONTEXT}/api/csrf/token?url=${encodeURIComponent(abs)}`, { credentials: 'same-origin' });
    const h = r.headers.get('X-CSRF-HEADER');
    const t = r.headers.get('X-CSRF-TOKEN');
    return r.ok && h && t ? { [h]: t } : {};
  } catch {
    return {};
  }
}
function csrfHeaders(target: string, refresh = false) {
  if (refresh || !csrfCache) csrfCache = fetchCsrf(target);
  return csrfCache;
}

/** Set by the server's CSRF check on its own 403 (same header the Helix console reads, CWBA-396). */
export const CSRF_REJECTED = 'X-CSRF-REJECTED';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Whether a response is the server's CSRF refusal, as opposed to any other 403. */
export const csrfRejected = (res: Response) => res.status === 403 && res.headers.has(CSRF_REJECTED);

/**
 * fetch() for the Studio plugins: same-origin credentials, and for state-changing methods (POST, PUT, PATCH, DELETE)
 * the CSRF header. Only a CSRF refusal is sent again, once, with a fresh token; any other answer, 403s included, is
 * returned as it is. The body must be re-readable (a string, FormData, Blob or URLSearchParams, not a stream).
 */
export async function csrfFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  if (SAFE.has(method)) return fetch(url, { credentials: 'same-origin', ...init });
  const attempt = async (refresh: boolean) =>
    fetch(url, {
      credentials: 'same-origin',
      ...init,
      method,
      headers: { ...headerRecord(init.headers), ...(await csrfHeaders(url, refresh)) },
    });
  const res = await attempt(false);
  return csrfRejected(res) ? attempt(true) : res;
}

function headerRecord(h: HeadersInit | undefined): Record<string, string> {
  if (!h) return {};
  if (h instanceof Headers) return Object.fromEntries(h.entries());
  if (Array.isArray(h)) return Object.fromEntries(h);
  return { ...h };
}

/** Unsafe request with the CSRF header (see {@link csrfFetch}). */
export async function send(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  init: { body?: BodyInit; headers?: Record<string, string>; signal?: AbortSignal } = {},
): Promise<Response> {
  return csrfFetch(url, { method, body: init.body, headers: init.headers, signal: init.signal });
}

export async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await send('POST', url, {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal,
  });
  return handle<T>(res);
}

const q = (o: Record<string, string | number | undefined>) =>
  Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');

/**
 * How data queries reach the server (CWBA-140). By default each one is its own request to the plugin that owns it;
 * Studio Dashboards installs a transport that batches a dashboard's widget queries into one request. Only
 * {@link olapApi.query} and {@link metaApi.query} go through it.
 */
export interface QueryTransport {
  olap?: (catalog: string, mdx: string, signal?: AbortSignal) => Promise<CellSetJson>;
  meta?: (body: unknown, signal?: AbortSignal) => Promise<MetaQueryResult>;
}
let transport: QueryTransport = {};
/**
 * Installs a transport (or `{}` to go back to one request per query); returns the one it replaced.
 *
 * The transport is module state, so it applies to every editor in the same bundle on the page: if Dashboards
 * embeds an Analytics Studio or Reporting editor, that editor's queries are batched too (intended). Code that
 * installs a transport for a shorter time than the page (a component, a test) should put the returned one back
 * when it is done.
 */
export function setQueryTransport(t: QueryTransport): QueryTransport {
  const prev = transport;
  transport = t;
  return prev;
}
/** The direct, one-request-per-query calls, for a transport to fall back on. */
export const directQuery = {
  olap: (catalog: string, mdx: string, signal?: AbortSignal) => postJson<CellSetJson>(`${API}/olap/query`, { catalog, mdx }, signal),
  meta: (body: unknown, signal?: AbortSignal) => postJson<MetaQueryResult>(`${META_API}/meta/query`, body, signal),
};

export const olapApi = {
  cubes: () => getJson<CubeRef[]>(`${API}/olap/cubes`),
  cube: (catalog: string, cube: string) => getJson<CubeMeta>(`${API}/olap/cube?${q({ catalog, cube })}`),
  members: (catalog: string, cube: string, level: string, search?: string, limit = 1000) =>
    getJson<{ members: OlapMember[]; total: number; truncated: boolean }>(
      `${API}/olap/members?${q({ catalog, cube, level, search, limit })}`,
    ),
  query: (catalog: string, mdx: string, signal?: AbortSignal) => (transport.olap ?? directQuery.olap)(catalog, mdx, signal),
  /**
   * The fact rows behind one cell. `fields` (levels and stored measures, CWBA-146) asks for those columns; without
   * them Mondrian returns only the levels the cell is sliced by and its measure. Older servers ignore `fields`.
   */
  drillThrough: (catalog: string, mdx: string, limit = 500, fields?: string[]) =>
    postJson<{ columns: string[]; rows: (string | number | boolean | null)[][]; truncated: boolean }>(`${API}/olap/drillthrough`, fields?.length ? { catalog, mdx, limit, fields } : { catalog, mdx, limit }),
};

/** Report data sources (CWBA-104). */
export interface SourcesInfo {
  approved: { sql: { name: string; label: string }[]; olap: { name: string; label: string }[] };
  admin: boolean;
  author: boolean;
  candidates?: { sql: string[]; olap: string[] };
  /** CWBA-1283: the list's version (the server's ETag), to save from (CWBA-1391: a save needs it). */
  version?: string;
}

/**
 * CWBA-1283: the list was changed by someone else since it was read (409), or the save didn't say which version it was
 * from (CWBA-1391: 428), so nothing was saved. Holds the list as it is now and its version, to re-apply the change on
 * and save again.
 */
export class SourcesChanged extends ApiError {
  approved: SourcesInfo['approved'];
  version?: string;
  constructor(message: string, approved: SourcesInfo['approved'], version?: string, status = 409, code = 'changed') {
    super(status, message, code);
    this.approved = approved;
    this.version = version;
  }
}

export const sourcesApi = {
  list: async (): Promise<SourcesInfo> => {
    const res = await fetch(`${META_API}/sources`, { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    const info = await handle<SourcesInfo>(res);
    const version = res.headers.get('ETag');
    return version ? { ...info, version } : info;
  },
  /**
   * Saves the list, only when it is still `version` (CWBA-1283; the server requires it, CWBA-1391): otherwise
   * SourcesChanged, with the list as it is now and its version. Answers the saved list and its new version.
   */
  save: async (approved: SourcesInfo['approved'], version: string | undefined): Promise<SourcesInfo['approved'] & { version?: string }> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (version) headers['If-Match'] = version;
    const res = await send('PUT', `${META_API}/sources`, { body: JSON.stringify(approved), headers });
    const body = (await res.json().catch(() => null)) as ({ error?: string; code?: string; approved?: SourcesInfo['approved'] } & SourcesInfo['approved']) | null;
    const tag = res.headers.get('ETag') ?? undefined;
    if ((res.status === 409 || res.status === 428) && body?.approved) {
      throw new SourcesChanged(body.error ?? 'The list was changed by someone else.', body.approved, tag, res.status, body.code ?? 'changed');
    }
    if (!res.ok) throw new Error(body?.error ?? `Saving failed (${res.status})`);
    return { ...(body as SourcesInfo['approved']), version: tag };
  },
  /** source for authors; others run the query saved at path. */
  query: (body: { source?: unknown; path?: string | null; params: Record<string, string[]>; limit?: number }, signal?: AbortSignal) =>
    postJson<{ columns: { name: string; dataType: string }[]; rows: (string | number | boolean | null)[][]; truncated: boolean }>(`${META_API}/sources/query`, body, signal),
};

export const metaApi = {
  models: () => getJson<ModelRef[]>(`${META_API}/meta/models`),
  model: (domain: string, model: string) => getJson<MetaModel>(`${META_API}/meta/model?${q({ domain, model })}`),
  /** where: other columns' chosen values (cascading prompts, CWBA-103). */
  values: (domain: string, model: string, column: string, search?: string, limit = 500, where?: { column: string; values: string[] }[]) =>
    getJson<{ values: (string | number)[]; truncated: boolean }>(
      `${META_API}/meta/values?${q({ domain, model, column, search, limit, where: where?.length ? JSON.stringify(where) : undefined })}`,
    ),
  query: (body: unknown, signal?: AbortSignal) => (transport.meta ?? directQuery.meta)(body, signal),
};
