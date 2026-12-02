// From effective ratios to shares, volumes, stock, charging need and fleet CO2 (model spec
// sections 3 to 5). Pure: inputs, parameters and a scenario in, numbers out.

import type { Inputs } from "../data/inputs";
import {
  ADOPTER_GROUPS,
  BUYER_TYPES,
  MARKETS,
  POWERTRAINS,
  VEHICLE_CLASSES,
  type AdopterGroup,
  type BuyerType,
  type LeverChange,
  type Market,
  type Powertrain,
  type VehicleClass,
} from "../domain/types";
import { CHARGING_INDEX } from "./charging";
import { co2Target, complianceCo2, pressure, realPremium } from "./compliance";
import { groupShares, type Shares } from "./choice";
import { leverValue } from "./levers";
import {
  cellPriceSlope,
  cellTco,
  dayNumber,
  effectiveRatios,
  grantCuts,
  type CellTco,
  type GrantCut,
} from "./resolve";

export type Params = {
  /** Laggard threshold plus four positive gaps upward (late majority … innovators). */
  laggard: number;
  gaps: [number, number, number, number];
  gamma: Record<Market, number>;
  sigma: number;
  novelty: { FHEV: number; PHEV: number };
  appeal: { FHEV: number; PHEV: number; BEV: number };
  /** BEV preference per unit of the market's charging-density index (src/model/charging.ts):
   * what costs and adopter groups don't explain. Added 1 Dec 2026. */
  bevCharging: number;
  tau: number;
  hurdle: number;
  lambda: number;
  /** Share of the next 12 months' grant-eligible demand bought before an announced grant end,
   * scaled by the share of the grant that goes (model spec section 4, pull-forward). */
  pullForward: number;
  /** Imitation (Bass): the adjustment speed rises with BEV exposure, the BEV share of cars on
   * the road approximated from past registrations: λ_t = 1 − (1 − λ)·exp(−κ·exposure_t).
   * Added 1 Dec 2026. */
  imitation: number;
  /** Share of the EU excess-emissions premium carmakers pass into prices when their fleet is
   * above target (CO2 compliance pricing, model spec 4, M23). Added 2 Dec 2026. */
  compliance: number;
};

/** Priors from model spec section 6; the starting point until TP P10 calibrates. */
export const PRIOR: Params = {
  laggard: 0.8,
  gaps: [0.13, 0.09, 0.13, 0.2],
  gamma: { DE: 0, FR: 0, ES: 0, IT: 0, NL: 0, BE: 0 },
  sigma: 0.08,
  novelty: { FHEV: 0.2, PHEV: 0.6 },
  appeal: { FHEV: 0, PHEV: 0, BEV: 0 },
  bevCharging: 0,
  tau: 0.03,
  hurdle: 0.08,
  lambda: 0.6,
  pullForward: 0.15,
  imitation: 5,
  compliance: 0.3,
};

/** Group thresholds μ_g from the laggard threshold and the gaps, in ADOPTER_GROUPS order. */
export function thresholds(p: Params): Record<AdopterGroup, number> {
  const lag = p.laggard;
  const late = lag + p.gaps[0];
  const early = late + p.gaps[1];
  const adopters = early + p.gaps[2];
  const innov = adopters + p.gaps[3];
  return {
    innovators: innov,
    "early-adopters": adopters,
    "early-majority": early,
    "late-majority": late,
    laggards: lag,
  };
}

export type GroupSizes = Record<AdopterGroup, number>;

/** The choice rule's parameters in a market (BEV appeal includes the charging covariate). */
export function choiceParams(p: Params, m: Market) {
  return {
    novelty: { ICE: 0, FHEV: p.novelty.FHEV, PHEV: p.novelty.PHEV, BEV: 1 },
    appeal: { ICE: 0, ...p.appeal, BEV: p.appeal.BEV + (p.bevCharging ?? 0) * CHARGING_INDEX[m] },
    tau: p.tau,
  };
}

