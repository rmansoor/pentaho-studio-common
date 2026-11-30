// ---------- shared ----------
/** Output formats a schedule can produce (reports offer all of them; analyses PDF and CSV). */
export type ScheduleFormat = 'pdf' | 'csv' | 'xlsx' | 'rtf' | 'html';
export type FileKind = 'analysis' | 'report' | 'dashboard';
export const EXT: Record<FileKind, string> = { analysis: 'xview', report: 'xtable', dashboard: 'xboard' };
export const KIND_BY_EXT: Record<string, FileKind> = { xview: 'analysis', xtable: 'report', xboard: 'dashboard' };
/** Each document type is served by its own Pentaho plugin. */
export const PLUGIN: Record<FileKind, string> = { analysis: 'analytics-studio', report: 'studio-reporting', dashboard: 'studio-dashboards' };
/** Per-plugin content generator that opens a new, unsaved document: {ctx}/api/repos/<plugin>/<bean>?type=<kind>. */
/** Product name of each plugin (browser tab titles). */
export const PRODUCT: Record<FileKind, string> = { analysis: 'Analytics Studio', report: 'Studio Reporting', dashboard: 'Studio Dashboards' };
export const NEW_BEAN: Record<FileKind, string> = { analysis: 'studio.new', report: 'reporting.new', dashboard: 'dashboards.new' };

export interface NumberFormat {
  category: 'default' | 'number' | 'currency' | 'percent';
  decimals: number;
  currencySymbol?: string;
  scale?: 'none' | 'K' | 'M' | 'B';
}

/** A dashboard parameter value: technical value (OLAP unique name or raw value) + display label. */
export interface ParamValue {
  u: string;
  c: string;
}

// ---------- OLAP metadata ----------
export interface CubeRef {
  catalog: string;
  schema?: string;
  cube: string;
}
export interface LevelMeta {
  uniqueName: string;
  name: string;
  caption: string;
  depth: number;
  levelType: string;
  cardinality: number;
  /** Mondrian AnalyzerDateFormat annotation, e.g. "[yyyy].['QTR'q].[MMM]" (enables date-relative filters). */
  dateFormat?: string;
}
export interface HierarchyMeta {
  uniqueName: string;
  name: string;
  caption: string;
  hasAll: boolean;
  allMember?: string | null;
  levels: LevelMeta[];
}
export interface DimensionMeta {
  uniqueName: string;
  name: string;
  caption: string;
  type: string;
  hierarchies: HierarchyMeta[];
}
export interface MeasureMeta {
  uniqueName: string;
  name: string;
  caption: string;
  aggregator: string;
  calculated: boolean;
  formatString?: string;
  description?: string;
}
export interface CubeMeta {
  catalog: string;
  cube: string;
  caption: string;
  measures: MeasureMeta[];
  dimensions: DimensionMeta[];
}

/** Compact member as returned by the backend. */
export interface OlapMember {
  u: string; // unique name
  c: string; // caption
  l: string; // level unique name
  h: string; // hierarchy unique name
  d: number; // depth
  k?: boolean; // has children
}
export interface CellSetJson {
  columns: OlapMember[][];
  rows: OlapMember[][];
  cells: [number | string | null, string | null][][];
  elapsedMs?: number;
}

// ---------- Analysis (Analyzer-like) ----------
export type SortDir = 'ASC' | 'DESC' | null;

export interface LevelField {
  level: string;
  hierarchy: string;
  caption: string;
  sort?: SortDir;
  showSubtotals?: boolean;
}

export type MeasureKind = 'base' | 'calc' | 'pctOf' | 'rank' | 'runningSum' | 'pctRunningSum' | 'trend';
export type TrendType = 'prev' | 'delta' | 'pctChange' | 'avg' | 'sum';
export type CondFormat =
  | 'none'
  | 'scale-gyr'
  | 'scale-ryg'
  | 'scale-byr'
  | 'scale-ryb'
  | 'bar-red'
  | 'bar-green'
  | 'bar-blue'
  | 'arrow-gr'
  | 'arrow-rg';
/** AGG = the cube's own total for the filtered set (correct for ratios); the rest are computed from visible cells. */
export type TotalType = 'AGG' | 'SUM' | 'AVG' | 'MIN' | 'MAX';

