/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

// Machine draft, not reviewed yet (CWBA-1458). The person who reviews the language clears it with l10n.mjs import.
import type { Shape } from '../../lib/i18n';
import type { en } from '../analysis';

export const analysis: Shape<typeof en> = { fieldList: {
  fields: 'Campos',
  measures: 'Medidas',
  find: 'Localizar um campo',
  dragTitle: 'Arraste para o layout ou clique duas vezes para adicionar',
  actions: 'Ações do campo',
  addToRows: 'Adicionar às linhas',
  addToColumns: 'Adicionar às colunas',
  filter: 'Filtrar…',
  addToMeasures: 'Adicionar às medidas',
  help: 'Arraste campos para o layout, clique duas vezes para adicionar ou use ⋯ para mais opções.',
}, layout: {
  rows: 'Linhas',
  xAxis: 'Eixo X (linhas)',
  columns: 'Colunas',
  series: 'Séries (colunas)',
  measures: 'Medidas',
  filters: 'Filtros',
  dropLevels: 'Solte níveis aqui',
  dropMeasures: 'Solte medidas aqui',
  dropFilter: 'Solte um nível para filtrá-lo',
  options: 'Opções de {label}',
  remove: 'Remover {label}',
}, view: {
  trend: 'Tendência',
  total: 'Total',
  loadingMap: 'Carregando mapa…',
}, totals: {
  unavailable: 'Alguns totais estão em branco: o cubo não consegue calculá-los com esses filtros.',
  error: 'Alguns totais estão em branco: o cubo informou um erro ao calculá-los.',
  cut: 'Alguns totais estão em branco: o resultado é grande demais.',
  failed: 'Não foi possível carregar alguns totais, que estão em branco: {error}',
}, totalType: {
  AGG: 'Total',
  SUM: 'Soma',
  AVG: 'Média',
  MIN: 'Mín',
  MAX: 'Máx',
}, pivot: {
  total: 'Total',
  subtotal: 'Total de {caption}',
  measureTotal: 'Total de {measure}',
  grand: {
    AGG: 'Total geral',
    SUM: 'Soma geral',
    AVG: 'Média geral',
    MIN: 'Mín geral',
    MAX: 'Máx geral',
  },
}, shown: {
  AGG: 'total',
  SUM: 'soma das linhas exibidas',
  AVG: 'média das linhas exibidas',
  MIN: 'menor das linhas exibidas',
  MAX: 'maior das linhas exibidas',
}, noRowsAbove: 'Este subtotal não tem linhas acima dele', describe: {
  chart: '{type}: {title}.',
  empty: 'Não há dados.',
  values: '{count, plural, one {# valor} other {# valores}} de {measure}.',
  range: 'Maior: {top}, {topValue}. Menor: {bottom}, {bottomValue}.',
  trend: 'De {first}, {firstValue}, a {last}, {lastValue}.',
  one: '{label}: {value}.',
  series: '{count} séries: {names}.',
}, filter: {
  is: '{caption} é {values}',
  isNot: '{caption} não é {values}',
  contains: '{caption} contém “{text}”',
  excludes: '{caption} não contém “{text}”',
  top: '{count} principais {caption} por {measure}',
  bottom: '{count} últimos {caption} por {measure}',
  last: 'Últimos {count} {caption}',
  first: 'Primeiros {count} {caption}',
  relative: '{caption}: últimos {count}',
  relativeAsOf: '{caption}: últimos {count} até {date}',
  relativeBeforeCurrent: '{caption}: últimos {count} antes do atual',
  relativeBeforeCurrentAsOf: '{caption}: últimos {count} antes do atual, até {date}',
  measure: '{caption} em que {measure} {op} {value}',
  measureBetween: '{caption} em que {measure} entre {from} e {to}',
}, conditional: {
  none: 'Nenhuma',
  'scale-gyr': 'Escala de cores: verde–amarelo–vermelho',
  'scale-ryg': 'Escala de cores: vermelho–amarelo–verde',
  'scale-byr': 'Escala de cores: azul–amarelo–vermelho',
  'scale-ryb': 'Escala de cores: vermelho–amarelo–azul',
  'bar-red': 'Barra de dados: vermelha',
  'bar-green': 'Barra de dados: verde',
  'bar-blue': 'Barra de dados: azul',
  'arrow-gr': 'Seta de tendência: verde para cima / vermelha para baixo',
  'arrow-rg': 'Seta de tendência: vermelha para cima / verde para baixo',
}, chart: {
  chooseCountry: 'Escolha um país para o mapa de regiões.',
  needsLatLong: 'Um mapa de pontos precisa de duas medidas: latitude e depois longitude (uma terceira define o tamanho dos pontos).',
  forecastStep: '+{n}',
  forecastOf: 'Previsão de {name}',
  forecastLow: 'mínimo',
  forecastBand: 'faixa',
  needsSumsHint: 'precisa de uma soma ou contagem',
  waterfallSums: 'Um gráfico de cascata soma suas barras até um total, e {what} não pode ser somado. Escolha outro tipo de gráfico ou uma medida que seja uma soma ou contagem simples.',
  stackedSums: 'Um gráfico 100% empilhado mostra cada parte como uma fração de um total, e {what} não pode ser somado. Escolha outro tipo de gráfico ou uma medida que seja uma soma ou contagem simples.',
  and: '{list} e {last}',
  all: 'Todos',
  total: 'Total',
  increase: 'Aumento',
  decrease: 'Redução',
  notOnMap: 'Fora do mapa: {names}',
  topOfTotal: '{label} principais do total',
}, build: {
  noMeasure: 'Adicione pelo menos uma medida',
  notNumber: 'O valor do filtro deve ser um número',
  noFormula: 'A medida calculada “{name}” não tem fórmula',
  trendNotSet: 'A medida de tendência “{name}” não está configurada',
  badParameter: 'Nome de parâmetro inválido {name}',
} };

/** A machine draft, not reviewed yet (CWBA-1458: l10n.mjs import). */
export const reviewed = false;