/** Equilibrium shares for one cell: group-size-weighted choice shares (model spec section 4). */
export function equilibrium(
  ratios: Record<Powertrain, number | null>,
  sizes: GroupSizes,
  p: Params,
  m: Market,
): Shares {
  const mu = thresholds(p);
  const out: Shares = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 };
  const choice = choiceParams(p, m);
  for (const g of ADOPTER_GROUPS) {
    const s = groupShares(ratios, mu[g] + p.gamma[m], p.sigma, choice);
    for (const k of POWERTRAINS) out[k] += sizes[g] * s[k];
  }
  return out;
}

export type Cell = { cls: VehicleClass; buyer: BuyerType };
export const CELLS: Cell[] = VEHICLE_CLASSES.flatMap((cls) =>
  BUYER_TYPES.map((buyer) => ({ cls, buyer })),
);
const cellId = (c: Cell) => `${c.cls}/${c.buyer}`;

/** Weight of each non-tactical cell in a market: class mix × buyer mix (private split by home
 * charging), normalised over the non-tactical part. */
export function cellWeights(inp: Inputs, m: Market): Record<string, number> {
  const mk = inp.markets[m];
  const priv = mk.buyerMix.private.value;
  const comp = mk.buyerMix.company.value;
  const home = mk.homeChargingShare.value;
  const nonTactical = priv + comp;
  const buyer: Record<BuyerType, number> = {
    "private-home": (priv * home) / nonTactical,
    "private-no-home": (priv * (1 - home)) / nonTactical,
    company: comp / nonTactical,
  };
  const out: Record<string, number> = {};
  for (const c of CELLS) out[cellId(c)] = mk.classMix[c.cls].value * buyer[c.buyer];
  return out;
}

/** Last year with observed registrations: 2026 is ACEA's January to October (provisional). */
export const OBSERVED_TO = 2026;

/** Registrations for an observed year; 2026's total is annualised from the months reported. */
export function observedRow(inp: Inputs, m: Market, y: number) {
  if (y === 2026) {
    const r = inp.registrations2026ytd[m];
    const k = 12 / r.months;
    return {
      ICE: r.ICE * k,
      FHEV: r.FHEV * k,
      PHEV: r.PHEV * k,
      BEV: r.BEV * k,
      total: r.total * k,
    };
  }
  return inp.registrations[m][String(y)];
}

/** Observed 2018-2026 split in model categories: mild hybrids move from ACEA HEV to ICE. */
export function observedShares(inp: Inputs, m: Market, y: number): Shares {
  const r = observedRow(inp, m, y);
  if (!r) throw new Error(`no registrations for ${m} ${y}`);
  const mild = inp.markets[m].mildShareOfHev.value;
  return {
    ICE: (r.ICE + mild * r.FHEV) / r.total,
    FHEV: ((1 - mild) * r.FHEV) / r.total,
    PHEV: r.PHEV / r.total,
    BEV: r.BEV / r.total,
  };
}

/** Average compliance CO2 of an observed powertrain split, using each powertrain's class-mix
 * weighted value (years where the model has no cell split). */
export function observedCo2(inp: Inputs, m: Market, s: Shares, year: number): number {
  const mix = inp.markets[m].classMix;
  let total = 0;
  for (const k of POWERTRAINS) {
    let num = 0;
    let den = 0;
    for (const c of VEHICLE_CLASSES) {
      const v = complianceCo2(inp, c, k, year);
      if (v === null) continue;
      num += mix[c].value * v;
      den += mix[c].value;
    }
    total += s[k] * (den > 0 ? num / den : 0);
  }
  return total;
}

/** Volume-weighted compliance CO2 of the six markets' observed registrations in a year. */
export function observedPooledCo2(inp: Inputs, year: number): number {
  let num = 0;
  let den = 0;
  for (const m of MARKETS) {
    const tot = observedRow(inp, m, year)?.total ?? 0;
    num += tot * observedCo2(inp, m, observedShares(inp, m, year), year);
    den += tot;
  }
  return den > 0 ? num / den : 0;
}

/**
 * Raking (iterative proportional fitting): adjust cell shares so that, weighted, they match the
 * target split exactly while every cell still sums to 1 and zeros stay zero.
 */
