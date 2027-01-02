<!-- SPDX-FileCopyrightText: 2027 CrossWalk Data
     SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary -->

# Translations: machine draft, then a person's review (CWBA-1458)

The console and the Studio plugins keep their texts as TypeScript catalogs, English first. One script,
`web/scripts/l10n/l10n.mjs` in this repository, checks every language against English and moves texts to and from
translators. The Studio plugins run it through their `@studio/common` link
(`node node_modules/@studio/common/scripts/l10n/l10n.mjs`); the console keeps a copy in `helix-console/quality/l10n/`
(keep the two alike: `l10n.mjs version`). It needs only Node.

How we translate (decided 2027-01-01): texts are **machine-drafted**, then **a person reviews** each language. No paid
translator. Each language has its own reviewer, named later.

## Set-up in a repository

`l10n.config.json` next to `package.json`:

```json
{
  "english": "src/i18n/*.ts",
  "translations": "src/i18n/{lang}/{file}",
  "exclude": ["*.test.ts", "*.test.tsx", "index.ts"],
  "languages": { "de": "complete", "es": "complete", "fr": "complete", "zh-CN": "complete", "ja": "preview" }
}
```

The console uses `"english": "src/i18n/en/*.ts"`, `"languageList": "src/i18n/languages.json"` (its one list, with
the preview flag) and `"messageFormat": "icu"` (an apostrophe quotes `{` there; Studio's `format()` has no quoting).

### .properties bundles (CWBA-1507)

Texts the server shows from Java bundles (a plugin's New menu labels in `plugin/resources/messages*.properties`, the
console's sign-in page) go through the same check, export, draft and import. List them under `properties`:

```json
"properties": [
  { "english": "../plugin/resources/messages.properties",
    "translations": "../plugin/resources/messages_{locale}.properties" }
]
```

`{locale}` is the language with `_` (`zh-CN` → `messages_zh_CN.properties`); `"locales": { "pt-BR": "pt" }` names
another suffix, and `"keys": ["UI.PUC.LOGIN.*"]` takes only some keys of a stock bundle that has many more. A bundle's
texts are MessageFormat patterns (`{0}`, an apostrophe quotes `{`). In the CSV files and the state a bundle is named by
its English path (`../plugin/resources/messages.properties`). Import keeps the file's comments and layout, adds a
missing key after its English neighbour, writes other than ASCII as `\uXXXX`, and marks a machine draft with a
`# Machine draft, …` comment line.

Each language folder holds `l10n-state.json`: for every text, a hash of the English it was translated from, and `*`
when the translation is a machine draft. `l10n.mjs init` writes it for texts that have none.

## The check (CI, in every repository)

`npm run l10n:check`:

| Finding | complete language | preview language |
|---|---|---|
| a text English has and the language doesn't (a new English text) | error | warning |
| a text the language has and English doesn't | error | warning |
| placeholders that differ (`{name}`, plural arguments) | error | error |
| English changed since the text was translated | warning | warning |
| a file's `reviewed` mark doesn't match its texts | warning | warning |

An error fails the build. A developer who adds an English text either adds its translations in the same change, or
marks the language `preview` until the draft is in.

## A new or changed batch, per language

1. **Machine draft.** Build the translation memory once from Pentaho's own bundles (stock 10.1 sources, not kept in
   the repositories):

   ```sh
   node l10n.mjs tm ~/pentaho-tm.json ~/src/pentaho-platform-10.1 ~/src/pentaho-reporting-10.1 ~/src/pentaho-kettle-10.1 …
   ```

   Then per repository and language:

   ```sh
   node l10n.mjs draft ja --tm ~/pentaho-tm.json --out ja-draft.csv
   ```

   The CSV has only the texts with no translation or whose English changed. Where Pentaho translated the same English,
   the `translation` column already holds Pentaho's text (notes: "Pentaho's translation"); `notes` also lists the
   placeholders to keep and the agreed terms the text uses (`glossary.csv` here). The rest is filled by machine
   translation, following the notes. Then:

   ```sh
   node l10n.mjs import ja ja-draft.csv --draft
   ```

   writes the texts into `src/i18n/ja/…` (new files take the shape of another language's file), records them as drafts,
   and marks each file `export const reviewed = false;` with a header line. Rows whose English changed since the export,
   or whose placeholders differ, are not written: the command lists them.

2. **Review by a person.** `node l10n.mjs export ja --what review --out ja-review.csv` gives every draft (and every text
   whose English changed). The reviewer corrects `translation` and writes `yes` in `reviewed`; `node l10n.mjs import ja
   ja-review.csv` writes it back. A file whose texts are all reviewed loses its draft mark.

3. A text fixed by hand in the code: `node l10n.mjs accept ja <key>` records it as translated from the current English.

CSV columns: `file, key, status (new | changed | draft | done), english, translation, reviewed, notes`, UTF-8 with a
byte-order mark, so spreadsheets show the accents.

## Glossary

`glossary.csv`: one row per agreed term, one column per language (de, es, fr, zh-CN, ja, zh-TW, it, ko, pt-BR, nl),
then where each came from: CWBA-734's decisions, the words Helix uses today, or Pentaho's own bundles (ja, zh-TW and
the rest). The reviewers of each language confirm or change them. `node l10n.mjs glossary --html` prints it as a table
for the Confluence page.
