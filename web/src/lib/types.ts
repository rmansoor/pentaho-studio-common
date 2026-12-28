/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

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
  /** Decimals always shown. */
  decimals: number;
  /** CWBA-1040: up to this many when the value has them (a model mask's optional decimals, "#,##0.##"). */
  maxDecimals?: number;
  currencySymbol?: string;
  scale?: 'none' | 'K' | 'M' | 'B';
  /** CWBA-1051: false shows the number without thousands separators (a whole-number mask without one: "0", "#"). */
  grouping?: boolean;
}

/** A dashboard parameter value: technical value (OLAP unique name or raw value) + display label. */
export interface ParamValue {
  u: string;
  c: string;
  /**
   * A cube member's key, when the value is a member (CWBA-141): what a report column bound with `match: 'key'` is
   * filtered by, e.g. 2004 for [Time].[2004] or the customer number for a customer. Same name and meaning as
   * {@link OlapMember.key}.
   */
  key?: string;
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
  /** For an average: the cube's sum and count of the same column, which make it too (CWBA-416). */
  averageOf?: { sum: string; count: string };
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
  k?: boolean; // has children (not a key: that is `key`)
  key?: string; // member key, e.g. "2004" or a customer number (CWBA-141; absent from older servers)
}
export interface CellSetJson {
  columns: OlapMember[][];
  rows: OlapMember[][];
  /** [value, formatted text, Mondrian's style if its format set one (CWBA-476)] */
  cells: [number | string | null, string | null, (string | null)?][][];
  elapsedMs?: number;
  /** Set by an endpoint that caps results (the dashboard builder, CWBA-303): the rows or columns were cut to `cap` cells. */
  truncated?: boolean;
  cap?: number;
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
  /**
   * A metric of the dashboards' certified metrics catalog (CWBA-160): the measure is a calculated one whose formula
   * (and format, unless the measure sets its own) comes from the catalog when it runs, so a change to the metric reaches
   * every widget that uses it. A saved widget keeps only the id; a metric that's gone or can't be seen refuses the run.
   */
  metric?: string;
  trend?: { type: TrendType; level: string; hierarchy: string; periods: number };
  format?: NumberFormat;
  conditional?: CondFormat;
  sort?: SortDir;
  totals?: TotalType[];
  hideInChart?: boolean;
  /**
   * For results that don't come from a cube (a chart on a dataset or model): whether this measure's values may be added
   * up, which only the caller knows. Sums and counts may; averages, distinct counts and ratios may not. Unknown counts
   * as no. A cube's own description decides for cube measures.
   */
  additive?: boolean;
  /**
   * A stored measure the host has limited to a period of a hierarchy the report shows (a dashboard's period, CWBA-147):
   * its formula already counts only those periods, so a total must not be limited to them a second time (CWBA-411).
   * `filter` is the id of the filter that picks the periods, `set` the periods as MDX: what a ranking or a saved total
   * counts (CWBA-409).
   */
  window?: { hierarchy: string; filter: string; set?: string };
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
      /**
       * Viewers choose this filter's members (CWBA-202): the saved members are the default, and a link can set them as
       * f.<id>=<member unique name>. Single or several choices.
       */
      prompt?: { label: string; multi: boolean };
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
  | 'regionmap'
  | 'pointmap'
  | 'kpi';

export interface AnalysisOptions {
  showEmpty: boolean;
  grandTotalRows: boolean;
  grandTotalCols: boolean;
  multiChartLevel?: string | null;
  legend: 'top' | 'right' | 'bottom' | 'none';
  dataLabels: boolean;
  palette: string;
  /** Series colours that take the palette's place (CWBA-796: a brand theme's chart colours), #rrggbb; not saved with the analysis. */
  colors?: string[];
  /** The country a region map shows (CWBA-794), as its ISO 3166-1 alpha-2 code, e.g. 'DE'. */
  mapCountry?: string;
  emptyCellText: string;
  autoRefresh: boolean;
  /** Paper of the server's PDF (CWBA-449); A4, and landscape from six columns, unless chosen. */
  paper?: 'a4' | 'letter' | 'a3';
  orientation?: 'auto' | 'portrait' | 'landscape';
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
    /** How the query was built (QUERY_BUILD in analyzer/exec.ts); files saved before CWBA-446 have none. */
    build?: number;
    mdx: string;
    totalsMdx?: string | null;
    totals?: { rows: number | 'grand' | 'data'; mdx: string | null }[];
    measureCaptions: Record<string, string>;
    filterText?: string;
    filterParts?: { param?: string; text: string }[];
    params?: { name: string; label: string; level: string; hierarchy: string; values: ParamValue[]; allowAll?: boolean }[];
    dates?: Extract<OlapFilter, { kind: 'relativeDate' }>[];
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
  kind: 'value' | 'rank' | 'scale' | 'icons' | 'bar';
  /** value: comparison with values[0] (BETWEEN: values[0]..values[1]). */
  op?: 'GT' | 'GTE' | 'LT' | 'LTE' | 'EQ' | 'NEQ' | 'BETWEEN';
  values?: number[];
  /** rank: top/bottom N rows, or N percent of the rows, per group. */
  rank?: { dir: 'top' | 'bottom'; n: number; percent: boolean };
  /** scale: background from low (group minimum) to high (group maximum). */
  scale?: { low: string; high: string };
  /** icons: arrows by position between the group's minimum and maximum. */
  icons?: 'arrows';
  /** bar: a data bar behind the value, its length by position between the group's minimum and maximum (CWBA-307). */
  bar?: { color: string };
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
  /**
   * SQL with ${param} placeholders (bound, never pasted); MDX with Mondrian Parameter("param", ...). Left out for
   * someone who can't change the file (see {@link ReportSpec.queryHidden}).
   */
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
  /** Set by the server, never saved: the text of the report's own query was left out (CWBA-448). It runs from its file. */
  queryHidden?: boolean;
  /** Written on save so the server can run the file without a browser (scheduling, PDF export). */
  exec?: { query: unknown; params?: { name: string; label: string; op: string; column: string; values: ParamValue[] }[] };
}

// ---------- Dashboard ----------
/** `section` is a heading that can fold away the widgets under it; `container` holds widgets in its own grid (CWBA-150). */
export type WidgetType = 'analysis' | 'report' | 'text' | 'embed' | 'prompt' | 'kpi' | 'section' | 'container';
/**
 * A container widget's content (CWBA-150): a titled card (one tab, no tab strip) or a tab set, each tab with its own
 * 12-column layout of widgets. A widget held by a container is on no page layout.
 */
export interface DashboardContainer {
  style: 'card' | 'tabs';
  tabs: { id: string; title: string; layout: DashboardLayoutItem[] }[];
}
export type PromptControl = 'dropdown' | 'list' | 'radio' | 'buttons' | 'checkbox' | 'text' | 'date' | 'dateRange' | 'relative' | 'number' | 'scenario';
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
  /**
   * How values that come from the other kind of source are matched to this target (CWBA-141): cube members
   * reaching a report column, or report values reaching a cube level. 'caption' (the default) compares the text
   * people see; 'key' uses the member key, for when the column holds the level's key (e.g. YEAR_ID, CUSTOMERNUMBER).
   */
  match?: 'caption' | 'key';
}
/**
 * A KPI tile: one measure, optionally over a time level (its latest period with data is the value), compared with the
 * previous period, the same period a year earlier, or a fixed target, with a sparkline and status colours.
 */