export function rake(
  cells: Record<string, Shares>,
  weights: Record<string, number>,
  target: Shares,
): Record<string, Shares> {
  const out: Record<string, Shares> = {};
  for (const [id, s] of Object.entries(cells)) out[id] = { ...s };
  for (let it = 0; it < 500; it++) {
    let worst = 0;
    for (const k of POWERTRAINS) {
      let tot = 0;
      for (const [id, s] of Object.entries(out)) tot += (weights[id] ?? 0) * s[k];
      if (tot <= 0) continue;
      const f = target[k] / tot;
      worst = Math.max(worst, Math.abs(f - 1));
      for (const s of Object.values(out)) s[k] *= f;
    }
    for (const s of Object.values(out)) {
      const t = POWERTRAINS.reduce((a, k) => a + s[k], 0);
      for (const k of POWERTRAINS) s[k] /= t;
    }
    if (worst < 1e-13) break;
  }
  return out;
}

export type YearResult = {
  year: number;
  total: number;
  /** Registrations by powertrain, all buyers incl. tactical. */
  volumes: Shares;
  shares: Shares;
  byClass: Record<VehicleClass, Shares>;
  /** Average WLTP CO2 of new cars, g/km. */
  fleetCo2: number;
  /** Shares per cell (non-tactical), for the TCO lab and calibration. */
  cells: Record<string, Shares>;
  equilibrium: Record<string, Shares>;
  ratios: Record<string, Record<Powertrain, number | null>>;
  tco: Record<string, CellTco>;
};

const weighted = (cells: Record<string, Shares>, w: Record<string, number>): Shares => {
  const s: Shares = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 };
  for (const [id, c] of Object.entries(cells))
    for (const k of POWERTRAINS) s[k] += (w[id] ?? 0) * c[k];
  return s;
};

export type RunOptions = {
  from: number; // the start year, raked to its observed split (2018 for history, 2025 for forecast)
  to: number;
  params: Params;
  diff: readonly LeverChange[];
  groupSizes: GroupSizes;
  /** Six-market new-car CO2 by year for the forecast years (see RatioPath.pooledPrev). */
  pooledCo2?: Readonly<Record<number, number>>;
};

/** Raw effective ratios (no hurdle) for each year and cell; they don't depend on the fitted
 * parameters, so calibration computes them once. */
export type RatioPath = {
  year: number;
  zev: boolean;
  hurdleOverride: number | null;
  ratios: Record<string, Record<Powertrain, number | null>>;
  /** Announced grant cuts in this year, per cell. */
  cuts: Record<string, GrantCut[]>;
  /** BEV exposure entering the start year (same on every step): see EXPOSURE_RATE. */
  exposureStart: number;
  /** CO2 compliance (M23): the year's EU target, the premium in real euros times the
   * co2-pressure lever, the gap at full pressure, per cell the compliance CO2 by powertrain and
   * the TCO change per euro of net price divided by the ICE TCO. */
  target: number;
  premium: number;
  fullGap: number;
  co2: Record<string, Record<Powertrain, number | null>>;
  slope: Record<string, Record<Powertrain, number | null>>;
  /** New-car CO2 in the year before the start (null before 2018); same on every step. */
  co2Before: number | null;
  /** Average new-car CO2 of the six markets in the year before (volume-weighted): observed to
   * 2026, then from a pooled forecast pass (`pooledCo2Path`). The EU target binds each
   * carmaker's pool, so pricing pressure is common to all markets; null falls back to this
   * market's own last-year CO2. */
  pooledPrev: number | null;
}[];

/** Share of the car fleet renewed each year (a car lives about 15 years): exposure is the
 * exponentially weighted BEV share of past registrations, a proxy for the BEV share of cars in
 * use (model spec 4, imitation). */
export const EXPOSURE_RATE = 1 / 15;

const ZEV_ONLY: Shares = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 1 };

/** The adjustment core shared by the full run and the calibration: equilibrium per cell, the
 * first year raked to `start`, then partial adjustment with speed λ. From the zero-emission year
 * (2035 under current EU law) only BEVs are registered. */
