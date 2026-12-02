// Calibration and backtest (model spec sections 6 and 7). Penalised least squares on the observed
// BEV, PHEV and full-hybrid shares, Nelder–Mead from seeded starts. Pure: the caller decides how
// many starts and evaluations to spend; same inputs and seeds give the same parameters.

import type { Inputs } from "../data/inputs";
import { MARKETS, type Market } from "../domain/types";
import type { Shares } from "./choice";
import { normalQuantile } from "./normal";
import { createRng } from "./rng";
import {
  PRIOR,
  cellWeights,
  observedShares,
  ratioPath,
  simulateCells,
  weightedShares,
  type GroupSizes,
  type Params,
  type RatioPath,
} from "./market";

// ---- parameter vector ---------------------------------------------------------------------

/** Prior standard deviations (model spec section 6), on the natural scale. */
export const PRIOR_SD = {
  laggard: 0.08,
  gap: 0.05,
  gamma: 0.1,
  sigma: 0.03,
  noveltyPHEV: 0.2,
  noveltyFHEV: 0.1,
  appeal: 0.1,
  bevCharging: 0.05,
  imitation: 5,
  tau: 0.02,
  hurdle: 0.05,
  lambda: 0.2,
  pullForward: 0.1,
  compliance: 0.2,
};

const logit = (p: number) => Math.log(p / (1 - p));
const expit = (z: number) => 1 / (1 + Math.exp(-z));
export const N_PARAMS = 24;

/** Natural parameters to the unconstrained vector the optimiser moves in. */
export function toVector(p: Params): number[] {
  return [
    p.laggard,
    ...p.gaps.map(Math.log),
    ...MARKETS.map((m) => p.gamma[m]),
    Math.log(p.sigma),
    logit(p.novelty.PHEV),
    logit(p.novelty.FHEV),
    p.appeal.BEV,
    p.appeal.PHEV,
    p.appeal.FHEV,
    Math.log(p.tau),
    Math.log(p.hurdle),
    logit(p.lambda),
    logit(p.pullForward),
    p.bevCharging,
    Math.log(Math.max(1e-6, p.imitation)),
    logit(Math.min(0.999, Math.max(0.001, p.compliance ?? PRIOR.compliance))),
  ];
}

export function fromVector(x: number[]): Params {
  const g = (i: number) => x[i] as number;
  return {
    laggard: g(0),
    gaps: [Math.exp(g(1)), Math.exp(g(2)), Math.exp(g(3)), Math.exp(g(4))],
    gamma: Object.fromEntries(MARKETS.map((m, i) => [m, g(5 + i)])) as Record<Market, number>,
    sigma: Math.exp(g(11)),
    novelty: { PHEV: expit(g(12)), FHEV: expit(g(13)) },
    appeal: { BEV: g(14), PHEV: g(15), FHEV: g(16) },
    tau: Math.exp(g(17)),
    hurdle: Math.exp(g(18)),
    lambda: expit(g(19)),
    pullForward: expit(g(20)),
    bevCharging: g(21),
    imitation: Math.exp(g(22)),
    compliance: expit(g(23)),
  };
}

/** The prior penalty Σ((θ − θ0)/s)² on the natural scale. */
export function penalty(p: Params): number {
  const sq = (v: number, m: number, s: number) => ((v - m) / s) ** 2;
  let t = sq(p.laggard, PRIOR.laggard, PRIOR_SD.laggard);
  p.gaps.forEach((v, i) => (t += sq(v, PRIOR.gaps[i] as number, PRIOR_SD.gap)));
  for (const m of MARKETS) t += sq(p.gamma[m], 0, PRIOR_SD.gamma);
  t += sq(p.sigma, PRIOR.sigma, PRIOR_SD.sigma);
  t += sq(p.novelty.PHEV, PRIOR.novelty.PHEV, PRIOR_SD.noveltyPHEV);
  t += sq(p.novelty.FHEV, PRIOR.novelty.FHEV, PRIOR_SD.noveltyFHEV);
  for (const k of ["BEV", "PHEV", "FHEV"] as const) t += sq(p.appeal[k], 0, PRIOR_SD.appeal);
  t += sq(p.tau, PRIOR.tau, PRIOR_SD.tau);
  t += sq(p.hurdle, PRIOR.hurdle, PRIOR_SD.hurdle);
  t += sq(p.lambda, PRIOR.lambda, PRIOR_SD.lambda);
  t += sq(p.pullForward, PRIOR.pullForward, PRIOR_SD.pullForward);
  t += sq(p.bevCharging, PRIOR.bevCharging, PRIOR_SD.bevCharging);
  t += sq(p.imitation, PRIOR.imitation, PRIOR_SD.imitation);
  t += sq(p.compliance ?? PRIOR.compliance, PRIOR.compliance, PRIOR_SD.compliance);
  return t;
}

