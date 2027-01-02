/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { texts } from '../lib/i18n';
import { reportEditors as de } from './de/reportEditors';
import { reportEditors as es } from './es/reportEditors';
import { reportEditors as fr } from './fr/reportEditors';
import { reportEditors as zhCN } from './zh-CN/reportEditors';
import { reportEditors as ja } from './ja/reportEditors';
import { reportEditors as zhTW } from './zh-TW/reportEditors';
import { reportEditors as itIT } from './it/reportEditors';
import { reportEditors as ko } from './ko/reportEditors';
import { reportEditors as nl } from './nl/reportEditors';
import { reportEditors as ptBR } from './pt-BR/reportEditors';

/**
 * The texts of the editors both report editors share (CWBA-54): the format editor and its presets, parameter settings
 * and prompt messages, the query panel, and conditional formatting rules. Ids, patterns and saved values stay as they are.
 */
export const en = {
  format: {
    message: 'Message',
    numberFormat: 'Number format',
    dateFormat: 'Date format',
    /** {examples} is the message syntax, which stays as it is. */
    messageHelp: 'Text with fields: {examples}',
    patternHelp: 'Patterns as Report Designer writes them (Java number and date patterns).',
    pattern: 'Pattern',
    nullText: 'Null text',
    nullTextHint: "Shown when the value is empty (and when the pattern can't be used).",
    preview: 'Preview',
    sampleField: 'Sample {field}',
    sample: 'Sample {number}',
    shows: 'Shows',
    commonFormats: 'Common formats',
  },
  /** The format editor's presets; their patterns stay as they are. */
  presets: {
    number: {
      whole: 'Whole number',
      twoDecimals: 'Two decimals',
      currency: 'Currency',
      negativeBrackets: 'Negative in brackets',
      percent: 'Percent',
      percentOneDecimal: 'Percent, one decimal',
      unit: 'With a unit',
      scientific: 'Scientific',
    },
    date: {
      iso: 'ISO date',
      us: 'US date',
      dayMonthYear: 'Day month year',
      long: 'Long date',
      weekday: 'Weekday',
      time: 'Time',
      dateTime: 'Date and time',
      monthYear: 'Month and year',
    },
    message: {
      field: 'A field',
      number: 'A number',
      date: 'A date',
    },
  },
  /** How a viewer chooses a parameter's value. */
  controls: {
    dropdown: 'Drop-down',
    list: 'List',
    radio: 'Radio buttons',
    buttons: 'Toggle buttons',
    checkbox: 'Check boxes',
    text: 'Text',
    textarea: 'Multi-line text',
    date: 'Date picker',
    datetime: 'Date and time',
  },
  parameter: {
    automatic: 'Automatic',
    label: 'Label',
    control: 'Control',
    several: 'Several values',
    required: 'Required',
    defaultFormula: 'Default formula',
    savedValue: 'Saved value',
    minimum: 'Minimum',
    maximum: 'Maximum',
    patternRegex: 'Pattern (regex)',
    pattern: 'Pattern',
    invalidMessage: 'Message when invalid',
    invalidMessageHint: 'Explains what is allowed',
  },
  /** A prompt's messages, as "Region: a value is required". */
  prompt: {
    withLabel: '{label}: {message}',
    required: 'a value is required',
    notDate: "{label}: '{value}' is not a valid date (yyyy-mm-dd)",
    notNumber: "{label}: '{value}' is not a number",
    atMost: "'{value}' must be at most {max}",
    atLeast: "'{value}' must be at least {min}",
    between: "'{value}' must be between {min} and {max}",
    badPattern: '{label}: the validation pattern is not valid',
    notInForm: "'{value}' is not in the expected form",
  },
  query: {
    cantWrite: 'Writing report queries needs the Write Report Queries permission; ask an administrator. Queries are shown read-only.',
    choose: 'Choose…',
    notApproved: '{name} (not approved)',
    noConnections: 'No connections are approved for reports; an administrator approves them.',
    noCatalogs: 'No catalogs are approved for reports; an administrator approves them.',
    /** For a kind of source other than connections and catalogs; {what} is the editor's word. */
    noneApproved: 'No {what} are approved for reports; an administrator approves them.',
    insertParameter: 'Insert a parameter:',
    running: 'Running…',
    run: 'Run query',
    rows: 'Query rows',
    count: '{count, plural, one {{n} row.} other {{n} rows.}}',
    countMore: '{count, plural, one {{n} row shown; the query returns more.} other {{n} rows shown; the query returns more.}}',
  },
  rules: {
    description: 'If two rules set the same style, the upper one wins.',
    applying: 'Applying…',
    apply: 'Apply',
    compareAcross: 'Compare values across',
    rules: 'Rules',
    dataBar: 'Data bar',
    rule: 'Rule',
    comparison: 'Comparison',
    value: 'Value',
    /** Between the two numbers of "between … and …". */
    and: 'and',
    andLabel: 'And',
    topOrBottom: 'Top or bottom',
    top: 'Top',
    bottom: 'Bottom',
    howMany: 'How many',
    countedIn: 'Counted in',
    percentOfRows: '% of the rows',
    rows: 'rows',
    low: 'Low',
    lowColor: 'Low color',
    high: 'High',
    highColor: 'High color',
    arrowsHelp: '▲ top third, ► middle, ▼ bottom third',
    moveUp: 'Move up',
    moveDown: 'Move down',
    remove: 'Remove rule',
    showAs: 'Show as',
    bold: 'Bold',
    italic: 'Italic',
    text: 'Text',
    textColor: 'Text color',
    noTextColor: 'No text color',
    fill: 'Fill',
    fillColor: 'Fill color',
    noFillColor: 'No fill color',
    none: 'No rules.',
    add: 'Add a rule',
    /** After the "Add a rule" button, before the quick starts. */
    orStartWith: 'or start with',
    preview: 'Preview with your data',
    shown: '{shown} of {count} rows shown',
    /** Comparisons the report's operator names don't have. */
    op: { EQ: 'equal to', NEQ: 'not equal to' },
    kind: { value: 'Value is', rank: 'Top / bottom', scale: 'Color scale', icons: 'Arrows' },
    start: { negatives: 'Negatives in red', top10: 'Top 10% bold' },
    problem: {
      number: 'Enter a number.',
      smaller: 'The first number must be the smaller one.',
      percent: 'Enter a whole number from 1 to 100.',
      whole: 'Enter a whole number, at least 1.',
    },
    /** A column's rules in a few words: "2 rules: below 28, top 3". */
    summary: {
      none: 'None',
      count: '{count, plural, one {{n} rule: {list}} other {{n} rules: {list}}}',
      separator: ', ',
      both: '{first} and {second}',
      GT: 'above {values}',
      GTE: 'at least {values}',
      LT: 'below {values}',
      LTE: 'at most {values}',
      EQ: 'equal to {values}',
      NEQ: 'not {values}',
      BETWEEN: 'between {values}',
      top: 'top {n}',
      bottom: 'bottom {n}',
      topPercent: 'top {n}%',
      bottomPercent: 'bottom {n}%',
      scale: 'color scale',
      icons: 'arrows',
      bar: 'data bar',
    },
  },
} as const;

export const reportEditorTexts = texts(en, { de, es, fr, 'zh-CN': zhCN, ja, 'zh-TW': zhTW, it: itIT, ko, nl, 'pt-BR': ptBR });