function adjustCells(
  path: RatioPath,
  p: Params,
  sizes: GroupSizes,
  w: Record<string, number>,
  m: Market,
  start: Shares,
) {
  const out: {
    cells: Record<string, Shares>;
    eq: Record<string, Shares>;
    ratios: Record<string, Record<Powertrain, number | null>>;
  }[] = [];
  let prev: Record<string, Shares> | null = null;
  let prevCo2: number | null = path[0]?.co2Before ?? null;
  let exposure = path[0]?.exposureStart ?? 0;
  for (const step of path) {
    const hurdle = step.hurdleOverride ?? p.hurdle;
    const eq: Record<string, Shares> = {};
    const ratios: Record<string, Record<Powertrain, number | null>> = {};
    // Shadow price per g/km (real EUR) from last year's new-car CO2 against this year's target.
    const shadow =
      (p.compliance ?? 0) *
      step.premium *
      pressure(step.pooledPrev ?? prevCo2, step.target, step.fullGap);
    for (const [id, raw] of Object.entries(step.ratios)) {
      const r = shadow > 0 && !step.zev ? compliancePriced(raw, step, id, shadow) : { ...raw };
      if (id.endsWith("/private-no-home") && r.BEV !== null) r.BEV *= 1 + hurdle;
      ratios[id] = r;
      eq[id] = step.zev ? { ...ZEV_ONLY } : equilibrium(r, sizes, p, m);
    }
    let cells: Record<string, Shares>;
    if (step.zev) {
      cells = {};
      for (const id of Object.keys(eq)) cells[id] = { ...ZEV_ONLY };
    } else if (!prev) cells = rake(eq, w, start);
    else {
      const pr: Record<string, Shares> = prev;
      exposure = (1 - EXPOSURE_RATE) * exposure + EXPOSURE_RATE * weighted(pr, w).BEV;
      const lambda = 1 - (1 - p.lambda) * Math.exp(-(p.imitation ?? 0) * exposure);
      cells = {};
      for (const id of Object.keys(eq)) {
        const a = pr[id] as Shares;
        const b = eq[id] as Shares;
        const s = {} as Shares;
        for (const k of POWERTRAINS) s[k] = a[k] + lambda * (b[k] - a[k]);
        cells[id] = s;
      }
    }
    prev = cells;
    prevCo2 = cellsCo2(cells, step.co2, w);
    out.push({ cells, eq, ratios });
  }
  return out;
}

/** Ratios after carmakers move each net price by shadow × (CO2_k − target). */
export function compliancePriced(
  raw: Record<Powertrain, number | null>,
  step: RatioPath[number],
  id: string,
  shadow: number,
): Record<Powertrain, number | null> {
  const co2 = step.co2[id];
  const slope = step.slope[id];
  if (!co2 || !slope) return { ...raw };
  const delta = (k: Powertrain) => {
    const c = co2[k];
    const a = slope[k];
    return c === null || a === null ? 0 : a * shadow * (c - step.target);
  };
  const ice = 1 + delta("ICE");
  const out = {} as Record<Powertrain, number | null>;
  for (const k of POWERTRAINS) {
    const r = raw[k];
    out[k] = r === null ? null : (r + delta(k)) / ice;
  }
  return out;
}

/** Average compliance CO2 of a year's non-tactical new cars (tactical ones follow the mix). */
function cellsCo2(
  cells: Record<string, Shares>,
  co2: Record<string, Record<Powertrain, number | null>>,
  w: Record<string, number>,
): number {
  let t = 0;
  for (const [id, s] of Object.entries(cells))
    for (const k of POWERTRAINS) t += (w[id] ?? 0) * s[k] * (co2[id]?.[k] ?? 0);
  return t;
}

/** Move `delta` of share into (or out of) powertrain k, scaling the others so the cell sums to 1. */
function shift(s: Shares, k: Powertrain, delta: number): Shares {
  const target = Math.min(1, Math.max(0, s[k] + delta));
  const rest = 1 - s[k];
  const out = {} as Shares;
  for (const j of POWERTRAINS) {
    if (j === k) out[j] = target;
    else out[j] = rest > 0 ? (s[j] * (1 - target)) / rest : (1 - target) / (POWERTRAINS.length - 1);
  }
  return out;
}

/**
 * Pull-forward from announced grant cuts, as change in share per year and cell. A cut on day c
 * moves M = φ × cut × (the cell's share in the following year) of demand from the 12 months after
 * c into the year of c: that year gains M minus the part of the window it contains itself, the
 * next year loses the rest. It doesn't enter the adjustment state: it shifts timing, not taste.
 */
