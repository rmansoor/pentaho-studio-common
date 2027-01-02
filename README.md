# Studio common

Shared code for the three Studio plugins for Pentaho Server:

| Plugin | Repo | Owns |
|---|---|---|
| `analytics-studio` | `pentaho-analytics-studio` | Analysis (OLAP), `.xview` |
| `studio-reporting` | `pentaho-studio-reporting` | Reports (Metadata + Pentaho Reporting engine), `.xtable` |
| `studio-dashboards` | `pentaho-studio-dashboards` | Dashboards, `.xboard` |

Nothing here is deployed on its own: each plugin bundles it at build time.

## `java/` — `org.pentaho.studio:studio-common` jar

- `util.Json`, `render.TableData`, `render.TableRenderer` (PDF/CSV), `render.Formats`,
  `render.StudioParams` (schedule / dashboard parameter overrides), `render.AlertRule`,
  `mdx.SavedAnalysis` (the query of a saved analysis, built and checked on the server; `mdx.MdxBuilder` is the Java copy of
  `web/src/lib/mdx.ts`, and `analysis-golden.json` keeps the two equal), `render.RelativeDates` (dates relative to today, moved to the day of the run).
- `common.sql.SqlRules` + `common.sql.ReadOnlyJdbc` (CWBA-334) — the SQL safety checks every plugin applies to SQL an
  author writes (one statement, no comments, no writes, the file/command function deny-list, quoting databases read
  differently) and read-only, rolled-back JDBC connections. Studio Reporting's `QueryGuard` and Studio Models'
  `SqlGuard` call them; add a function to the deny-list here and both plugins refuse it.
- `common.ExtensionRegistrar` — registers a plugin's file extensions with the repository.
- `mdx.PivotBuilder`, `render.PivotLayout` — an analysis's table as on screen, with subtotals and total columns, for the PDF and CSV (a Java copy of `web/src/lib/pivot.ts` and `pivotLayout.ts`; `pivot-golden.json` keeps the two equal).
- `common.TableBackgroundAction` — base scheduler action (alerts, PDF/CSV) for documents that run as a table.
- `common.ScheduleNotes` — what a schedule's owner should know about its last run, kept in their user setting
  `studio.schedule-notes`; the console's Schedules page shows it.
- `common.ExportSupport` — body of each plugin's `POST /api/export/{pdf|csv}`.
- `common.HelixLicenses` — a plugin's Helix license answer by its license id (CWBA-576): state, `usable`, reason and
  end date, from the server's `helixLicenses` bean (a JDK `Function`, like the table contract). Plugins never read
  license files; a license installed or renewed is seen without a restart.
- `common.PluginTables` + `common.TableDataJson` — **cross-plugin table contract**: a plugin publishes a bean
  `<ext>.tableData` implementing `BiFunction<String, String, String>` (document JSON, parameter JSON → table JSON).
  Only JDK types cross the plugin boundary. studio-dashboards uses `xview.tableData` and `xtable.tableData`
  to render widgets into scheduled dashboard PDFs.

