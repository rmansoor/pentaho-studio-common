import type { PivotModel } from './pivot';
import type { NumberFormat, ReportSpec } from './types';
import type { ReportLine } from '../report/reportModel';

/** Excel number format for a Studio NumberFormat. */
export function excelFormat(f?: NumberFormat): string | undefined {
  if (!f || f.category === 'default') return '#,##0.##';
  const dec = f.decimals > 0 ? '.' + '0'.repeat(f.decimals) : '';
  if (f.category === 'percent') return `0${dec}%`;
  if (f.category === 'currency') return `"${(f.currencySymbol ?? '$').replace(/"/g, '')}"#,##0${dec}`;
  return `#,##0${dec}`;
}

type Cell = { value: string | number | boolean | null; format?: string; fontWeight?: 'bold'; backgroundColor?: string } | null;

async function save(fileName: string, rows: Cell[][], widths: number[]) {
  // Loaded on demand so the writer is not part of the main bundle.
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const data = rows.map((r) => r.map((c) => (c && c.value !== null ? c : null)));
  await writeExcelFile(data as never, { columns: widths.map((width) => ({ width })) } as never).toFile(fileName);
}

const head = (v: string): Cell => ({ value: v, fontWeight: 'bold', backgroundColor: '#E8ECFF' });

export async function pivotToXlsx(fileName: string, model: PivotModel) {
  const header = [
    ...model.rowLevels.map((l) => head(l.caption)),
    ...model.columns.map((c) => head([...c.path.map((p) => p.caption), c.key.startsWith('coltotal-') ? `${c.measure.caption} total` : c.measure.caption].filter(Boolean).join(' / '))),
  ];
  const body: Cell[][] = model.rows.map((r) => {
    const bold = r.kind !== 'data' ? ('bold' as const) : undefined;
    return [
      ...r.headers.map((h) => ({ value: h.caption, fontWeight: bold })),
      ...r.values.map((v, i) => (v === null ? null : { value: v, format: excelFormat(model.columns[i]?.format), fontWeight: bold })),
    ];
  });
  const widths = header.map((_, i) => (i < model.rowLevels.length ? 22 : 16));
  await save(fileName, [header, ...body], widths);
}

export async function reportToXlsx(fileName: string, spec: ReportSpec, lines: ReportLine[]) {
  const header = spec.columns.map((c) => head(c.caption));
  const body: Cell[][] = [];
  for (const l of lines) {
    if (l.kind === 'group-head') {
      body.push([{ value: l.label ?? '', fontWeight: 'bold', backgroundColor: '#F2F4FA' }, ...spec.columns.slice(1).map(() => null)]);
      continue;
    }
    const bold = l.kind === 'data' ? undefined : ('bold' as const);
    body.push(
      spec.columns.map((c, i) => {
        const v = l.values[i];
        if (i === 0 && l.kind !== 'data' && (v === null || v === undefined)) return { value: l.label ?? '', fontWeight: bold };
        if (v === null || v === undefined) return null;
        if (typeof v === 'number') return { value: v, format: excelFormat(c.format), fontWeight: bold };
        return { value: typeof v === 'boolean' ? v : String(v), fontWeight: bold };
      }),
    );
  }
  await save(fileName, [header, ...body], spec.columns.map((c) => (c.dataType === 'NUMERIC' ? 16 : 28)));
}