function pullForwardDeltas(
  path: RatioPath,
  sim: { cells: Record<string, Shares> }[],
  phi: number,
): Record<string, Shares>[] {
  const zero = (): Shares => ({ ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 });
  const out = path.map(() => ({}) as Record<string, Shares>);
  path.forEach((step, i) => {
    for (const [id, cuts] of Object.entries(step.cuts)) {
      for (const c of cuts) {
        const next = sim[i + 1] ?? sim[i];
        const base = (next?.cells[id] as Shares | undefined)?.[c.powertrain] ?? 0;
        const mass = phi * c.cut * base;
        const yearEnd = dayNumber(`${step.year}-12-31`);
        const insideThisYear = Math.min(365, yearEnd - c.day) / 365;
        const a = (out[i] as Record<string, Shares>)[id] ?? zero();
        a[c.powertrain] += mass * (1 - insideThisYear);
        (out[i] as Record<string, Shares>)[id] = a;
        if (i + 1 < path.length) {
          const b = (out[i + 1] as Record<string, Shares>)[id] ?? zero();
          b[c.powertrain] -= mass * (1 - insideThisYear);
          (out[i + 1] as Record<string, Shares>)[id] = b;
        }
      }
    }
  });
  return out;
}

function applyDeltas(cells: Record<string, Shares>, d: Record<string, Shares> | undefined) {
  if (!d) return cells;
  const out: Record<string, Shares> = {};
  for (const [id, s] of Object.entries(cells)) {
    let t = s;
    const dd = d[id];
    if (dd) for (const k of ["BEV", "PHEV"] as const) if (dd[k] !== 0) t = shift(t, k, dd[k]);
    out[id] = t;
  }
  return out;
}

/**
 * The adjustment core plus pull-forward from announced grant cuts. When the start year itself
 * holds a pull-forward (a backtest from 2022, say), the start is first de-rushed, so the observed
 * start year is matched after the pull-forward is added back.
 */
export function simulateCells(
  path: RatioPath,
  p: Params,
  sizes: GroupSizes,
  w: Record<string, number>,
  m: Market,
  start: Shares,
) {
  let sim = adjustCells(path, p, sizes, w, m, start);
  let deltas = pullForwardDeltas(path, sim, p.pullForward);
  const d0 = deltas[0];
  if (d0 && Object.keys(d0).length > 0 && !path[0]?.zev) {
    const lift = weighted(applyDeltas(sim[0]?.cells ?? {}, d0), w);
    const plain = weighted(sim[0]?.cells ?? {}, w);
    const deRushed = {} as Shares;
    for (const k of POWERTRAINS) deRushed[k] = Math.max(0, start[k] - (lift[k] - plain[k]));
    const t = POWERTRAINS.reduce((a, k) => a + deRushed[k], 0);
    for (const k of POWERTRAINS) deRushed[k] /= t;
    sim = adjustCells(path, p, sizes, w, m, deRushed);
    deltas = pullForwardDeltas(path, sim, p.pullForward);
  }
  return sim.map((step, i) => ({
    ...step,
    cells: path[i]?.zev ? step.cells : applyDeltas(step.cells, deltas[i]),
  }));
}