// ---- data the fit compares against -------------------------------------------------------------

export type MarketHistory = {
  market: Market;
  path: RatioPath; // from the start year
  weights: Record<string, number>;
  sizes: GroupSizes;
  start: Shares; // observed split in the start year (raked)
  observed: Shares[]; // observed split per year after the start
};

/** Ratios for years `from`..`to` (computed once), and the observed shares to fit. */
export function prepareHistory(
  inp: Inputs,
  m: Market,
  sizes: GroupSizes,
  from: number,
  to: number,
  observedTo: number,
): MarketHistory {
  const { path } = ratioPath(inp, m, from, to, []);
  const observed: Shares[] = [];
  for (let y = from + 1; y <= observedTo; y++) observed.push(observedShares(inp, m, y));
  return {
    market: m,
    path,
    weights: cellWeights(inp, m),
    sizes,
    start: observedShares(inp, m, from),
    observed,
  };
}

/** Fitted aggregate shares for every year of the path after the start. */
export function fittedShares(h: MarketHistory, p: Params): Shares[] {
  const sim = simulateCells(h.path, p, h.sizes, h.weights, h.market, h.start);
  return sim.slice(1).map((s) => weightedShares(s.cells, h.weights));
}

export const OBS_SD = 0.01; // one percentage point
const FIT_KEYS = ["BEV", "PHEV", "FHEV"] as const;

export function objective(hist: MarketHistory[], p: Params): number {
  let sse = 0;
  for (const h of hist) {
    const fit = fittedShares(h, p);
    h.observed.forEach((o, i) => {
      const f = fit[i] as Shares;
      for (const k of FIT_KEYS) sse += ((o[k] - f[k]) / OBS_SD) ** 2;
    });
  }
  return sse + penalty(p);
}

// ---- Nelder–Mead ---------------------------------------------------------------------------

export type NmResult = { x: number[]; f: number; evals: number };

/** Adaptive Nelder–Mead (Gao and Han 2012 coefficients), deterministic. */
export function nelderMead(
  f: (x: number[]) => number,
  x0: number[],
  opts: { step?: number; maxEvals?: number; tol?: number } = {},
): NmResult {
  const n = x0.length;
  const step = opts.step ?? 0.1;
  const maxEvals = opts.maxEvals ?? 4000;
  const tol = opts.tol ?? 1e-8;
  const alpha = 1;
  const beta = 1 + 2 / n;
  const gamma = 0.75 - 1 / (2 * n);
  const delta = 1 - 1 / n;
  let evals = 0;
  const F = (x: number[]) => {
    evals++;
    const v = f(x);
    return Number.isFinite(v) ? v : Number.MAX_VALUE;
  };
  let simplex: { x: number[]; f: number }[] = [{ x: [...x0], f: F(x0) }];
  for (let i = 0; i < n; i++) {
    const x = [...x0];
    x[i] = (x[i] as number) + step;
    simplex.push({ x, f: F(x) });
  }
  const comb = (a: number[], b: number[], t: number) =>
    a.map((ai, i) => ai + t * ((b[i] as number) - ai));
  while (evals < maxEvals) {
    simplex.sort((a, b) => a.f - b.f || (a.x[0] as number) - (b.x[0] as number));
    const best = simplex[0] as { x: number[]; f: number };
    const worst = simplex[n] as { x: number[]; f: number };
    const second = simplex[n - 1] as { x: number[]; f: number };
    if (Math.abs(worst.f - best.f) <= tol * (Math.abs(best.f) + 1e-12)) break;
    const centroid = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      const xi = (simplex[i] as { x: number[] }).x;
      for (let j = 0; j < n; j++) centroid[j] = (centroid[j] as number) + (xi[j] as number) / n;
    }
    const xr = comb(centroid, worst.x, -alpha);
    const fr = F(xr);
    if (fr < best.f) {
      const xe = comb(centroid, worst.x, -alpha * beta);
      const fe = F(xe);
      simplex[n] = fe < fr ? { x: xe, f: fe } : { x: xr, f: fr };
    } else if (fr < second.f) simplex[n] = { x: xr, f: fr };
    else {
      const outside = fr < worst.f;
      const xc = outside ? comb(centroid, worst.x, -alpha * gamma) : comb(centroid, worst.x, gamma);
      const fc = F(xc);
      if (fc < (outside ? fr : worst.f)) simplex[n] = { x: xc, f: fc };
      else
        simplex = simplex.map((s, i) => {
          if (i === 0) return s;
          const x = comb(best.x, s.x, delta);
          return { x, f: F(x) };
        });
    }
  }
  simplex.sort((a, b) => a.f - b.f);
  const b = simplex[0] as { x: number[]; f: number };
  return { x: b.x, f: b.f, evals };
}

