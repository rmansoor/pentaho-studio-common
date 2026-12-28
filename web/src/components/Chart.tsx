/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import type { EChartsOption } from 'echarts';
import type { BrushMode } from '../lib/chart';
import { sharedTexts as tx } from '../i18n/shared';

export type { BrushMode };

export interface ChartHandle {
  toDataURL: () => string | null;
}

/** A point ECharts reports: which series and which item in it. */
export interface ChartPoint {
  seriesIndex?: number;
  dataIndex?: number;
  data?: unknown;
}


interface Props {
  option: EChartsOption;
  /** A point was clicked; `shift` when the shift (or ctrl/cmd) key was held, to add to a selection. */
  onPointClick?: (params: ChartPoint, how: { shift: boolean }) => void;
  /** Turns on the brush tools; `onBrush` gets the points inside the brushed area when the drag ends, or [] when cleared. */
  brush?: BrushMode;
  onBrush?: (points: ChartPoint[]) => void;
  /** While false, any brushed area is removed (the selection was cleared somewhere else, e.g. a filter chip). */
  brushActive?: boolean;
  handleRef?: React.MutableRefObject<ChartHandle | null>;
  className?: string;
}

/** The ECharts brush tool and the toolbox buttons that pick it. */
export function brushOption(mode: BrushMode): EChartsOption {
  const types = mode === 'xy' ? ['rect', 'polygon', 'clear'] : [mode === 'x' ? 'lineX' : 'lineY', 'clear'];
  return {
    toolbox: {
      show: true,
      right: 4,
      top: 0,
      itemSize: 13,
      itemGap: 6,
      feature: {
        brush: {
          type: types as ('rect' | 'polygon' | 'lineX' | 'lineY' | 'clear')[],
          title: { rect: tx('chart.selectArea'), polygon: tx('chart.lasso'), lineX: tx('chart.selectRange'), lineY: tx('chart.selectRange'), clear: tx('chart.clearSelection') },
        },
      },
    },
    brush: {
      ...(mode === 'xy' ? {} : mode === 'x' ? { xAxisIndex: 0 } : { yAxisIndex: 0 }),
      brushMode: 'single',
      transformable: false,
      throttleType: 'debounce',
      throttleDelay: 150,
      outOfBrush: { colorAlpha: 0.25 },
      brushStyle: { borderWidth: 1, color: 'rgba(80,120,220,0.12)', borderColor: 'rgba(80,120,220,0.7)' },
    },
  };
}

/** The points a brushselected event reports, one entry per selected item. */
export function brushedPoints(e: unknown): ChartPoint[] {
  const batch = (e as { batch?: { selected?: { seriesIndex: number; dataIndex: number[] }[] }[] }).batch ?? [];
  return batch.flatMap((b) => (b.selected ?? []).flatMap((s) => s.dataIndex.map((dataIndex) => ({ seriesIndex: s.seriesIndex, dataIndex }))));
}

/**
 * The categories a range brushed along a category axis covers, from a brushend event: the area's coordRange holds
 * the first and last category index. Null for other areas (rectangles, lassos), whose points come from brushselected.
 */
export function rangePoints(e: unknown): ChartPoint[] | null {
  const area = (e as { areas?: { brushType?: string; coordRange?: unknown }[] }).areas?.[0];
  if (!area || (area.brushType !== 'lineX' && area.brushType !== 'lineY')) return null;
  const r = area.coordRange;
  if (!Array.isArray(r) || r.length !== 2 || !r.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [a, b] = [Math.ceil(Math.min(r[0], r[1])), Math.floor(Math.max(r[0], r[1]))];
  const out: ChartPoint[] = [];
  for (let i = Math.max(0, a); i <= b; i++) out.push({ seriesIndex: 0, dataIndex: i });
  return out;
}

/** Thin ECharts wrapper: owns the instance, resizes with its container, forwards clicks and brushed selections. */
export function Chart({ option, onPointClick, brush, onBrush, brushActive = true, handleRef, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const inst = useRef<echarts.ECharts | null>(null);
  const clickRef = useRef(onPointClick);
  clickRef.current = onPointClick;
  const brushRef = useRef(onBrush);
  brushRef.current = onBrush;

  useEffect(() => {
    if (!el.current) return;
    const chart = echarts.init(el.current, undefined, { renderer: 'canvas' });
    inst.current = chart;
    chart.on('click', (p) => {
      const ev = (p as { event?: { event?: MouseEvent } }).event?.event;
      clickRef.current?.(p as ChartPoint, { shift: !!ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey) });
    });
    // brushselected fires while dragging and on every redraw, debounced, so the last one comes after brushend: the
    // selection is published by the first brushselected after the drag ends
    let latest: ChartPoint[] = [];
    let ended: number | null = null;
    const publish = () => {
      if (ended !== null) window.clearTimeout(ended);
      ended = null;
      brushRef.current?.(latest);
    };
    chart.on('brushselected', (e) => {
      latest = brushedPoints(e);
      if (ended !== null) publish();
    });
    chart.on('brushend', (e) => {
      // a range on a category axis: its categories, read from the area (line series don't report selected points)
      const range = rangePoints(e);
      if (range) {
        latest = range;
        publish();
        return;
      }
      // a fallback in case no brushselected follows (nothing changed since the last one)
      ended = window.setTimeout(publish, 600);
    });
    chart.on('brush', (e) => {
      if ((e as { command?: string }).command === 'clear') brushRef.current?.([]);
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el.current);
    if (handleRef) {
      handleRef.current = {
        toDataURL: () => chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#fff' }),
      };
    }
    return () => {
      if (ended !== null) window.clearTimeout(ended);
      ro.disconnect();
      chart.dispose();
      inst.current = null;
    };
  }, [handleRef]);

  useEffect(() => {
    inst.current?.setOption(brush ? { ...option, ...brushOption(brush) } : option, true);
  }, [option, brush]);

  useEffect(() => {
    // removing the areas this way doesn't send command 'clear', so it doesn't publish an empty selection
    if (!brushActive) inst.current?.dispatchAction({ type: 'brush', areas: [] });
  }, [brushActive]);

  return <div ref={el} className={className ?? 'h-full w-full'} />;
}