export interface KpiConfig {
  /** Measure unique name, e.g. [Measures].[Sales]. */
  measure: string;
  label?: string;
  /** Time level whose latest period is shown (e.g. [Time].[Months]); without one the tile shows the total. */
  compareLevel?: string;
  compare?: 'none' | 'previous' | 'yearAgo' | 'target';
  target?: number;
  /** Last periods drawn as a line under the value (needs compareLevel). */
  sparkline?: boolean;
  /** false when a fall is good news (costs, returns); colours flip. */
  higherIsBetter?: boolean;
  /** Change versus the comparison, in %: at or above `good` is green, at or above `warn` amber, below red. */
  thresholds?: { good: number; warn: number };
}
/** A linked dashboard (CWBA-155): the clicked value sets one of its parameters. */
export interface WidgetLink {
  /** The dashboard to open (.xboard). */
  path: string;
  /** Its parameter the clicked value sets. */
  parameter: string;
  /** Where it opens: this tab with a link back (default), a new tab, or a side panel. */
  open?: 'same' | 'tab' | 'panel';
  /** This dashboard's filters passed on under the same names (for example the year). */
  carry?: string[];
}
export interface ContentParamMapping {
  parameter: string;
  name: string;
  toName?: string;
  send?: 'match' | 'caption' | 'key' | 'value';
}
/** Where an inline widget's data came from in the builder: a data-access dataset, a model, or a cube (CWBA-299). */
export interface InlineSource {
  /** The data-access dataset it was picked as, for its certification and refresh warning. */
  dataset?: { id: string; name: string };
}
/**
 * A chart on a metadata model (CWBA-305): grouped by up to three dimensions, one to ten aggregated measures. The
 * server builds and runs the query (CWBA-304); `encoding` says how the chart draws it.
 */
