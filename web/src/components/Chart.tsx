import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import type { EChartsOption } from 'echarts';

export interface ChartHandle {
  toDataURL: () => string | null;
}

interface Props {
  option: EChartsOption;
  onPointClick?: (params: { seriesIndex?: number; dataIndex?: number; data?: unknown }) => void;
  handleRef?: React.MutableRefObject<ChartHandle | null>;
  className?: string;
}

/** Thin ECharts wrapper: owns the instance, resizes with its container, forwards clicks. */
export function Chart({ option, onPointClick, handleRef, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const inst = useRef<echarts.ECharts | null>(null);
  const clickRef = useRef(onPointClick);
  clickRef.current = onPointClick;

  useEffect(() => {
    if (!el.current) return;
    const chart = echarts.init(el.current, undefined, { renderer: 'canvas' });
    inst.current = chart;
    chart.on('click', (p) => clickRef.current?.(p as { seriesIndex?: number; dataIndex?: number; data?: unknown }));
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el.current);
    if (handleRef) {
      handleRef.current = {
        toDataURL: () => chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#fff' }),
      };
    }
    return () => {
      ro.disconnect();
      chart.dispose();
      inst.current = null;
    };
  }, [handleRef]);

  useEffect(() => {
    inst.current?.setOption(option, true);
  }, [option]);

  return <div ref={el} className={className ?? 'h-full w-full'} />;
}
