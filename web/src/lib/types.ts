// ---------- shared ----------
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
  scheduleFormat?: 'pdf' | 'csv';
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
}
export interface ReportGroup {
  id: string;
  column: string;
  category: string;
  caption: string;
  dataType: string;
  sort: 'ASC' | 'DESC';
  showSummary: boolean;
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
  prompt?: { label: string; multi: boolean };
}
export interface ReportOptions {
  distinct: boolean;
  rowLimit: number;
  pageSize: number;
  template: 'clean' | 'banded' | 'compact' | 'corporate';
  showGrandTotal: boolean;
  showRowNumbers: boolean;
  subtitle?: string;
  scheduleFormat?: 'pdf' | 'csv';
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
