/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { sharedTexts } from '../i18n/shared';

/** A small inline bar or line chart of a series (CWBA-99), like the engine's sparkline elements. */
export function Sparkline({ values, type, color = '#3d4ed8', width = 120, height = 18 }: { values: number[]; type: 'bar' | 'line'; color?: string; width?: number; height?: number }) {
  if (!values.length) return null;
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const y = (v: number) => height - ((v - min) / span) * height;
  if (type === 'line') {
    const step = values.length > 1 ? width / (values.length - 1) : 0;
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    return (
      <svg width={width} height={height} role="img" aria-label={sharedTexts('sparkline', { count: String(values.length) })}>
        <path d={d} fill="none" stroke={color} strokeWidth={1.5} />
      </svg>
    );
  }
  const bw = width / values.length;
  return (
    <svg width={width} height={height} role="img" aria-label={sharedTexts('sparkline', { count: String(values.length) })}>
      {values.map((v, i) => (
        <rect key={i} x={i * bw + 0.5} width={Math.max(1, bw - 1.5)} y={Math.min(y(v), y(0))} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={color} />
      ))}
    </svg>
  );
}
