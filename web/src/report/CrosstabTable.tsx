/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { formatValue } from '../lib/format';
import type { MetaQueryResult, ReportSpec } from '../lib/types';
import { cx } from '../components/ui';
import { analysisTexts } from '../i18n/analysis';
import { reportTexts } from '../i18n/report';
import { pivot } from './crosstab';

const label = (v: unknown) => (v === null || v === undefined ? reportTexts('formula.empty') : typeof v === 'number' && Number.isInteger(v) ? String(v) : String(v));

/** The live crosstab (CWBA-100), laid out as the engine does it: column headers by level, a total column per measure. */
export function CrosstabTable({ spec, data }: { spec: ReportSpec; data: MetaQueryResult }) {
  const x = spec.crosstab!;
  const p = pivot(spec, data);
  const col = (f: string) => spec.columns.find((c) => c.column === f);
  const cap = (f: string) => col(f)?.caption ?? spec.groups.find((g) => g.column === f)?.caption ?? f;
  const nm = x.measures.length;
  const totals = x.totals !== false;
  return (
    <div className={cx('rpt', `rpt-${spec.options.template}`)} data-testid="crosstab">
      <table>
        <thead>
          {x.columns.map((f, level) => (
            <tr key={f}>
              {x.rows.map((r, i) => <th key={r}>{level === x.columns.length - 1 && i === 0 ? '' : ''}</th>)}
              {p.colKeys.map((k, ci) => (
                <th key={ci} colSpan={nm} style={{ textAlign: 'center' }}>
                  <div className="text-xs font-normal opacity-70">{cap(f)}</div>
                  {label(k[level])}
                </th>
              ))}
              {totals && level === 0 && <th rowSpan={x.columns.length} colSpan={nm} style={{ textAlign: 'center', verticalAlign: 'bottom' }}>{analysisTexts('pivot.total')}</th>}
            </tr>
          ))}
          <tr>
            {x.rows.map((r) => <th key={r}>{cap(r)}</th>)}
            {[...p.colKeys.flatMap((_, ci) => x.measures.map((m) => ({ k: `${ci}-${m}`, m }))), ...(totals ? x.measures.map((m) => ({ k: `t-${m}`, m })) : [])].map(({ k, m }) => (
              <th key={k} style={{ textAlign: 'right' }}>{cap(m)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.rowKeys.map((rk, ri) => (
            <tr key={ri} className="data">
              {rk.map((v, i) => <td key={i} style={{ fontWeight: 600 }}>{label(v)}</td>)}
              {p.colKeys.flatMap((_, ci) => x.measures.map((m, mi) => (
                <td key={`${ci}-${mi}`} style={{ textAlign: 'right' }}>{formatValue(p.cell(ri, ci, mi) ?? 0, 'NUMERIC', col(m)?.format)}</td>
              )))}
              {totals && x.measures.map((m, mi) => <td key={`t${mi}`} style={{ textAlign: 'right', fontWeight: 600 }}>{formatValue(p.total(ri, mi), 'NUMERIC', col(m)?.format)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
