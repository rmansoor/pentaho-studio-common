/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ensureRegionMap, ensureUsStatesMap, ensureWorldMap } from '../lib/geo';
import { Spinner } from '../components/ui';
import { Chart, type ChartHandle } from '../components/Chart';
import { formatNumber } from '../lib/format';
import { buildChart, seriesColors, needsSums, sumsOnly, type ChartPointRef } from '../lib/chart';
import { withExtras, type ChartExtras } from '../lib/chartExtras';
import type { PivotHeaderCell, PivotModel } from '../lib/pivot';
import type { AnalysisOptions, ChartType } from '../lib/types';
import { PivotTable, type PivotHandlers } from './PivotTable';
import { analysisTexts as t } from '../i18n/analysis';

/** Renders a pivot model as a table, chart or KPI tiles. Shared by the editor and dashboard widgets. */
export function AnalysisView({
  model,
  view,
  options,
  handlers,
  chartRef,
  onPoint,
  onSelect,
  selecting,
  compact,
  extras,
  trend,
}: {
  model: PivotModel;
  view: ChartType;
  options: AnalysisOptions;
  handlers?: PivotHandlers;
  chartRef?: React.MutableRefObject<ChartHandle | null>;
  /**
   * Chart point clicked: innermost row member under the point, the mouse position, and the pivot row and column the
   * point stands for (for details of the clicked number, CWBA-146).
   */
  onPoint?: (cell: PivotHeaderCell | null, at: { x: number; y: number }, ref: ChartPointRef) => void;
  /**
   * Several rows selected (CWBA-145): the members under a brushed range, rectangle or lasso ('brush', [] when the
   * brush is cleared), or one more point shift-clicked ('add'). Charts that can be brushed show the brush tools
   * only when this is set.
   */
  onSelect?: (cells: PivotHeaderCell[], how: 'brush' | 'add') => void;
  /** Whether a selection made here is still in force; when it turns false the brushed area is removed. */
  selecting?: boolean;
  compact?: boolean;
  /** A forecast, reference lines and event markers drawn over the chart (CWBA-168). */
  extras?: ChartExtras;
  /** Tables: a sparkline of each row across the columns (CWBA-793). */
  trend?: 'line' | 'bar';
}) {
  const dark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const [mapReady, setMapReady] = useState<string | null>(null);
  const isMap = view === 'geomap' || view === 'usmap' || view === 'regionmap' || view === 'pointmap';
  // the map a view needs, loaded on first use (a region map: its country's own file, CWBA-794)
  const mapKey = view === 'regionmap' ? `regionmap:${(options.mapCountry ?? '').toUpperCase()}` : view;
  useEffect(() => {
    if (view === 'geomap' || view === 'pointmap') ensureWorldMap().then(() => setMapReady(view));
    if (view === 'usmap') ensureUsStatesMap().then(() => setMapReady('usmap'));
    if (view === 'regionmap') {
      const key = `regionmap:${(options.mapCountry ?? '').toUpperCase()}`;
      if (!options.mapCountry) setMapReady(key);
      else ensureRegionMap(options.mapCountry).then(() => setMapReady(key));
    }
  }, [view, options.mapCountry]);
  const built = useMemo(() => {
    if (view === 'table' || view === 'kpi' || (isMap && mapReady !== mapKey)) return null;
    const b = buildChart(model, view, options, dark);
    return extras ? { ...b, option: withExtras(b.option, view, extras, seriesColors(options)) } : b;
  }, [model, view, options, dark, mapReady, mapKey, extras]);
  const lastPointer = useRef({ x: 0, y: 0 });
  /** The innermost row member of a row: the one a point stands for. */
  const innermost = (rowIndex: number) => [...(model.rows[rowIndex]?.headers ?? [])].reverse().find((h) => h.member) ?? null;

  if (view === 'table') {
    return (
      <div className="h-full overflow-auto">
        <PivotTable model={model} emptyText={options.emptyCellText} compact={compact} trend={trend} trendColor={seriesColors(options)[0]} {...handlers} />
      </div>
    );
  }
  if (view === 'kpi') {
    const data = model.rows.filter((r) => r.kind === 'data');
    const tiles = model.columns
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => !c.key.startsWith('coltotal-'))
      .map(({ c, i }) => {
        const vals = data.map((r) => r.values[i]).filter((v): v is number => v !== null);
        // the cube's grand total; only sums and counts may be added up instead (CWBA-406)
        const total = data.length === 1 ? vals[0] ?? null : model.rows.find((r) => r.kind === 'total' && r.totalType === 'AGG')?.values[i] ?? (c.additive && !model.truncated && vals.length ? vals.reduce((a, b) => a + b, 0) : null);
        return { label: [...c.path.map((p) => p.caption), c.measure.caption].filter(Boolean).join(' · '), value: total, fmt: c.format, spark: vals };
      });
    return (
      <div className="grid h-full auto-rows-fr gap-3 overflow-auto p-1" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${compact ? 140 : 180}px, 1fr))` }}>
        {tiles.map((t, i) => (
          <div key={i} className="flex flex-col justify-between rounded-xl border border-line bg-surface p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-ink-soft">{t.label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-ink">{t.value === null ? '—' : formatNumber(t.value, t.fmt)}</div>
            {t.spark.length > 1 && <Spark values={t.spark} />}
          </div>
        ))}
      </div>
    );
  }
  if (isMap && mapReady !== mapKey) return <div className="flex h-full items-center justify-center"><Spinner label={t('view.loadingMap')} /></div>;
  // a saved chart keeps its type: it says why it can't be drawn rather than show shares of a total that doesn't exist
  const problem = sumsOnly(view, needsSums(view) ? model.columns.filter((c) => !c.key.startsWith('coltotal-') && !c.measure.hideInChart).map((c) => ({ name: c.measure.caption, adds: !!c.additive })) : []);
  if (problem) return <div role="status" className="flex h-full items-center justify-center p-4 text-center text-sm text-ink-soft"><p className="max-w-md">{problem}</p></div>;
  const multiIdx = options.multiChartLevel ? model.rowLevels.findIndex((l) => l.level === options.multiChartLevel) : -1;
  if (multiIdx >= 0 && model.rowLevels.length > 1) {
    // Small multiples: one chart per member of the chosen row level, sharing everything else.
    const groups = new Map<string, PivotModel['rows']>();
    model.rows.filter((r) => r.kind === 'data').forEach((r) => {
      const k = r.headers[multiIdx]?.caption ?? '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push({ ...r, headers: r.headers.filter((_, i) => i !== multiIdx) });
    });
    const sub = (rows: PivotModel['rows']): PivotModel => ({ ...model, rowLevels: model.rowLevels.filter((_, i) => i !== multiIdx), rows });
    return (
      <div className="grid h-full auto-rows-[minmax(220px,1fr)] gap-3 overflow-auto" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 220 : 320}px, 1fr))` }}>
        {[...groups.entries()].map(([k, rows]) => (
          <div key={k} className="flex min-h-0 flex-col rounded-lg border border-line p-2">
            <div className="truncate text-xs font-semibold text-ink">{k}</div>
            <div className="min-h-0 flex-1">
              <AnalysisView model={sub(rows)} view={view} options={{ ...options, multiChartLevel: null, legend: 'none' }} onPoint={onPoint} onSelect={onSelect} selecting={selecting} compact />
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div
      className="h-full w-full"
      onMouseDown={(e: MouseEvent) => (lastPointer.current = { x: e.clientX, y: e.clientY })}
    >
      <Chart
        option={built!.option}
        handleRef={chartRef}
        brush={onSelect ? built!.brush : undefined}
        brushActive={selecting}
        onBrush={(points) => {
          const seen = new Set<string>();
          const rows = [...new Set(points.map((p) => built!.resolve(p).rowIndex).filter((i): i is number => i !== null))].sort((a, b) => a - b);
          const cells = rows.map(innermost).filter((c): c is PivotHeaderCell => !!c && !seen.has(c.member!.u) && !!seen.add(c.member!.u));
          onSelect?.(cells, 'brush');
        }}
        onPointClick={(p, how) => {
          const ref = built!.resolve(p);
          const cell = ref.rowIndex !== null ? innermost(ref.rowIndex) : null;
          if (how.shift && onSelect) {
            if (cell) onSelect([cell], 'add');
          } else onPoint?.(cell, lastPointer.current, ref);
        }}
      />
    </div>
  );
}

function Spark({ values }: { values: number[] }) {
  const w = 160;
  const h = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - ((v - min) / (max - min || 1)) * (h - 4)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-8 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill="var(--color-accent-soft)" />
      <path d={d} fill="none" stroke="var(--color-accent)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill="var(--color-accent)" />
    </svg>
  );
}