export interface MeasureField {
  id: string;
  kind: MeasureKind;
  base?: string; // base measure unique name
  caption: string;
  expression?: string; // for calc measures (MDX numeric expression)
  trend?: { type: TrendType; level: string; hierarchy: string; periods: number };
  format?: NumberFormat;
  conditional?: CondFormat;
  sort?: SortDir;
  totals?: TotalType[];
  hideInChart?: boolean;
}

interface FilterBase {
  id: string;
  level: string;
  hierarchy: string;
  caption: string; // level caption
}
export type OlapFilter =
  | (FilterBase & {
      kind: 'members';
      mode: 'include' | 'exclude';
      members: ParamValue[];
      /** Server-run snapshots only: wrap the member set in a parameter marker (see paramSet in mdx.ts). */
      param?: string;
    })
  | (FilterBase & { kind: 'captions'; mode: 'include' | 'exclude'; captions: string[] })
  | (FilterBase & { kind: 'topN'; mode: 'top' | 'bottom'; count: number; measure: string })
  | (FilterBase & {
      kind: 'measure';
      measure: string;
      op: 'GT' | 'GTE' | 'LT' | 'LTE' | 'EQ' | 'NEQ' | 'BETWEEN';
      values: number[];
    })
  | (FilterBase & { kind: 'contains'; text: string; negate?: boolean })
  | (FilterBase & { kind: 'lastN'; from: 'last' | 'first'; count: number; measure: string })
  | (FilterBase & { kind: 'relativeDate'; count: number; includeCurrent: boolean; dateFormat: string; asOf?: string | null });

export type ChartType =
  | 'table'
  | 'column'
  | 'stackedColumn'
  | 'pctColumn'
  | 'bar'
  | 'stackedBar'
  | 'pctBar'
  | 'line'
  | 'area'
  | 'stackedArea'
  | 'combo'
  | 'pie'
  | 'donut'
  | 'scatter'
  | 'bubble'
  | 'heatmap'
  | 'treemap'
  | 'sunburst'
  | 'funnel'
  | 'gauge'
  | 'waterfall'
  | 'radar'
  | 'boxplot'
  | 'geomap'
  | 'usmap'
  | 'kpi';

export interface AnalysisOptions {
  showEmpty: boolean;
  grandTotalRows: boolean;
  grandTotalCols: boolean;
  multiChartLevel?: string | null;
  legend: 'top' | 'right' | 'bottom' | 'none';
  dataLabels: boolean;
  palette: string;
  emptyCellText: string;
  autoRefresh: boolean;
  scheduleFormat?: ScheduleFormat;
}

export interface AnalysisSpec {
  version: 1;
  kind: 'analysis';
  title: string;
  description?: string;
  catalog: string;
  cube: string;
  rows: LevelField[];
  columns: LevelField[];
  measures: MeasureField[];
  filters: OlapFilter[];
  view: ChartType;
  options: AnalysisOptions;
  /** Written on save so the server can run the file without a browser (scheduling, PDF export). */
  exec?: {
    mdx: string;
    totalsMdx?: string | null;
    measureCaptions: Record<string, string>;
    filterText?: string;
    filterParts?: { param?: string; text: string }[];
    params?: { name: string; label: string; level: string; hierarchy: string; values: ParamValue[]; allowAll?: boolean }[];
  };
}

// ---------- Metadata (Interactive-Reporting-like) ----------
export interface ModelRef {
  domain: string;
  model: string;
  name: string;
  description?: string;
}
export interface MetaColumn {
  id: string;
  category: string;
  name: string;
  description?: string;
  dataType: string; // STRING NUMERIC DATE BOOLEAN ...
  fieldType?: string | null;
  defaultAggregation: string;
  aggregations: string[];
  mask?: string;
}
export interface MetaCategory {
  id: string;
  name: string;
  columns: MetaColumn[];
}
export interface MetaModel {
  domain: string;
  model: string;
  name: string;
  categories: MetaCategory[];
}
export interface MetaQueryResult {
  columns: string[];
  rows: (string | number | boolean | null)[][];
  truncated: boolean;
  constraints?: string[];
  elapsedMs?: number;
}

