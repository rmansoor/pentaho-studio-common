/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

/*
 * Forecasts for charts (CWBA-168), computed in the browser: exponential smoothing (ETS) with an additive trend and, when
 * the series holds two full seasons, additive seasonality (Holt–Winters). The band is the forecast ± 1.96 standard
 * deviations of the one-step errors, widening with the square root of the horizon: an approximate 95% interval.
 */

export interface Forecast {
  /** One value per future period. */
  mean: number[];
  lower: number[];
  upper: number[];
  /** Whether seasonality was used. */
  seasonal: boolean;
}

const sse = (fit: number[], y: number[]) => fit.reduce((a, f, i) => a + (y[i] - f) ** 2, 0);

/** Fits one set of smoothing weights and returns the one-step fits, the state at the end and its forecast function. */
function run(y: number[], alpha: number, beta: number, gamma: number, season: number) {
  const m = season;
  let level: number;
  let trend: number;
  const seas: number[] = new Array(m).fill(0);
  if (m > 1) {
    // first season's mean for the level, the change between the first two seasons for the trend
    const first = y.slice(0, m).reduce((a, b) => a + b, 0) / m;
    const second = y.slice(m, 2 * m).reduce((a, b) => a + b, 0) / m;
    level = first;
    trend = (second - first) / m;
    for (let i = 0; i < m; i++) seas[i] = y[i] - first;
  } else {
    level = y[0];
    trend = y.length > 1 ? y[1] - y[0] : 0;
  }
  const fit: number[] = [];
  const start = m > 1 ? m : 1;
  for (let t = start; t < y.length; t++) {
    const s = m > 1 ? seas[t % m] : 0;
    const f = level + trend + s;
    fit.push(f);
    const prevLevel = level;
    level = alpha * (y[t] - s) + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
    if (m > 1) seas[t % m] = gamma * (y[t] - level) + (1 - gamma) * s;
  }
  const at = (h: number) => level + h * trend + (m > 1 ? seas[(y.length + h - 1) % m] : 0);
  return { fit, observed: y.slice(start), at };
}

/**
 * The next `periods` values of a series, or null when there is too little to go on (fewer than 4 values, or a gap).
 * `season` is the number of periods in a cycle (12 for months in a year); it is used only with two full cycles.
 */
export function forecast(values: (number | null)[], periods: number, season = 0): Forecast | null {
  if (periods < 1 || values.length < 4 || values.some((v) => v === null || !Number.isFinite(v))) return null;
  const y = values as number[];
  const m = season > 1 && y.length >= 2 * season ? Math.round(season) : 1;
  // the weights with the smallest squared error, from a coarse grid: quick and steady for chart-sized series
  const grid = [0.1, 0.3, 0.5, 0.7, 0.9];
  let best: ReturnType<typeof run> | null = null;
  let bestErr = Infinity;
  for (const a of grid)
    for (const b of [0.05, 0.1, 0.3])
      for (const g of m > 1 ? [0.1, 0.3, 0.5] : [0]) {
        const r = run(y, a, b, g, m);
        const e = sse(r.fit, r.observed);
        if (e < bestErr) {
          bestErr = e;
          best = r;
        }
      }
  if (!best) return null;
  const sd = Math.sqrt(bestErr / Math.max(1, best.fit.length - 1));
  const mean = Array.from({ length: periods }, (_, i) => best!.at(i + 1));
  const half = mean.map((_, i) => 1.96 * sd * Math.sqrt(i + 1));
  return { mean, lower: mean.map((v, i) => v - half[i]), upper: mean.map((v, i) => v + half[i]), seasonal: m > 1 };
}
