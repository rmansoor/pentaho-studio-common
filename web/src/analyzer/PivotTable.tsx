/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { ArrowDown, ArrowUp, ArrowRight } from 'lucide-react';
import type { MouseEvent } from 'react';
import { styleColor } from '../lib/format';
import { isTotalColumn } from '../lib/details';
import type { PivotHeaderCell, PivotModel } from '../lib/pivot';
import { cellStyle, cellText, headerSpans, labelSpans, measureHeading, showsMeasures } from '../lib/pivotLayout';
import type { LevelField, MeasureField } from '../lib/types';
import { analysisTexts as t } from '../i18n/analysis';
import { Sparkline } from '../components/Sparkline';

/**
 * The columns a row's trend is drawn from (CWBA-793): the first measure's, across the column members, without the
 * column totals; none when there are fewer than two.
 */
export function trendColumns(model: PivotModel): number[] {
  const first = model.columns.find((c) => !isTotalColumn(c))?.measureIndex;
  const cols = model.columns.flatMap((c, i) => (c.measureIndex === first && !isTotalColumn(c) ? [i] : []));
  return cols.length > 1 ? cols : [];
}

export interface PivotHandlers {
  onMemberMenu?: (cell: PivotHeaderCell, e: MouseEvent) => void;
  onMemberClick?: (cell: PivotHeaderCell) => void;
  onLevelMenu?: (level: LevelField, axis: 'rows' | 'columns', e: MouseEvent) => void;
  onMeasureMenu?: (m: MeasureField, e: MouseEvent) => void;
  onCellClick?: (rowIndex: number, colIndex: number) => void;
  onCellMenu?: (rowIndex: number, colIndex: number, e: MouseEvent) => void;
}

export function PivotTable({
  model,
  emptyText = '-',
  compact,
  trend,
  trendColor = '#3451d1',
  ...h
}: { model: PivotModel; emptyText?: string; compact?: boolean; /** A sparkline of each row across the columns (CWBA-793). */ trend?: 'line' | 'bar'; trendColor?: string } & PivotHandlers) {
  const multiMeasure = showsMeasures(model);
  const headerRows = model.columnLevels.length + (multiMeasure ? 1 : 0);
  const colSpans = headerSpans(model);
  const rowSpan = labelSpans(model);

  const pad = compact ? 'text-xs' : 'text-[13px]';
  const trendCols = trend ? trendColumns(model) : [];
  return (
    <table className={`pivot ${pad}`}>
      <thead>
        {Array.from({ length: headerRows }).map((_, hr) => {
          const isMeasureRow = multiMeasure && hr === headerRows - 1;
          return (
            <tr key={hr}>
              {hr === 0 &&
                (model.rowLevels.length ? (
                  model.rowLevels.map((l) => (
                    <th
                      key={l.level}
                      rowSpan={headerRows}
                      className="rowhead cursor-context-menu bg-col"
                      style={{ verticalAlign: 'bottom' }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        h.onLevelMenu?.(l, 'rows', e);
                      }}
                      onClick={(e) => h.onLevelMenu?.(l, 'rows', e)}
                    >
                      <span className="inline-flex items-center gap-1">
                        {l.caption}
                        {l.sort === 'ASC' && <ArrowUp size={12} />}
                        {l.sort === 'DESC' && <ArrowDown size={12} />}
                      </span>
                    </th>
                  ))
                ) : (
                  <th rowSpan={headerRows} className="rowhead" />
                ))}
              {isMeasureRow
                ? model.columns.map((c, i) => (
                    <th
                      key={i}
                      className="cursor-context-menu bg-row text-right"
                      onContextMenu={(e) => {
                        e.preventDefault();
                        h.onMeasureMenu?.(c.measure, e);
                      }}
                      onClick={(e) => h.onMeasureMenu?.(c.measure, e)}
                    >
                      <span className="inline-flex items-center gap-1">
                        {measureHeading(c)}
                        {c.measure.sort === 'ASC' && <ArrowUp size={12} />}
                        {c.measure.sort === 'DESC' && <ArrowDown size={12} />}
                      </span>
                    </th>
                  ))
                : colSpans[hr]?.map((s, i) => (
                    <th
                      key={i}
                      colSpan={s.span}
                      className="cursor-context-menu"
                      onContextMenu={(e) => {
                        if (!s.cell) return;
                        e.preventDefault();
                        h.onMemberMenu?.(s.cell, e);
                      }}
                    >
                      {s.caption}
                    </th>
                  ))}
              {hr === 0 && trendCols.length > 0 && (
                <th rowSpan={headerRows} className="text-left" data-trend-head>
                  {t('view.trend')}
                </th>
              )}
            </tr>
          );
        })}
      </thead>
      <tbody>
        {model.rows.map((row, r) => (
          <tr key={row.key + r} className={row.kind}>
            {row.headers.length === 0 && <th className="rowhead">{row.kind === 'total' ? t('view.total') : ''}</th>}
            {row.headers.map((cell, k) =>
              rowSpan[r][k] === 0 ? null : (
                <th
                  key={k}
                  rowSpan={rowSpan[r][k]}
                  className={`rowhead ${row.kind === 'data' && cell.member ? 'cursor-pointer hover:text-accent' : ''}`}
                  onContextMenu={(e) => {
                    if (row.kind !== 'data' || !cell.member) return;
                    e.preventDefault();
                    h.onMemberMenu?.(cell, e);
                  }}
                  onClick={() => row.kind === 'data' && cell.member && h.onMemberClick?.(cell)}
                >
                  {cell.caption}
                </th>
              ),
            )}
            {row.values.map((_, c) => {
              const col = model.columns[c];
              if (!col) return null;
              const st = cellStyle(model, row, c);
              const text = cellText(model, row, c, emptyText);
              return (
                <td
                  key={c}
                  className="num relative"
                  style={{ background: st.background, color: row.kind === 'data' ? styleColor(row.styles?.[c]) : undefined }}
                  onClick={() => h.onCellClick?.(r, c)}
                  onContextMenu={(e) => {
                    // details of every number, totals too (CWBA-501); a total that doesn't exist has none
                    if (!h.onCellMenu || ((row.kind !== 'data' || isTotalColumn(col)) && row.values[c] === null)) return;
                    e.preventDefault();
                    h.onCellMenu(r, c, e);
                  }}
                >
                  {st.bar && (
                    <span
                      className="pointer-events-none absolute inset-y-[3px] left-0.5 rounded-sm"
                      style={{ width: `calc(${st.bar.pct}% - 4px)`, background: st.bar.color, opacity: 0.85 }}
                    />
                  )}
                  <span className="relative inline-flex items-center gap-1">
                    {st.arrow &&
                      (st.arrow === 'up' ? (
                        <ArrowUp size={12} color={st.arrowColor} />
                      ) : st.arrow === 'down' ? (
                        <ArrowDown size={12} color={st.arrowColor} />
                      ) : (
                        <ArrowRight size={12} color={st.arrowColor} />
                      ))}
                    {text}
                  </span>
                </td>
              );
            })}
            {trendCols.length > 0 && (
              <td className="px-2" data-trend>
                <Sparkline values={trendCols.map((c) => row.values[c]).filter((v): v is number => v !== null)} type={trend!} color={trendColor} width={compact ? 80 : 110} height={compact ? 14 : 18} />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
