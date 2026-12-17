import { ArrowDown, ArrowUp, ArrowRight } from 'lucide-react';
import type { MouseEvent } from 'react';
import { conditionalStyle, formatNumber, styleColor } from '../lib/format';
import type { PivotHeaderCell, PivotModel } from '../lib/pivot';
import type { LevelField, MeasureField } from '../lib/types';

export interface PivotHandlers {
  onMemberMenu?: (cell: PivotHeaderCell, e: MouseEvent) => void;
  onMemberClick?: (cell: PivotHeaderCell) => void;
  onLevelMenu?: (level: LevelField, axis: 'rows' | 'columns', e: MouseEvent) => void;
  onMeasureMenu?: (m: MeasureField, e: MouseEvent) => void;
  onCellClick?: (rowIndex: number, colIndex: number) => void;
  onCellMenu?: (rowIndex: number, colIndex: number, e: MouseEvent) => void;
}

export function PivotTable({ model, emptyText = '-', compact, ...h }: { model: PivotModel; emptyText?: string; compact?: boolean } & PivotHandlers) {
  const nColLevels = model.columnLevels.length;
  const multiMeasure = new Set(model.columns.map((c) => c.measureIndex)).size > 1 || nColLevels === 0;
  const headerRows = nColLevels + (multiMeasure ? 1 : 0) || 1;

  // column header spans: for level k, consecutive columns sharing path[0..k] merge
  const colSpans: { caption: string; span: number; cell?: PivotHeaderCell }[][] = [];
  for (let k = 0; k < nColLevels; k++) {
    const row: { caption: string; span: number; cell?: PivotHeaderCell }[] = [];
    model.columns.forEach((c, i) => {
      const prev = i > 0 ? model.columns[i - 1] : null;
      const same = prev && c.path.slice(0, k + 1).every((p, j) => p.caption === prev.path[j]?.caption) && !c.key.startsWith('coltotal-') === !prev.key.startsWith('coltotal-');
      if (same) row[row.length - 1].span++;
      else row.push({ caption: c.path[k]?.caption ?? '', span: 1, cell: c.path[k]?.member ? { caption: c.path[k].caption, member: c.path[k].member, level: model.columnLevels[k] } : undefined });
    });
    colSpans.push(row);
  }

  // row header spans: data rows only merge with data rows
  const rowSpan: number[][] = model.rows.map(() => model.rowLevels.map(() => 1));
  for (let k = 0; k < model.rowLevels.length; k++) {
    let start = 0;
    for (let r = 1; r <= model.rows.length; r++) {
      const cur = model.rows[r];
      const ref = model.rows[start];
      const same =
        cur &&
        cur.kind === 'data' &&
        ref.kind === 'data' &&
        k < model.rowLevels.length - 1 &&
        cur.headers.slice(0, k + 1).every((x, j) => x.caption === ref.headers[j].caption);
      if (same) {
        rowSpan[start][k]++;
        rowSpan[r][k] = 0;
      } else start = r;
    }
  }

  const pad = compact ? 'text-xs' : 'text-[13px]';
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
                        {c.key.startsWith('coltotal-') ? `${c.measure.caption} total` : c.measure.caption}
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
            </tr>
          );
        })}
      </thead>
      <tbody>
        {model.rows.map((row, r) => (
          <tr key={row.key + r} className={row.kind}>
            {row.headers.length === 0 && <th className="rowhead">{row.kind === 'total' ? 'Total' : ''}</th>}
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
            {row.values.map((v, c) => {
              const col = model.columns[c];
              if (!col) return null;
              const st = row.kind === 'data' ? conditionalStyle(col.measure.conditional, v, model.stats[c]?.min ?? 0, model.stats[c]?.max ?? 0) : {};
              const text =
                // a total that doesn't exist (a rank's, say) is blank, not the text for an empty cell
                v === null ? (row.kind === 'data' && !col.key.startsWith('coltotal-') ? emptyText : '') : row.kind === 'data' && row.formatted[c] && !(col.measure.format && col.measure.format.category !== 'default') ? row.formatted[c]! : formatNumber(v, col.format);
              return (
                <td
                  key={c}
                  className="num relative"
                  style={{ background: st.background, color: row.kind === 'data' ? styleColor(row.styles?.[c]) : undefined }}
                  onClick={() => h.onCellClick?.(r, c)}
                  onContextMenu={(e) => {
                    if (!h.onCellMenu || row.kind !== 'data') return;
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
          </tr>
        ))}
      </tbody>
    </table>
  );
}
