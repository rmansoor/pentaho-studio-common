import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ensureUsStatesMap, ensureWorldMap } from '../lib/geo';
import { Spinner } from '../components/ui';
import { Chart, type ChartHandle } from '../components/Chart';
import { formatNumber } from '../lib/format';
import { buildChart } from '../lib/chart';
import type { PivotHeaderCell, PivotModel } from '../lib/pivot';
import type { AnalysisOptions, ChartType } from '../lib/types';
import { PivotTable, type PivotHandlers } from './PivotTable';

/** Renders a pivot model as a table, chart or KPI tiles. Shared by the editor and dashboard widgets. */
export function AnalysisView({
  model,
  view,
  options,
  handlers,
  chartRef,
  onPoint,
  compact,
}: {
  model: PivotModel;
  view: ChartType;
  options: AnalysisOptions;
  handlers?: PivotHandlers;
  chartRef?: React.MutableRefObject<ChartHandle | null>;
  /** Chart point clicked: innermost row member under the point, plus the mouse position. */
  onPoint?: (cell: PivotHeaderCell | null, at: { x: number; y: number }) => void;
  compact?: boolean;
}) {
  const dark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const [mapReady, setMapReady] = useState<string | null>(null);
  const isMap = view === 'geomap' || view === 'usmap';
  useEffect(() => {
    if (view === 'geomap') ensureWorldMap().then(() => setMapReady('geomap'));
    if (view === 'usmap') ensureUsStatesMap().then(() => setMapReady('usmap'));
  }, [view]);
  const built = useMemo(
    () => (view === 'table' || view === 'kpi' || (isMap && mapReady !== view) ? null : buildChart(model, view, options, dark)),
    [model, view, options, dark, mapReady],
  );
  const lastPointer = useRef({ x: 0, y: 0 });

  if (view === 'table') {
    return (
      <div className="h-full overflow-auto">
        <PivotTable model={model} emptyText={options.emptyCellText} compact={compact} {...handlers} />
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
        const total = data.length === 1 ? vals[0] ?? null : model.rows.find((r) => r.kind === 'total')?.values[i] ?? vals.reduce((a, b) => a + b, 0);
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
  if (isMap && mapReady !== view) return <div className="flex h-full items-center justify-center"><Spinner label="Loading map…" /></div>;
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
              <AnalysisView model={sub(rows)} view={view} options={{ ...options, multiChartLevel: null, legend: 'none' }} onPoint={onPoint} compact />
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
        onPointClick={(p) => {
          const ref = built!.resolve(p);
          const row = ref.rowIndex !== null ? model.rows[ref.rowIndex] : null;
          const cell = row ? [...row.headers].reverse().find((h) => h.member) ?? null : null;
          onPoint?.(cell, lastPointer.current);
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
