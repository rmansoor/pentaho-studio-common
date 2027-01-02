/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../analysis';

export const analysis: Shape<typeof en> = { fieldList: {
  fields: 'Campi',
  measures: 'Misure',
  find: 'Trova un campo',
  dragTitle: 'Trascina sul layout o fai doppio clic per aggiungere',
  actions: 'Azioni campo',
  addToRows: 'Aggiungi alle righe',
  addToColumns: 'Aggiungi alle colonne',
  filter: 'Filtra…',
  addToMeasures: 'Aggiungi alle misure',
  help: 'Trascina i campi sul layout, fai doppio clic per aggiungerli o usa ⋯ per altre opzioni.',
}, layout: {
  rows: 'Righe',
  xAxis: 'Asse X (righe)',
  columns: 'Colonne',
  series: 'Serie (colonne)',
  measures: 'Misure',
  filters: 'Filtri',
  dropLevels: 'Rilascia qui i livelli',
  dropMeasures: 'Rilascia qui le misure',
  dropFilter: 'Rilascia un livello per filtrarlo',
  options: 'Opzioni {label}',
  remove: 'Rimuovi {label}',
}, view: {
  trend: 'Tendenza',
  total: 'Totale',
  loadingMap: 'Caricamento mappa…',
}, totals: {
  unavailable: 'Alcuni totali sono vuoti: il cubo non può calcolarli con questi filtri.',
  error: 'Alcuni totali sono vuoti: il cubo ha segnalato un errore durante il calcolo.',
  cut: 'Alcuni totali sono vuoti: il risultato è troppo grande.',
  failed: 'Impossibile caricare alcuni totali, che restano vuoti: {error}',
}, totalType: {
  AGG: 'Totale',
  SUM: 'Somma',
  AVG: 'Media',
  MIN: 'Min',
  MAX: 'Max',
}, pivot: {
  total: 'Totale',
  subtotal: 'Totale {caption}',
  measureTotal: 'Totale {measure}',
  grand: {
    AGG: 'Totale complessivo',
    SUM: 'Somma complessiva',
    AVG: 'Media complessiva',
    MIN: 'Minimo complessivo',
    MAX: 'Massimo complessivo',
  },
}, shown: {
  AGG: 'totale',
  SUM: 'somma delle righe visualizzate',
  AVG: 'media delle righe visualizzate',
  MIN: 'minimo delle righe visualizzate',
  MAX: 'massimo delle righe visualizzate',
}, noRowsAbove: 'Questo totale parziale non ha righe sopra di sé', describe: {
  chart: '{type}: {title}.',
  empty: 'Non contiene dati.',
  values: '{count, plural, one {# valore} other {# valori}} di {measure}.',
  range: 'Più alto: {top}, {topValue}. Più basso: {bottom}, {bottomValue}.',
  trend: 'Da {first}, {firstValue}, a {last}, {lastValue}.',
  one: '{label}: {value}.',
  series: '{count} serie: {names}.',
}, filter: {
  is: '{caption} è {values}',
  isNot: '{caption} non è {values}',
  contains: '{caption} contiene “{text}”',
  excludes: '{caption} esclude “{text}”',
  top: 'Primi {count} {caption} per {measure}',
  bottom: 'Ultimi {count} {caption} per {measure}',
  last: 'Ultimi {count} {caption}',
  first: 'Primi {count} {caption}',
  relative: '{caption}: ultimi {count}',
  relativeAsOf: '{caption}: ultimi {count} al {date}',
  relativeBeforeCurrent: '{caption}: ultimi {count} prima di quello corrente',
  relativeBeforeCurrentAsOf: '{caption}: ultimi {count} prima di quello corrente al {date}',
  measure: '{caption} dove {measure} {op} {value}',
  measureBetween: '{caption} dove {measure} è compreso tra {from} e {to}',
}, conditional: {
  none: 'Nessuno',
  'scale-gyr': 'Scala di colori: verde–giallo–rosso',
  'scale-ryg': 'Scala di colori: rosso–giallo–verde',
  'scale-byr': 'Scala di colori: blu–giallo–rosso',
  'scale-ryb': 'Scala di colori: rosso–giallo–blu',
  'bar-red': 'Barra dati: rossa',
  'bar-green': 'Barra dati: verde',
  'bar-blue': 'Barra dati: blu',
  'arrow-gr': 'Freccia di tendenza: verde in su / rossa in giù',
  'arrow-rg': 'Freccia di tendenza: rossa in su / verde in giù',
}, chart: {
  chooseCountry: 'Scegliere un paese per la mappa delle regioni.',
  needsLatLong: 'Una mappa a punti richiede due misure: latitudine e poi longitudine (una terza determina la dimensione dei punti).',
  forecastStep: '+{n}',
  forecastOf: 'Previsione {name}',
  forecastLow: 'basso',
  forecastBand: 'fascia',
  needsSumsHint: 'richiede una somma o un conteggio',
  waterfallSums: 'Un grafico a cascata somma le barre fino a un totale e {what} non si può sommare. Scegliere un altro tipo di grafico o una misura che sia una semplice somma o un conteggio.',
  stackedSums: 'Un grafico in pila al 100% mostra ogni parte come quota di un totale e {what} non si può sommare. Scegliere un altro tipo di grafico o una misura che sia una semplice somma o un conteggio.',
  and: '{list} e {last}',
  all: 'Tutti',
  total: 'Totale',
  increase: 'Aumento',
  decrease: 'Diminuzione',
  notOnMap: 'Non presenti sulla mappa: {names}',
  topOfTotal: 'Primi {label} del totale',
}, build: {
  noMeasure: 'Aggiungere almeno una misura',
  notNumber: 'Il valore del filtro deve essere un numero',
  noFormula: 'La misura calcolata “{name}” non ha una formula',
  trendNotSet: 'La misura di tendenza “{name}” non è configurata',
  badParameter: 'Nome parametro non valido: {name}',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