export function ratioPath(
  inp: Inputs,
  m: Market,
  from: number,
  to: number,
  diff: readonly LeverChange[],
  pooled?: Readonly<Record<number, number>>,
): { path: RatioPath; tco: Record<string, CellTco>[] } {
  const path: RatioPath = [];
  const tcos: Record<string, CellTco>[] = [];
  // Exposure entering the start year, from observed registrations since 2018 (EVs before 2018
  // were under 1% of sales, so earlier years count as zero).
  let exposureStart = 0;
  for (let y = 2018; y < from; y++)
    exposureStart =
      (1 - EXPOSURE_RATE) * exposureStart + EXPOSURE_RATE * observedShares(inp, m, y).BEV;
  const co2Before =
    from - 1 >= 2018 ? observedCo2(inp, m, observedShares(inp, m, from - 1), from - 1) : null;
  const fullGap = inp.common.co2Compliance.fullPressureGap.value;
  for (let y = from; y <= to; y++) {
    const ratios: Record<string, Record<Powertrain, number | null>> = {};
    const tcoBy: Record<string, CellTco> = {};
    const cuts: Record<string, GrantCut[]> = {};
    const co2: Record<string, Record<Powertrain, number | null>> = {};
    const slope: Record<string, Record<Powertrain, number | null>> = {};
    for (const c of CELLS) {
      const id = cellId(c);
      const key = { market: m, year: y, cls: c.cls, buyer: c.buyer };
      tcoBy[id] = cellTco(inp, diff, key);
      ratios[id] = effectiveRatios(tcoBy[id], c.buyer, 0);
      const iceTotal = tcoBy[id].ICE?.total ?? 1;
      const sl = cellPriceSlope(inp, diff, key);
      const cs = {} as Record<Powertrain, number | null>;
      const ss = {} as Record<Powertrain, number | null>;
      for (const k of POWERTRAINS) {
        cs[k] = complianceCo2(inp, c.cls, k, y);
        const v = sl[k];
        ss[k] = v === null ? null : v / iceTotal;
      }
      co2[id] = cs;
      slope[id] = ss;
      const cc = grantCuts(inp, diff, key);
      if (cc.length) cuts[id] = cc;
    }
    const h = leverValue(diff, "no-home-hurdle", { market: m, year: y }, Number.NaN);
    const zevYear = leverValue(diff, "zero-emission-year", { market: m, year: y }, 2035);
    path.push({
      year: y,
      zev: y >= zevYear,
      hurdleOverride: Number.isNaN(h) ? null : h,
      ratios,
      cuts,
      exposureStart,
      target: co2Target(inp, y),
      premium: realPremium(inp, m, y) * leverValue(diff, "co2-pressure", { market: m, year: y }),
      fullGap,
      co2,
      slope,
      co2Before,
      pooledPrev:
        y - 1 >= 2018 && y - 1 <= OBSERVED_TO
          ? observedPooledCo2(inp, y - 1)
          : (pooled?.[y - 1] ?? null),
    });
    tcos.push(tcoBy);
  }
  return { path, tco: tcos };
}

/** Shares, volumes and CO2 for one market, year by year, with partial adjustment from the raked
 * start (model spec section 4). Years after 2025 use total-market growth; earlier years use the
 * observed totals. */
export function runMarket(inp: Inputs, m: Market, o: RunOptions): YearResult[] {
  const w = cellWeights(inp, m);
  const mk = inp.markets[m];
  const { path, tco } = ratioPath(inp, m, o.from, o.to, o.diff, o.pooledCo2);
  const sim = simulateCells(path, o.params, o.groupSizes, w, m, observedShares(inp, m, o.from));
  return sim.map((step, i) => {
    const y = o.from + i;
    const cells = step.cells;
    const shares = weighted(cells, w);
    const growth = leverValue(o.diff, "market-growth", { market: m, year: y }, mk.cagr.value);
    const total =
      y <= OBSERVED_TO
        ? (observedRow(inp, m, y)?.total ?? 0)
        : (observedRow(inp, m, OBSERVED_TO)?.total ?? mk.registrations2025.value) *
          (1 + growth) ** (y - OBSERVED_TO);
    // Tactical registrations follow the market's average mix (scope), so shares apply to all.
    const volumes = {} as Shares;
    for (const k of POWERTRAINS) volumes[k] = total * shares[k];
    const byClass = {} as Record<VehicleClass, Shares>;
    let co2Sum = 0;
    for (const cls of VEHICLE_CLASSES) {
      const s: Shares = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 };
      for (const b of BUYER_TYPES) {
        const id = `${cls}/${b}`;
        for (const k of POWERTRAINS) s[k] += total * (w[id] ?? 0) * (cells[id] as Shares)[k];
      }
      byClass[cls] = s;
      for (const k of POWERTRAINS) co2Sum += s[k] * (complianceCo2(inp, cls, k, y) ?? 0);
    }
    return {
      year: y,
      total,
      volumes,
      shares,
      byClass,
      fleetCo2: total > 0 ? co2Sum / total : 0,
      cells,
      equilibrium: step.eq,
      ratios: step.ratios,
      tco: tco[i] as Record<string, CellTco>,
    };
  });
}

