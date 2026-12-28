/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { CONTEXT } from '../lib/api';
import { pathId } from '../lib/repo';
import { studioUrl } from '../lib/route';
import type { DrillLink, MetaColumn, ReportFilter, ReportSpec } from '../lib/types';

/**
 * Drill links (CWBA-101): the URL a link opens for a row, the same one the engine builds (DrillLinks on the server).
 * `value(field)` gives the row's value of a report field.
 */
export function drillHref(link: DrillLink, value: (field: string) => unknown): string {
  const q = (link.params ?? [])
    .map((p) => `${encodeURIComponent(p.name)}=${encodeURIComponent(String(value(p.field) ?? ''))}`)
    .join('&');
  const base = link.type === 'url' ? link.target : link.type === 'prpt' ? `${CONTEXT}/api/repos/${pathId(link.target)}/viewer` : studioUrl(null, link.target, 'view');
  return q ? `${base}${base.includes('?') ? '&' : '?'}${q}` : base;
}

/**
 * What a Studio report does with URL parameters (a drill link's target): a parameter named after a filter sets that
 * filter's values; one named after a model column filters on that column (one or more values).
 */
export function urlFilters(spec: ReportSpec, search: string, columns: Map<string, MetaColumn>) {
  const qs = new URLSearchParams(search);
  const promptValues: Record<string, string[]> = {};
  const extraFilters: ReportFilter[] = [];
  for (const key of new Set(qs.keys())) {
    const values = qs.getAll(key).filter((v) => v !== '');
    if (!values.length) continue;
    if (spec.filters.some((f) => f.id === key)) promptValues[key] = values;
    else if (columns.has(key)) {
      const c = columns.get(key)!;
      extraFilters.push({ id: `url-${key}`, column: key, category: c.category, caption: c.name, dataType: c.dataType, op: 'IN', values } as ReportFilter);
    }
  }
  return { promptValues, extraFilters };
}