export type FitResult = {
  params: Params;
  objective: number;
  seed: number;
  evals: number;
  starts: { seed: number; f: number }[];
};

/**
 * Fit from `starts` seeded starting points around the prior; each start runs Nelder–Mead twice
 * (a restart from its own optimum, which helps in 20 dimensions). The best run wins; ties to the
 * lower seed.
 */
export function calibrate(
  hist: MarketHistory[],
  opts: { starts: number; maxEvals: number; seed0?: number; start?: Params },
): FitResult {
  const f = (x: number[]) => objective(hist, fromVector(x));
  // Start 0 is the given warm start (a previous fit) or the prior; the others scatter around it.
  const x0 = toVector(opts.start ?? PRIOR);
  let best: FitResult | null = null;
  const log: { seed: number; f: number }[] = [];
  let total = 0;
  for (let s = 0; s < opts.starts; s++) {
    const seed = (opts.seed0 ?? 1) + s;
    const rng = createRng(seed);
    const start = s === 0 ? x0 : x0.map((v) => v + 0.3 * normalQuantile(rng.next()));
    const r1 = nelderMead(f, start, { maxEvals: opts.maxEvals / 2 });
    const r2 = nelderMead(f, r1.x, { maxEvals: opts.maxEvals / 2, step: 0.05 });
    total += r1.evals + r2.evals;
    log.push({ seed, f: r2.f });
    if (!best || r2.f < best.objective)
      best = { params: fromVector(r2.x), objective: r2.f, seed, evals: 0, starts: [] };
  }
  if (!best) throw new Error("no starts");
  return { ...best, evals: total, starts: log };
}

// ---- backtest -------------------------------------------------------------------------------

export type BacktestRow = {
  origin: number;
  market: Market;
  year: number;
  key: (typeof FIT_KEYS)[number];
  actual: number;
  model: number;
  naiveLast: number;
  naiveTrend: number;
};

/** Forecast `horizon` years from `origin` with parameters fitted on data to the origin: start
 * raked to the observed origin split, then the model with the inputs that actually happened. */
export function backtestForecast(
  inp: Inputs,
  m: Market,
  sizes: GroupSizes,
  p: Params,
  origin: number,
  horizon: number,
): BacktestRow[] {
  const h = prepareHistory(inp, m, sizes, origin, origin + horizon, origin + horizon);
  const fit = fittedShares(h, p);
  const rows: BacktestRow[] = [];
  const obs = (y: number) => observedShares(inp, m, y);
  for (let i = 1; i <= horizon; i++) {
    const y = origin + i;
    for (const k of FIT_KEYS) {
      const last = obs(origin)[k];
      const slope = (obs(origin)[k] - obs(origin - 2)[k]) / 2; // linear trend over the last three years
      rows.push({
        origin,
        market: m,
        year: y,
        key: k,
        actual: obs(y)[k],
        model: (fit[i - 1] as Shares)[k],
        naiveLast: last,
        naiveTrend: Math.min(1, Math.max(0, last + slope * i)),
      });
    }
  }
  return rows;
}

export function mae(rows: BacktestRow[], col: "model" | "naiveLast" | "naiveTrend"): number {
  return rows.reduce((s, r) => s + Math.abs(r[col] - r.actual), 0) / rows.length;
}