export type SummaryType = 'NONE' | 'SUM' | 'AVERAGE' | 'COUNT' | 'COUNT_DISTINCT' | 'MINIMUM' | 'MAXIMUM';
export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  background?: string;
  fontSize?: number;
}
/**
 * A calculated column (CWBA-96). The column's `column` is its field name (`calc_…`); formulas are OpenFormula and
 * reference query fields and other calculated columns as [name]. Presets compute from a report column (`source`).
 */
export type CalcKind = 'formula' | 'pctTotal' | 'pctGroup' | 'running' | 'rank' | 'diffPrev';
export interface CalcDef {
  kind: CalcKind;
  formula?: string;
  source?: string;
  /** pctGroup: the group (0 = outermost); running: the group it restarts at, -1 never. Default: innermost. */
  level?: number;
  /** rank: largest first (desc) or smallest first. */
  dir?: 'desc' | 'asc';
  /** Model fields the formula uses that are not report columns: fetched with the query, not shown. */
  refs?: { column: string; aggregation: string }[];
}
export interface CalcError {
  message: string;
  /** 1-based position of the problem in the formula. */
  column?: number;
}

/**
 * A drill link (CWBA-101): open a Studio document (its viewer applies the parameters as filters), a .prpt (Pentaho
 * report viewer) or a URL, with parameters from the row: name = what the target expects, field = a report field.
 */
export interface DrillLink {
  type: 'studio' | 'prpt' | 'url';
  /** Repository path, or the URL. */
  target: string;
  params?: { name: string; field: string }[];
}

/** A conditional formatting rule on a report column (CWBA-95); compiled to engine style formulas. */
export interface CondRule {
  id: string;
  kind: 'value' | 'rank' | 'scale' | 'icons';
  /** value: comparison with values[0] (BETWEEN: values[0]..values[1]). */
  op?: 'GT' | 'GTE' | 'LT' | 'LTE' | 'EQ' | 'NEQ' | 'BETWEEN';
  values?: number[];
  /** rank: top/bottom N rows, or N percent of the rows, per group. */
  rank?: { dir: 'top' | 'bottom'; n: number; percent: boolean };
  /** scale: background from low (group minimum) to high (group maximum). */
  scale?: { low: string; high: string };
  /** icons: arrows by position between the group's minimum and maximum. */
  icons?: 'arrows';
  /** value and rank rules: the style to apply. */
  style?: { color?: string; background?: string; bold?: boolean; italic?: boolean };
}
export interface ReportColumn {
  id: string;
  column: string;
  category: string;
  caption: string;
  dataType: string;
  aggregation: string; // NONE SUM AVERAGE COUNT COUNT_DISTINCT MINIMUM MAXIMUM
  summary: SummaryType;
  sort?: SortDir;
  format?: NumberFormat & { date?: 'iso' | 'short' | 'long' };
  style?: CellStyle;
  width?: number;
  /** Conditional formatting (numeric columns). */
  rules?: CondRule[];
  /** Calculated column (CWBA-96): values computed, not queried. */
  calc?: CalcDef;
  /** Show a value only when it differs from the row above; again at each group and page (CWBA-97). */
  hideRepeated?: boolean;
  /** Set on the leading columns of groups laid out as columns: index of the group (display only). */
  groupIndex?: number;
  /** Total rows show a small chart of the group's detail values instead of a number (CWBA-99). */
  /** by: consecutive rows with the same value of this field add up to one point (e.g. a month column). */
  sparkline?: { type: 'bar' | 'line'; by?: string };
  /** Clicking a value opens this (CWBA-101). */
  link?: DrillLink;
}
export interface ReportGroup {
  id: string;
  column: string;
  category: string;
  caption: string;
  dataType: string;
  sort: 'ASC' | 'DESC';
  showSummary: boolean;
  /** Group layout (CWBA-97). Each group after the first starts a new page (and a new sheet in Excel). */
  pageBreakBefore?: boolean;
  /** Avoid splitting the group across pages. */
  keepTogether?: boolean;
  /** Repeat the group header at the top of continued pages. */
  repeatHeader?: boolean;
  /** Footer row label; {value} is the group value. Default "{value} total". */
  footerLabel?: string;
  /** "column": the value is a leading detail column instead of a header row. */
  layout?: 'header' | 'column';
  /** With layout "column": show the value only when it changes (default true). */
  hideRepeated?: boolean;
  /** Clicking the group value opens this (CWBA-101). */
  link?: DrillLink;
}
export type MetaOp =
  | 'EQUAL'
  | 'NOT_EQUAL'
  | 'IN'
  | 'NOT_IN'
  | 'GT'
  | 'GTE'
  | 'LT'
  | 'LTE'
  | 'BETWEEN'
  | 'CONTAINS'
  | 'NOT_CONTAINS'
  | 'BEGINS_WITH'
  | 'ENDS_WITH'
  | 'IS_NULL'
  | 'NOT_NULL';
