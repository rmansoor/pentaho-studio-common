/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { keepPreviousData, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo, useRef } from 'react';
import { olapApi } from '../lib/api';
import { buildMdx } from '../lib/mdx';
import { buildPivot } from '../lib/pivot';
import { isPositional, totalsQueries, type TotalsQuery } from '../lib/totals';
import type { AnalysisSpec, CellSetJson, CubeMeta, OlapFilter } from '../lib/types';
import { levelIndex } from './fields';
import { analysisTexts as t } from '../i18n/analysis';

export function useCubeMeta(catalog?: string, cube?: string) {
  return useQuery({
    queryKey: ['cube', catalog, cube],
    queryFn: () => olapApi.cube(catalog!, cube!),
    enabled: !!catalog && !!cube,
    staleTime: 10 * 60_000,
  });
}

export function depthLookup(meta: CubeMeta | undefined) {
  const idx = meta ? levelIndex(meta) : new Map();
  return (level: string) => idx.get(level)?.level.depth ?? 0;
}

/**
 * Runs an analysis: spec (+ optional dashboard filters) -> MDX -> cell set -> pivot model.
 * `extraFilters` are merged after the spec's own filters (dashboard prompts / content links).
 */
/** Runs one MDX query: `olapApi.query` by default; a host may route a query through its own endpoint (CWBA-303). */
export type MdxRunner = (catalog: string, mdx: string, signal?: AbortSignal) => Promise<CellSetJson>;


/**
 * KPI tiles show each measure's own total, so they ask for it even when the table shows none, or another kind ("Sum of
 * rows"). A host that draws a spec as tiles passes it with `view: 'kpi'`.
 */
export const withTileTotals = (spec: AnalysisSpec): AnalysisSpec =>
  spec.view === 'kpi' ? { ...spec, measures: spec.measures.map((m) => (isPositional(m) ? m : { ...m, totals: ['AGG'] })), options: { ...spec.options, grandTotalRows: true } } : spec;

/** Kept outside the hook so react-query reuses its result while nothing changes. */
function combineTotals(rs: UseQueryResult<CellSetJson, Error>[]) {
  return {
    results: rs.map((r) => r.data),
    error: rs.find((r) => r.error)?.error?.message ?? null,
    cut: rs.some((r) => !!r.data?.truncated),
    // Mondrian answers but marks the cell, e.g. a distinct count over more members than it can filter by
    cellError: rs.some((r) => !!r.data?.cells.some((row) => row.some((c) => c?.[1]?.startsWith('#ERR')))),
    refetch: () => Promise.all(rs.map((r) => (r.isEnabled ? r.refetch() : undefined))),
    /** A totals query asked for has neither its answer nor an error yet (CWBA-1247). */
    waiting: rs.some((r) => r.isEnabled && r.data === undefined && !r.error),
  };
}

export function useAnalysisResult(spec: AnalysisSpec | null | undefined, meta: CubeMeta | undefined, extraFilters?: OlapFilter[], enabled = true, run?: MdxRunner, runKey?: string) {
  const exec: MdxRunner = run ?? olapApi.query;
  const effective = useMemo(() => {
    if (!spec) return null;
    if (!extraFilters?.length) return spec;
    const replaced = new Set(extraFilters.map((f) => f.level));
    return { ...spec, filters: [...spec.filters.filter((f) => !(replaced.has(f.level) && (f.kind === 'members' || f.kind === 'captions'))), ...extraFilters] };
  }, [spec, extraFilters]);
  const depthOf = useMemo(() => depthLookup(meta), [meta]);
  const built = useMemo(() => {
    if (!effective || !meta || effective.measures.length === 0) return { mdx: null as string | null, error: null as Error | null };
    try {
      return { mdx: buildMdx(effective, meta.cube, depthOf, meta).mdx, error: null };
    } catch (e) {
      return { mdx: null, error: e as Error };
    }
  }, [effective, meta, depthOf]);
  // Subtotals, grand totals and column totals are the cube's own (CWBA-406): a few small queries beside the report's.
  const totalled = useMemo(() => (effective ? withTileTotals(effective) : null), [effective]);
  const { queries, buildFailed } = useMemo((): { queries: TotalsQuery[]; buildFailed: boolean } => {
    if (!totalled || !meta) return { queries: [], buildFailed: false };
    try {
      return { queries: totalsQueries(totalled, meta, depthOf), buildFailed: false };
    } catch {
      return { queries: [], buildFailed: true };
    }
  }, [totalled, meta, depthOf]);
  const tq = useQueries({
    queries: queries.map(({ mdx }, i) => ({
      queryKey: ['mdx', effective?.catalog, mdx ?? `no-total-${i}`, runKey ?? null],
      queryFn: ({ signal }: { signal: AbortSignal }) => exec(effective!.catalog, mdx!, signal),
      enabled: enabled && !!mdx,
      staleTime: 60_000,
      retry: false,
    })),
    combine: combineTotals,
  });
  const q = useQuery({
    queryKey: ['mdx', effective?.catalog, built.mdx, runKey ?? null],
    queryFn: ({ signal }) => exec(effective!.catalog, built.mdx!, signal),
    enabled: enabled && !!built.mdx,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
  // CWBA-1247: the table is built from one question's answers only, the report's and all its totals'. While a change
  // is still being answered (the report's answer is the previous one, or a total hasn't come back), the last complete
  // table stays, so a total never shows 0 or blank for a moment.
  const settled = !!q.data && !q.isPlaceholderData && !tq.waiting;
  const fresh = useMemo(() => {
    if (!settled || !q.data || !totalled || !meta) return null;
    try {
      return buildPivot(totalled, q.data, depthOf, { meta, queries, results: tq.results });
    } catch {
      return null;
    }
  }, [settled, q.data, tq.results, queries, totalled, meta, depthOf]);
  const lastComplete = useRef<ReturnType<typeof buildPivot> | null>(null);
  if (settled) lastComplete.current = fresh;
  const model = settled ? fresh : lastComplete.current;
  return {
    mdx: built.mdx,
    buildError: built.error,
    queryError: q.error as Error | null,
    loading: q.isFetching || tq.waiting,
    /** Why some totals are blank (null when none are missing, or while they load). */
    totalsProblem: buildFailed || queries.some((x) => x.mdx === null) ? t('totals.unavailable') : tq.error ? t('totals.failed', { error: tq.error }) : tq.cut ? t('totals.cut') : tq.cellError ? t('totals.error') : null,
    elapsedMs: q.data?.elapsedMs,
    /** When the server computed this result, if it answered from its result cache (Studio Dashboards, CWBA-161). */
    cachedAt: (q.data as { cachedAt?: number } | undefined)?.cachedAt,
    /** The host's endpoint cut the result at its cap (CWBA-303): how many points it kept. */
    truncated: q.data?.truncated ? q.data.cap ?? true : false,
    /** When the shown data was fetched (ms since epoch), 0 before the first result (CWBA-143). */
    updatedAt: q.dataUpdatedAt,
    model,
    effective,
    /** The query's result as it came back (narrative insights read it, CWBA-153). */
    cellSet: q.data ?? null,
    /** Re-runs the query and the totals queries. */
    refetch: () => Promise.all([q.refetch(), tq.refetch()]),
  };
}
