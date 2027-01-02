/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../analysis';

export const analysis: Shape<typeof en> = { fieldList: {
  fields: 'Velden',
  measures: 'Metingen',
  find: 'Een veld zoeken',
  dragTitle: 'Sleep naar de lay-out of dubbelklik om toe te voegen',
  actions: 'Veldacties',
  addToRows: 'Toevoegen aan rijen',
  addToColumns: 'Toevoegen aan kolommen',
  filter: 'Filteren…',
  addToMeasures: 'Toevoegen aan metingen',
  help: 'Sleep velden naar de lay-out, dubbelklik om toe te voegen of gebruik ⋯ voor meer.',
}, layout: {
  rows: 'Rijen',
  xAxis: 'X-as (rijen)',
  columns: 'Kolommen',
  series: 'Reeksen (kolommen)',
  measures: 'Metingen',
  filters: 'Filters',
  dropLevels: 'Zet niveaus hier neer',
  dropMeasures: 'Zet metingen hier neer',
  dropFilter: 'Zet een niveau neer om erop te filteren',
  options: 'Opties voor {label}',
  remove: '{label} verwijderen',
}, view: {
  trend: 'Trend',
  total: 'Totaal',
  loadingMap: 'Kaart laden…',
}, totals: {
  unavailable: 'Sommige totalen zijn leeg: de kubus kan ze met deze filters niet berekenen.',
  error: 'Sommige totalen zijn leeg: de kubus meldde een fout bij het berekenen ervan.',
  cut: 'Sommige totalen zijn leeg: het resultaat is te groot.',
  failed: 'Sommige totalen konden niet worden geladen en zijn leeg: {error}',
}, totalType: {
  AGG: 'Totaal',
  SUM: 'Som',
  AVG: 'Gemiddelde',
  MIN: 'Min',
  MAX: 'Max',
}, pivot: {
  total: 'Totaal',
  subtotal: 'Totaal {caption}',
  measureTotal: 'Totaal {measure}',
  grand: {
    AGG: 'Eindtotaal',
    SUM: 'Totale som',
    AVG: 'Totaalgemiddelde',
    MIN: 'Totaalminimum',
    MAX: 'Totaalmaximum',
  },
}, shown: {
  AGG: 'totaal',
  SUM: 'som van de weergegeven rijen',
  AVG: 'gemiddelde van de weergegeven rijen',
  MIN: 'kleinste van de weergegeven rijen',
  MAX: 'grootste van de weergegeven rijen',
}, noRowsAbove: 'Dit subtotaal heeft geen rijen erboven', describe: {
  chart: '{type}: {title}.',
  empty: 'Er zijn geen gegevens.',
  values: '{count, plural, one {# waarde} other {# waarden}} van {measure}.',
  range: 'Hoogste: {top}, {topValue}. Laagste: {bottom}, {bottomValue}.',
  trend: 'Van {first}, {firstValue}, tot {last}, {lastValue}.',
  one: '{label}: {value}.',
  series: '{count} reeksen: {names}.',
}, filter: {
  is: '{caption} is {values}',
  isNot: '{caption} is niet {values}',
  contains: '{caption} bevat “{text}”',
  excludes: '{caption} sluit “{text}” uit',
  top: 'Bovenste {count} {caption} op {measure}',
  bottom: 'Onderste {count} {caption} op {measure}',
  last: 'Laatste {count} {caption}',
  first: 'Eerste {count} {caption}',
  relative: '{caption}: laatste {count}',
  relativeAsOf: '{caption}: laatste {count} per {date}',
  relativeBeforeCurrent: '{caption}: laatste {count} vóór de huidige',
  relativeBeforeCurrentAsOf: '{caption}: laatste {count} vóór de huidige per {date}',
  measure: '{caption} waarbij {measure} {op} {value}',
  measureBetween: '{caption} waarbij {measure} tussen {from} en {to} ligt',
}, conditional: {
  none: 'Geen',
  'scale-gyr': 'Kleurenschaal: groen–geel–rood',
  'scale-ryg': 'Kleurenschaal: rood–geel–groen',
  'scale-byr': 'Kleurenschaal: blauw–geel–rood',
  'scale-ryb': 'Kleurenschaal: rood–geel–blauw',
  'bar-red': 'Gegevensbalk: rood',
  'bar-green': 'Gegevensbalk: groen',
  'bar-blue': 'Gegevensbalk: blauw',
  'arrow-gr': 'Trendpijl: groen omhoog / rood omlaag',
  'arrow-rg': 'Trendpijl: rood omhoog / groen omlaag',
}, chart: {
  chooseCountry: 'Kies een land voor de regiokaart.',
  needsLatLong: 'Een puntenkaart heeft twee meetwaarden nodig: eerst de breedtegraad, dan de lengtegraad (een derde bepaalt de grootte van de punten).',
  forecastStep: '+{n}',
  forecastOf: 'Prognose {name}',
  forecastLow: 'laag',
  forecastBand: 'band',
  needsSumsHint: 'heeft een som of aantal nodig',
  waterfallSums: 'Een watervaldiagram telt de balken op tot een totaal, en {what} kan niet worden opgeteld. Kies een ander diagramtype, of een meetwaarde die een gewone som of een gewoon aantal is.',
  stackedSums: 'Een 100% gestapeld diagram toont elk deel als aandeel van een totaal, en {what} kan niet worden opgeteld. Kies een ander diagramtype, of een meetwaarde die een gewone som of een gewoon aantal is.',
  and: '{list} en {last}',
  all: 'Alle',
  total: 'Totaal',
  increase: 'Toename',
  decrease: 'Afname',
  notOnMap: 'Niet op de kaart: {names}',
  topOfTotal: 'Top {label} van het totaal',
}, build: {
  noMeasure: 'Voeg minstens één meetwaarde toe',
  notNumber: 'De filterwaarde moet een getal zijn',
  noFormula: 'Berekende meetwaarde \\"{name}\\" heeft geen formule',
  trendNotSet: 'Trendmeetwaarde \\"{name}\\" is niet geconfigureerd',
  badParameter: 'Ongeldige parameternaam {name}',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