/**
 * Six-market new-car CO2 by forecast year, volume-weighted, for the pooled compliance pressure.
 * Two passes: the first lets each market use its own CO2 after 2026, the second uses the pooled
 * path of the first (the pressure is lagged a year and saturates, so a second pass settles it;
 * the change from a third is below 0.1 g/km in the base).
 */
export function pooledCo2Path(
  inp: Inputs,
  diff: readonly LeverChange[],
  params: Params,
  groupSizes: (m: Market) => GroupSizes,
  to = 2040,
  passes = 2,
): Record<number, number> {
  let pooled: Record<number, number> = {};
  for (let pass = 0; pass < passes; pass++) {
    const num: Record<number, number> = {};
    const den: Record<number, number> = {};
    for (const m of MARKETS)
      for (const r of runMarket(inp, m, {
        from: OBSERVED_TO,
        to,
        params,
        diff,
        groupSizes: groupSizes(m),
        pooledCo2: pooled,
      })) {
        num[r.year] = (num[r.year] ?? 0) + r.total * r.fleetCo2;
        den[r.year] = (den[r.year] ?? 0) + r.total;
      }
    const next: Record<number, number> = {};
    for (const y of Object.keys(num).map(Number))
      if (y > OBSERVED_TO) next[y] = (num[y] ?? 0) / (den[y] || 1);
    pooled = next;
  }
  return pooled;
}

export const weightedShares = weighted;

// ---- Stock and charging need (model spec section 5) ------------------------------------------

export type StockYear = { year: number; stock: Shares; total: number; afirKw: number };

/**
 * Cohort stock from 2018 registrations onward. Survival: Weibull(k, η) times net export of young
 * used cars (1 − x)^age. Cars registered before 2018 are one cohort, all ICE (EVs before 2018
 * were under 1% of registrations), sized so the 2023 fleet matches ACEA and leaving at the old-
 * fleet exit rate. Stock is counted at the end of each year.
 */
export function runStock(
  inp: Inputs,
  m: Market,
  registrations: Record<number, Shares>,
  to: number,
): StockYear[] {
  const st = inp.common.stock;
  const k = st.weibullShape.value;
  const eta = st.weibullScale.value;
  const x = inp.markets[m].youngCarExportRate.value;
  const exit = st.oldFleetExitRate.value;
  const survive = (age: number) => Math.exp(-((age / eta) ** k)) * (1 - x) ** age;
  const cohorts = (y: number): Shares => {
    const s: Shares = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 };
    for (let c = 2018; c <= y; c++) {
      const r = registrations[c];
      if (!r) throw new Error(`missing registrations for ${c}`);
      for (const pt of POWERTRAINS) s[pt] += r[pt] * survive(y - c);
    }
    return s;
  };
  const c23 = cohorts(2023);
  const young23 = POWERTRAINS.reduce((a, pt) => a + c23[pt], 0);
  const old2017 = (inp.markets[m].fleet2023.value - young23) / (1 - exit) ** 6;
  const out: StockYear[] = [];
  for (let y = 2018; y <= to; y++) {
    const s = cohorts(y);
    s.ICE += old2017 * (1 - exit) ** (y - 2017);
    const total = POWERTRAINS.reduce((a, pt) => a + s[pt], 0);
    const afirKw = inp.common.afirKwPerBev.value * s.BEV + inp.common.afirKwPerPhev.value * s.PHEV;
    out.push({ year: y, stock: s, total, afirKw });
  }
  return out;
}

/** Registrations by powertrain in model categories: observed to 2025, forecast after. */
export function registrationsPath(
  inp: Inputs,
  m: Market,
  forecast: YearResult[],
): Record<number, Shares> {
  const out: Record<number, Shares> = {};
  for (let y = 2018; y <= OBSERVED_TO; y++) {
    const s = observedShares(inp, m, y);
    const tot = observedRow(inp, m, y)?.total ?? 0;
    out[y] = { ICE: s.ICE * tot, FHEV: s.FHEV * tot, PHEV: s.PHEV * tot, BEV: s.BEV * tot };
  }
  for (const r of forecast) if (r.year > OBSERVED_TO) out[r.year] = r.volumes;
  return out;
}

export const cellKey = cellId;