export interface ModelChartSpec {
  version: 1;
  kind: 'modelChart';
  title: string;
  source: { domain: string; model: string; modelName?: string };
  dimensions: { column: string; category: string; caption: string; dataType: string }[];
  measures: { column: string; category: string; caption: string; dataType: string; agg: 'SUM' | 'AVERAGE' | 'COUNT' | 'COUNT_DISTINCT' | 'MINIMUM' | 'MAXIMUM' }[];
  filters: ReportFilter[];
  /** A dimension's column, or a measure as `column|agg`. */
  sort?: { field: string; descending: boolean }[];
  limit: number;
  view: ChartType;
  /** x: a dimension; color: a second dimension, drawn as series. */
  encoding: { x?: string; color?: string | null };
  options: Pick<AnalysisOptions, 'legend' | 'dataLabels' | 'palette' | 'mapCountry'>;
}

export type InlineQuery =
  | ({ kind: 'analysis'; spec: AnalysisSpec } & InlineSource)
  | ({ kind: 'report'; spec: ReportSpec } & InlineSource)
  | ({ kind: 'chart'; spec: ModelChartSpec } & InlineSource);

/** A widget's content and behaviour. Where it sits is in each page's layouts (version 2). */
export interface DashboardWidget {
  id: string;
  type: WidgetType;
  title: string;
  showTitle: boolean;
  /** Container widgets: their tabs and layouts. */
  container?: DashboardContainer;
  /** Section widgets: start folded when the dashboard opens. */
  collapsed?: boolean;
  path?: string; // saved .xview / .xtable
  /**
   * A definition kept in the dashboard instead of a file (CWBA-299): an analysis on a cube or a report on a metadata
   * model, run exactly as the same spec in a file would be (as the viewer). A widget has a path or a query, not both.
   */
  query?: InlineQuery;
  viewOverride?: ChartType | null;
  text?: string;
  url?: string;
  prompt?: {
    parameter: string;
    control: PromptControl;
    multi: boolean;
    source: PromptSource;
    /** Number range and scenario controls: the slider's bounds and step. */
    range?: { min: number; max: number; step?: number };
    /**
     * Draw the label beside the control, in one row with no card title (CWBA-849). Used for a filter bar: a card
     * container holding only such prompts is drawn as one compact row.
     */
    inline?: boolean;
  };
  kpi?: KpiConfig;
  /** A narrative caption under the widget (CWBA-153). */
  insight?: InsightConfig;
  bindings?: WidgetBinding[];
  linkParameter?: string | null; // clicking a member / category sets this parameter
  /**
   * Pentaho content widgets (CWBA-200): dashboard parameters passed to the content as its own parameters, on the
   * viewer's address. Each value is sent as `send` says: 'match' (the default) picks the content's own choice with the
   * same label, falling back to the caption; or the caption, the member key, or the unique name as is. A range sends
   * its start as `name` and its end as `toName`.
   */
  contentParams?: ContentParamMapping[];
  /** Pentaho content widgets: hide the content's own prompt panel, since the dashboard's filters drive it. */
  hideContentPrompts?: boolean;
  /** Clicking a member or a row opens another dashboard filtered to it (CWBA-155). */
  clickOpen?: WidgetLink;
  refreshSeconds?: number;
  /** Arrows, highlights and callouts drawn over the widget for storytelling (CWBA-167); shown in the PDF too. */
  annotations?: WidgetAnnotation[];
  /** A forecast and reference lines (targets) on a chart widget (CWBA-168). */
  chartExtras?: WidgetChartExtras;
  /** A table's trend sparkline per row and data bars on every measure (CWBA-793). */
  tableExtras?: { trend?: 'line' | 'bar'; bars?: 'bar-red' | 'bar-green' | 'bar-blue' };
}
/**
 * What a chart widget draws on top of its data (CWBA-168): the next periods forecast with a band, and reference lines
 * or bands whose value is a number or a parameter's (a target the viewer can change).
 */
export interface WidgetChartExtras {
  forecast?: { periods: number; season?: number };
  references?: { id: string; label: string; value?: number; parameter?: string; to?: number; color?: string }[];
  /** Show the dashboard's events on this chart's time axis (on when not set). */
  events?: boolean;
}
/**
 * A mark drawn over a widget (CWBA-167), in fractions of the widget's body (0–1 from the top left), so it stays put
 * when the widget is resized. An arrow runs from (x, y) to (x2, y2); a highlight is the box (x, y, w, h); a callout is
 * a note at (x, y), optionally pointing at (x2, y2).
 */
export interface WidgetAnnotation {
  id: string;
  kind: 'arrow' | 'highlight' | 'callout';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  w?: number;
  h?: number;
  text?: string;
  /** #rrggbb; the theme's accent when not set. */
  color?: string;
}
/**
 * What a parameter holds: members picked from a list, a date, a date range, a number range, free text, or a what-if
 * number that calculated measures use through Param("name", fallback) (CWBA-148).
 */
/**
 * Narrative insights (CWBA-153): facts computed from the widget's data (changes, what drove them, peaks, leaders,
 * outliers), phrased by a fixed template or, when the widget assistant is on, by the language model, whose numbers must
 * all come from the facts. `unit` is written when the dashboard is saved, for the server's PDF: the period the rows
 * run over, or null when they aren't time.
 */