export interface ReportFilter {
  id: string;
  column: string;
  category: string;
  caption: string;
  dataType: string;
  op: MetaOp;
  values: string[];
  combine?: 'AND' | 'OR';
  prompt?: ReportPrompt;
  /** Filter on a total instead of row values, e.g. AVERAGE of the column >= 250 (SQL HAVING; CWBA-175). */
  aggregation?: string;
}
/** Page setup for the engine's paginated output (PDF, print layout, .prpt); CWBA-93. */
export interface ReportPage {
  size: 'A4' | 'LETTER' | 'LEGAL';
  orientation: 'portrait' | 'landscape';
  /** Unit the margins are entered and stored in. */
  unit: 'mm' | 'in';
  margins: { top: number; right: number; bottom: number; left: number };
}
/** What a page header/footer slot shows (CWBA-94). */
export type BandToken = 'none' | 'text' | 'title' | 'page' | 'date' | 'datetime' | 'user' | 'filters';
export interface BandSlot {
  token: BandToken;
  /** Free text, for token 'text'. */
  text?: string;
}
/** Which pages a header/footer prints on. */
export type BandPages = 'all' | 'first' | 'last' | 'notFirst' | 'notLast';
export interface PageBand {
  left: BandSlot;
  center: BandSlot;
  right: BandSlot;
  pages: BandPages;
}
/** Report title band and page header/footer (CWBA-94). Absent: none of them. */
export interface ReportBands {
  /** Title band (title, subtitle, logo) at the top of page 1. */
  title: boolean;
  /** Repository path of a PNG, JPEG or GIF logo for the title band. */
  logo?: string;
  header?: PageBand;
  footer?: PageBand;
}
export interface ReportOptions {
  /** Table (default) or crosstab (CWBA-100). */
  layout?: 'table' | 'crosstab';
  /** Show only group and grand total rows (CWBA-99). */
  hideDetails?: boolean;
  distinct: boolean;
  rowLimit: number;
  pageSize: number;
  template: 'clean' | 'banded' | 'compact' | 'corporate';
  showGrandTotal: boolean;
  showRowNumbers: boolean;
  subtitle?: string;
  scheduleFormat?: ScheduleFormat;
  /** Absent: the engine's default page (Letter, portrait). */
  page?: ReportPage;
  bands?: ReportBands;
}
/** A chart in the report (CWBA-98): in the report header/footer (group -1) or above/below each group's rows. */
export type ReportChartType = 'bar' | 'stackedBar' | 'line' | 'area' | 'pie' | 'barLine';
export interface ReportChart {
  id: string;
  type: ReportChartType;
  /** -1: the whole report; else the group (0 = outermost) whose rows the chart shows. */
  group: number;
  band: 'header' | 'footer';
  /** Field names of report columns or groups. */
  category: string;
  series?: string;
  measures: string[];
  /** barLine: the measure drawn as a line. */
  lineMeasure?: string;
  title?: string;
  /** Height in points (default 200). */
  height?: number;
}

/** A crosstab (CWBA-100): rows by one set of fields, columns by another, measures summed in the cells. */
export interface ReportCrosstab {
  rows: string[];
  columns: string[];
  measures: string[];
  /** A total column per column level (the engine prints no total row for the outermost row level). */
  totals?: boolean;
}

/** A sub-report (CWBA-102): a saved Studio report (same data model) embedded per row or group. */
export interface ReportSubreport {
  id: string;
  /** Repository path of the .xtable. */
  target: string;
  /** "detail": under each row; else in the group's header (above its rows) or footer (below). */
  band: 'header' | 'footer' | 'detail';
  group?: number;
  /** The child's filter (by id) set from a field of this report. */
  params: { name: string; field: string }[];
  pageBreak?: 'none' | 'before' | 'after';
}

