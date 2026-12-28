/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { NEEDS_SUMS_HINT, chartChoices, sumsOnly, type ChartMeasure } from '../lib/chart';
import type { ChartType } from '../lib/types';
import { Select } from './ui';

/**
 * A chart type list (CWBA-417). A type that can't show the chosen measures says so beside its name and can't be picked;
 * one that's picked already stays, with the reason underneath.
 */
export function ChartTypeSelect<T extends ChartType | ''>({ value, current, measures, onChange, table = false, extra = [], className }: {
  value: T;
  /** The type drawn now, when the value doesn't say it ("As saved"). */
  current?: ChartType;
  measures: ChartMeasure[];
  onChange: (v: T) => void;
  /** Offer the table too. */
  table?: boolean;
  extra?: { value: T; label: string }[];
  className?: string;
}) {
  const drawn = value === '' ? current : (value as ChartType);
  const problem = drawn ? sumsOnly(drawn, measures) : null;
  return (
    <span className="block">
      <Select
        className={className}
        value={value}
        onChange={onChange}
        options={[...extra, ...chartChoices(measures).filter((c) => table || c.id !== 'table').map((c) => ({ value: c.id as T, label: c.blocked ? `${c.label} (${NEEDS_SUMS_HINT})` : c.label, disabled: c.blocked && c.id !== value }))]}
      />
      {problem && <span role="note" className="mt-1 block text-xs text-ink-soft">{problem}</span>}
    </span>
  );
}