- `render.ChartKernel`, `render.SvgPdf`, `render.PdfCharts` (CWBA-165, CWBA-805) — the PDFs' charts as the browser
  draws them: `web/src/pdfcharts/kernel.ts` (the browser's `buildChart` + `withExtras` and ECharts) bundled into one
  ES5 script, run in a sandboxed Rhino (no Java reachable, instruction and time limits, a fresh scope per chart), its SVG
  drawn into the PDF as vectors. `TableBackgroundAction` uses it for scheduled analyses and reports, studio-dashboards
  for its widgets. Limits are the plugin's `pdf-chart-*` settings (`ChartKernel.configure`).

Build and install (plugins depend on it through the local Maven repository). **The build needs Node** (the version in
`.github/workflows/studio-common.yml`) and the web package's dependencies: Maven runs `web/scripts/build-chart-kernel.mjs`
to build the chart kernel into the jar, and fails when it can't.

```sh
(cd web && npm ci)
cd java
mvn -s ../../maven-config/settings.xml -Dpentaho.lib=<server>/tomcat/webapps/pentaho/WEB-INF/lib \
    -Dpentaho.version=11.1.0.0-SNAPSHOT -Djackson.version=<jackson in that lib> install
```

Each push to `main` also deploys the snapshot jar to this repository's GitHub Packages; how another repository reads it
(token, secret, `settings.xml`): [docs/packages.md](docs/packages.md).

## `web/` — `@studio/common` (TypeScript source)

UI kit (`components/ui`), `HelixBar` (the way back to the console when a Studio page is open on its own; each plugin's
`App` renders it first, CWBA-387), `AppHeader`, `FileDialog`, `ScheduleDialog`, `Chart`; API/CSRF/repository helpers
(`lib/api`, `lib/repo`, `lib/route`, `lib/schedule`, ...); and the *run & display* side of each document type
that more than one plugin needs: `analyzer/` (MDX, pivot, AnalysisView, PivotTable) and `report/`
(reportModel, ReportView). Editors stay in their plugins.

`lib/types.ts` maps each document kind to its plugin (`PLUGIN`, `NEW_BEAN`); API calls, exports and
"new document" URLs are routed through it.

**The server's brand (CWBA-1490, epic CWBA-1477).** `lib/brand.ts` reads `GET /api/helix/brand` once per page (the
`HelixBar` starts it, also inside the console's frame). For a published brand it adds the server's `brand.css` as the
last style sheet, so its `--hx-*` tokens override the ones compiled in from `@helix/ui`, and the texts take its names:
every text may use `{product}` (the name) and `{shortName}` without its caller passing them. The page never waits for
it: it draws with Helix's names and colours and redraws when the brand arrives. The Helix default, a failed call, or a
`brand.css` on another site change nothing. A test fails when a shared text names Helix again; use `{product}`.
Page titles (CWBA-1491) are `{document} · {module} · {product}`, or `{module} · {product}` without a document:
`AppHeader` sets them, and a plugin with its own pages uses `studioTitle(module, document, dirty)` from `lib/brand`
inside `onLanguageChange`, so the title changes when the brand arrives.

Plugins link it with `"@studio/common": "file:../../pentaho-studio-common/web"`, alias
`@studio/common` → `node_modules/@studio/common/src` (Vite + tsconfig paths), dedupe React and
TanStack Query, and import `@studio/common/index.css`.

```sh
cd web && npm install && npm run typecheck && npm test
```

### Languages (`web/src/lib/i18n.ts`, CWBA-451)

The Studio pages show texts in the language the user chose in the Helix console, which is the user's Pentaho locale (`GET /api/system/locale`). Languages without texts show English.

- A plugin's `main.tsx` calls `await loadLanguage()` once, before it renders.
- Texts are plain objects. English comes first, then one object per other language with the same shape:
  `export const t = texts(en, { de })`, then `t('area.key', { name })`.
- A text can hold `{name}` and `{count, plural, one {# row} other {# rows}}`.
- A plugin test checks that every text has a translation and that each translation uses the same placeholders:
  `missingTexts(t.en, t.others.de)` and `placeholderMismatches(t.en, t.others.de)` must both be `[]`.
- The shared components (header, Helix bar, file dialog, schedule dialog, error box) use `web/src/i18n/common.ts`.
- The analysis parts (field list, layout zones, pivot, charts, totals, filter descriptions) use `web/src/i18n/analysis.ts`; the report table, formula panel and report lines `web/src/i18n/report.ts`; chart tools, value formats and file messages `web/src/i18n/shared.ts`. Exported tables of names (`COND_LABELS`, `TOTAL_LABEL`, `AGG_FILTER_LABEL`) have getters; exported strings (`NEEDS_SUMS_HINT`, `QUERY_HIDDEN`) are live bindings set with `onLanguageChange`. Plugins read them as before.
- The report editors' shared parts (format editor, parameter settings and prompt messages, query panel, conditional formatting rules) use `web/src/i18n/reportEditors.ts`. `CONTROL_LABEL` and the labels of `PRESETS` have getters; ids, patterns and saved values stay the same.
- The languages are English, German (`de`), Spanish (`es`), French (`fr`) and Simplified Chinese (`zh-CN`) (CWBA-54). `languageOf` maps zh, zh-CN, zh-SG and zh-Hans to `zh-CN`; Traditional Chinese gets English texts with its own number formats.
- Layout: `src/i18n/<area>.ts` holds the English object and the `texts(en, { de, es, fr, 'zh-CN': zhCN })` call; `src/i18n/<language>/<area>.ts` holds one language, typed `Shape<typeof en>`.
- A machine-translated file starts with `// Machine translation, <date>. Not reviewed (CWBA-54).` and exports `reviewed = false`. A reviewer sets it to `true`.
- Pseudo-locale: a user locale of `qps` (or `qps-ploc`) shows every text made from English by `pseudo()`: accented, about 40% longer, inside ⟦ ⟧. Clipped text and text that isn't translatable stand out. It isn't offered in any menu.