export interface InsightConfig {
  show: boolean;
  style?: 'facts' | 'assistant';
  unit?: 'day' | 'week' | 'month' | 'quarter' | 'year' | null;
}
export type DashboardParamType = 'members' | 'date' | 'dateRange' | 'number' | 'text' | 'scenario';
export interface DashboardParameter {
  name: string;
  label: string;
  type: DashboardParamType;
  defaults: ParamValue[];
  /** Parameters whose values narrow this one's value list (cascading prompts). */
  dependsOn?: string[];
}
/** One widget's place on a 12-column grid, in grid units. `i` is the widget id. */
export interface DashboardLayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export type DashboardBreakpoint = 'lg' | 'md' | 'sm';
export interface DashboardPage {
  id: string;
  title: string;
  /** `lg` is the arrangement every dashboard has; `md` (tablet) and `sm` (phone) are optional. */
  layouts: { lg: DashboardLayoutItem[]; md?: DashboardLayoutItem[]; sm?: DashboardLayoutItem[] };
}
/** Built-in theme ids; `theme` also accepts an admin-defined token set id. */
export type DashboardThemeId = 'light' | 'dark' | 'slate' | 'ocean';
/**
 * Where a dashboard reads its source's last load time (CWBA-189): the latest value of a report-model date column, or
 * an administrator's named SQL load-time query (kept on the server, never in the dashboard).
 */
export type SourceLoadRef = ModelLoadRef | SqlLoadRef;
export interface ModelLoadRef {
  kind?: 'model';
  domain: string;
  model: string;
  column: string;
  /** The column's display name, for the settings and the tooltip. */
  caption?: string;
}
export interface SqlLoadRef {
  kind: 'sql';
  /** The id of an administrator's load-time query (Studio Dashboards' /load-queries). */
  query: string;
  /** The query's name, for the settings. */
  caption?: string;
}

export interface DashboardSpec {
  version: 2;
  kind: 'dashboard';
  title: string;
  description?: string;
  theme: DashboardThemeId | (string & {});
  rowHeight: number;
  /** Pages in display order; every widget is placed on exactly one page. */
  pages: DashboardPage[];
  widgets: DashboardWidget[];
  parameters: DashboardParameter[];
  /**
   * When filter controls take effect (CWBA-199): 'auto' (the default) re-runs widgets on every change; 'button' holds
   * changes until the viewer presses Apply. Clicks, chips, saved views and links always apply at once.
   */
  applyFilters?: 'auto' | 'button';
  /**
   * One period control for every time-aware widget, optionally compared with another period (CWBA-147). Periods are
   * counted back from `asOf` (yyyy-mm-dd), or from today without it; a fixed date suits data that stopped changing.
   */
  time?: { parameter: string; compare?: 'previous' | 'yearAgo'; asOf?: string };
  /** Whole-dashboard refresh: on a timer and/or when a named server event fires. */
  refresh?: { seconds?: number; onEvent?: string };
  /**
   * Data freshness (CWBA-143): every data widget shows when its data was fetched; with `staleAfterMinutes`, widgets
   * whose data is older than that get a warning badge.
   */
  freshness?: {
    staleAfterMinutes?: number;
    /**
     * When the source was last loaded (CWBA-189): the latest value of a report model's date column, or an
     * administrator's SQL load-time query (e.g. an ETL audit table's load timestamp), run with the dashboard's data.
     * Badges read "as of 14:03 · loaded 06:00", and the PDF footer adds "Source loaded …".
     */
    sourceLoad?: SourceLoadRef;
    /** What the stale warning measures: when the data was fetched (default), or when the source was loaded. */
    staleFrom?: 'fetched' | 'loaded';
  };
  /** Chart colours for every chart on the dashboard (CWBA-167), e.g. 'colorblind'; each chart's own when not set. */
  palette?: string;
  /** Things that happened, marked on every chart's time axis at the period they happened in (CWBA-168). */
  events?: { id: string; at: string; label: string }[];
  /** Written on save: query snapshots for parameter-bound widgets (server rendering / schedules). */
  exec?: { widgets: Record<string, unknown> };
}
/** The version 1 file format, read only to migrate it (see migrateDashboard in studio-dashboards). */
export interface DashboardSpecV1 {
  version: 1;
  kind: 'dashboard';
  title: string;
  description?: string;
  theme: DashboardThemeId;
  rowHeight: number;
  widgets: (DashboardWidget & { x: number; y: number; w: number; h: number })[];
  parameters: { name: string; label: string; defaults: ParamValue[] }[];
  exec?: { widgets: Record<string, unknown> };
}

export type AnySpec = AnalysisSpec | ReportSpec | DashboardSpec;
