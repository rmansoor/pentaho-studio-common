/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { texts } from '../lib/i18n';
import { analysis as de } from './de/analysis';
import { analysis as es } from './es/analysis';
import { analysis as fr } from './fr/analysis';
import { analysis as zhCN } from './zh-CN/analysis';
import { analysis as ja } from './ja/analysis';
import { analysis as zhTW } from './zh-TW/analysis';
import { analysis as itIT } from './it/analysis';
import { analysis as ko } from './ko/analysis';
import { analysis as nl } from './nl/analysis';
import { analysis as ptBR } from './pt-BR/analysis';

/**
 * The texts of the cube analysis parts (CWBA-54): field list, layout zones, pivot and chart, totals, filter
 * descriptions, conditional formats and query build errors. Ids, MDX and saved values stay as they are.
 */
export const en = {
  fieldList: {
    fields: 'Fields',
    measures: 'Measures',
    find: 'Find a field',
    dragTitle: 'Drag onto the layout, or double-click to add',
    actions: 'Field actions',
    addToRows: 'Add to rows',
    addToColumns: 'Add to columns',
    filter: 'Filter…',
    addToMeasures: 'Add to measures',
    help: 'Drag fields onto the layout, double-click to add, or use ⋯ for more.',
  },
  layout: {
    rows: 'Rows',
    xAxis: 'X-axis (rows)',
    columns: 'Columns',
    series: 'Series (columns)',
    measures: 'Measures',
    filters: 'Filters',
    dropLevels: 'Drop levels here',
    dropMeasures: 'Drop measures here',
    dropFilter: 'Drop a level to filter it',
    options: '{label} options',
    remove: 'Remove {label}',
  },
  view: {
    trend: 'Trend',
    total: 'Total',
    loadingMap: 'Loading map…',
  },
  totals: {
    unavailable: "Some totals are blank: the cube can't work them out with these filters.",
    error: 'Some totals are blank: the cube reported an error working them out.',
    cut: 'Some totals are blank: the result is too large.',
    failed: "Some totals couldn't be loaded and are blank: {error}",
  },
  /** Total kinds, as in "Grand average" and the total menu. */
  totalType: { AGG: 'Total', SUM: 'Sum', AVG: 'Average', MIN: 'Min', MAX: 'Max' },
  pivot: {
    total: 'Total',
    subtotal: '{caption} total',
    measureTotal: '{measure} total',
    grand: { AGG: 'Grand total', SUM: 'Grand sum', AVG: 'Grand average', MIN: 'Grand min', MAX: 'Grand max' },
  },
  /** What a total cell shows, in a sentence such as "Details of the …". */
  shown: {
    AGG: 'total',
    SUM: 'sum of the rows shown',
    AVG: 'average of the rows shown',
    MIN: 'smallest of the rows shown',
    MAX: 'largest of the rows shown',
  },
  noRowsAbove: 'This subtotal has no rows above it',
  describe: {
    chart: '{type}: {title}.',
    empty: 'It has no data.',
    values: '{count, plural, one {# value} other {# values}} of {measure}.',
    range: 'Highest: {top}, {topValue}. Lowest: {bottom}, {bottomValue}.',
    trend: 'From {first}, {firstValue}, to {last}, {lastValue}.',
    one: '{label}: {value}.',
    series: '{count} series: {names}.',
  },
  filter: {
    is: '{caption} is {values}',
    isNot: '{caption} is not {values}',
    contains: '{caption} contains “{text}”',
    excludes: '{caption} excludes “{text}”',
    top: 'Top {count} {caption} by {measure}',
    bottom: 'Bottom {count} {caption} by {measure}',
    last: 'Last {count} {caption}',
    first: 'First {count} {caption}',
    relative: '{caption}: last {count}',
    relativeAsOf: '{caption}: last {count} as of {date}',
    relativeBeforeCurrent: '{caption}: last {count} before current',
    relativeBeforeCurrentAsOf: '{caption}: last {count} before current as of {date}',
    measure: '{caption} where {measure} {op} {value}',
    measureBetween: '{caption} where {measure} between {from} and {to}',
  },
  conditional: {
    none: 'None',
    'scale-gyr': 'Color scale: green–yellow–red',
    'scale-ryg': 'Color scale: red–yellow–green',
    'scale-byr': 'Color scale: blue–yellow–red',
    'scale-ryb': 'Color scale: red–yellow–blue',
    'bar-red': 'Data bar: red',
    'bar-green': 'Data bar: green',
    'bar-blue': 'Data bar: blue',
    'arrow-gr': 'Trend arrow: green up / red down',
    'arrow-rg': 'Trend arrow: red up / green down',
  },
  chart: {
    chooseCountry: 'Choose a country for the region map.',
    needsLatLong: 'A point map needs two measures: latitude, then longitude (a third sizes the points).',
    forecastStep: '+{n}',
    forecastOf: '{name} forecast',
    forecastLow: 'low',
    forecastBand: 'band',
    needsSumsHint: 'needs a sum or count',
    waterfallSums: 'A waterfall chart adds its bars up to a total, and {what} can’t be added up. Choose another chart type, or a measure that is a plain sum or count.',
    stackedSums: 'A 100% stacked chart shows each part as a share of a total, and {what} can’t be added up. Choose another chart type, or a measure that is a plain sum or count.',
    and: '{list} and {last}',
    all: 'All',
    total: 'Total',
    increase: 'Increase',
    decrease: 'Decrease',
    notOnMap: 'Not on the map: {names}',
    topOfTotal: 'Top {label} of total',
  },
  build: {
    noMeasure: 'Add at least one measure',
    notNumber: 'Filter value must be a number',
    noFormula: 'Calculated measure "{name}" has no formula',
    trendNotSet: 'Trend measure "{name}" is not configured',
    badParameter: 'Invalid parameter name {name}',
  },
} as const;

export const analysisTexts = texts(en, { de, es, fr, 'zh-CN': zhCN, ja, 'zh-TW': zhTW, it: itIT, ko, nl, 'pt-BR': ptBR });