/** How a report filter asks for its value (CWBA-103). */
export type ReportPromptControl = 'dropdown' | 'list' | 'radio' | 'buttons' | 'checkbox' | 'text' | 'textarea' | 'date' | 'datetime';
export interface ReportPrompt {
  label: string;
  multi: boolean;
  /** Default: a dropdown for lists, a date picker for dates, else a text box. */
  control?: ReportPromptControl;
  /** Cascading: the choices are limited by these prompts' values (filter ids). */
  dependsOn?: string[];
  /** OpenFormula evaluated when the report runs (also scheduled runs), e.g. DATE(YEAR(TODAY());MONTH(TODAY());1). */
  defaultFormula?: string;
  validation?: { required?: boolean; min?: string; max?: string; pattern?: string; message?: string };
}

/** A report's query data source (CWBA-104): an admin-approved connection (sql) or Mondrian catalog (olap). */
export interface ReportSource {
  type: 'sql' | 'olap';
  name: string;
  /** SQL with ${param} placeholders (bound, never pasted); MDX with Mondrian Parameter("param", ...). */
  query: string;
  params: { name: string; label: string; type: 'STRING' | 'NUMERIC' | 'DATE'; default: string[]; multi?: boolean }[];
  /** The query's columns, from the last run (the report's fields). */
  columns: { name: string; dataType: string }[];
}

export interface ReportSpec {
  version: 1;
  kind: 'report';
  title: string;
  description?: string;
  domain: string;
  model: string;
  modelName?: string;
  columns: ReportColumn[];
  groups: ReportGroup[];
  filters: ReportFilter[];
  options: ReportOptions;
  /** Charts placed in the report or group headers/footers (CWBA-98). */
  charts?: ReportChart[];
  /** Crosstab layout: fields of the report's (non-calculated) columns (CWBA-100). */
  crosstab?: ReportCrosstab;
  /** Saved reports embedded per row or group, fed from this report's fields (CWBA-102). */
  subreports?: ReportSubreport[];
  /** A query on an approved SQL connection or Mondrian catalog instead of a metadata model (CWBA-104). */
  source?: ReportSource;
  /** Written on save so the server can run the file without a browser (scheduling, PDF export). */
  exec?: { query: unknown; params?: { name: string; label: string; op: string; column: string; values: ParamValue[] }[] };
}

// ---------- Dashboard ----------
export type WidgetType = 'analysis' | 'report' | 'text' | 'embed' | 'prompt' | 'kpi';
export type PromptControl = 'dropdown' | 'list' | 'radio' | 'buttons' | 'checkbox' | 'text';
export type PromptSource =
  | { type: 'olap'; catalog: string; cube: string; level: string; hierarchy: string }
  | { type: 'meta'; domain: string; model: string; column: string; category: string }
  | { type: 'static'; values: string[] };
export type BindingTarget =
  | { kind: 'olapLevel'; level: string; hierarchy: string; caption: string }
  | { kind: 'metaColumn'; column: string; category: string; caption: string; dataType: string };
export interface WidgetBinding {
  parameter: string;
  target: BindingTarget;
}
export interface DashboardWidget {
  id: string;
  type: WidgetType;
  title: string;
  showTitle: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  path?: string; // saved .xview / .xtable
  viewOverride?: ChartType | null;
  text?: string;
  url?: string;
  prompt?: {
    parameter: string;
    control: PromptControl;
    multi: boolean;
    source: PromptSource;
  };
  kpi?: { measure: string; label?: string; compareLevel?: string };
  bindings?: WidgetBinding[];
  linkParameter?: string | null; // clicking a member / category sets this parameter
  refreshSeconds?: number;
}
export interface DashboardParameter {
  name: string;
  label: string;
  defaults: ParamValue[];
}
export interface DashboardSpec {
  version: 1;
  kind: 'dashboard';
  title: string;
  description?: string;
  theme: 'light' | 'dark' | 'slate' | 'ocean';
  rowHeight: number;
  widgets: DashboardWidget[];
  parameters: DashboardParameter[];
  /** Written on save: query snapshots for parameter-bound widgets (server rendering / schedules). */
  exec?: { widgets: Record<string, unknown> };
}

export type AnySpec = AnalysisSpec | ReportSpec | DashboardSpec;
