// From effective ratios to shares, volumes, stock, charging need and fleet CO2 (model spec
// sections 3 to 5). Pure: inputs, parameters and a scenario in, numbers out.

import type { Inputs } from "../data/inputs";
import {
  ADOPTER_GROUPS,
  BUYER_TYPES,
  POWERTRAINS,
  VEHICLE_CLASSES,
  type AdopterGroup,
  type BuyerType,
  type LeverChange,
  type Market,
  type Powertrain,
  type VehicleClass,
} from "../domain/types";
import { groupShares, type Shares } from "./choice";
import { leverValue } from "./levers";
import { cellTco, effectiveRatios, type CellTco } from "./resolve";

export type Params = {
  /** Laggard threshold plus four positive gaps upward (late majority … innovators). */
  laggard: number;
  gaps: [number, number, number, number];
  gamma: Record<Market, number>;
  sigma: number;
  novelty: { FHEV: number; PHEV: number };
  appeal: { FHEV: number; PHEV: number; BEV: number };
  tau: number;
  hurdle: number;
  lambda: number;
};

/** Priors from model spec section 6; the starting point until TP P10 calibrates. */
export const PRIOR: Params = {
  laggard: 0.8,
  gaps: [0.13, 0.09, 0.13, 0.2],
  gamma: { DE: 0, FR: 0, ES: 0, IT: 0, NL: 0, BE: 0 },
  sigma: 0.08,
  novelty: { FHEV: 0.2, PHEV: 0.6 },
  appeal: { FHEV: 0, PHEV: 0, BEV: 0 },
  tau: 0.03,
  hurdle: 0.08,
  lambda: 0.6,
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

/** Equilibrium shares for one cell: group-size-weighted choice shares (model spec section 4). */
export function equilibrium(
  ratios: Record<Powertrain, number | null>,
  sizes: GroupSizes,
  p: Params,
  m: Market,
): Shares {
  const mu = thresholds(p);
  const out: Shares = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 };
  const choice = {
    novelty: { ICE: 0, FHEV: p.novelty.FHEV, PHEV: p.novelty.PHEV, BEV: 1 },
    appeal: { ICE: 0, ...p.appeal },
    tau: p.tau,
  };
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

/** Observed 2018-2025 split in model categories: mild hybrids move from ACEA HEV to ICE. */
export function observedShares(inp: Inputs, m: Market, y: number): Shares {
  const r = inp.registrations[m][String(y)];
  if (!r) throw new Error(`no registrations for ${m} ${y}`);
  const mild = inp.markets[m].mildShareOfHev.value;
  return {
    ICE: (r.ICE + mild * r.FHEV) / r.total,
    FHEV: ((1 - mild) * r.FHEV) / r.total,
    PHEV: r.PHEV / r.total,
    BEV: r.BEV / r.total,
  };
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
};

/** Raw effective ratios (no hurdle) for each year and cell; they don't depend on the fitted
 * parameters, so calibration computes them once. */
export type RatioPath = {
  year: number;
  zev: boolean;
  hurdleOverride: number | null;
  ratios: Record<string, Record<Powertrain, number | null>>;
}[];

const ZEV_ONLY: Shares = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 1 };

/** The adjustment core shared by the full run and the calibration: equilibrium per cell, the
 * first year raked to `start`, then partial adjustment with speed λ. From the zero-emission year
 * (2035 under current EU law) only BEVs are registered. */
export function simulateCells(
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
  for (const step of path) {
    const hurdle = step.hurdleOverride ?? p.hurdle;
    const eq: Record<string, Shares> = {};
    const ratios: Record<string, Record<Powertrain, number | null>> = {};
    for (const [id, raw] of Object.entries(step.ratios)) {
      const r = { ...raw };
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
      cells = {};
      for (const id of Object.keys(eq)) {
        const a = pr[id] as Shares;
        const b = eq[id] as Shares;
        const s = {} as Shares;
        for (const k of POWERTRAINS) s[k] = a[k] + p.lambda * (b[k] - a[k]);
        cells[id] = s;
      }
    }
    prev = cells;
    out.push({ cells, eq, ratios });
  }
  return out;
}

export function ratioPath(
  inp: Inputs,
  m: Market,
  from: number,
  to: number,
  diff: readonly LeverChange[],
): { path: RatioPath; tco: Record<string, CellTco>[] } {
  const path: RatioPath = [];
  const tcos: Record<string, CellTco>[] = [];
  for (let y = from; y <= to; y++) {
    const ratios: Record<string, Record<Powertrain, number | null>> = {};
    const tcoBy: Record<string, CellTco> = {};
    for (const c of CELLS) {
      const id = cellId(c);
      tcoBy[id] = cellTco(inp, diff, { market: m, year: y, cls: c.cls, buyer: c.buyer });
      ratios[id] = effectiveRatios(tcoBy[id], c.buyer, 0);
    }
    const h = leverValue(diff, "no-home-hurdle", { market: m, year: y }, Number.NaN);
    const zevYear = leverValue(diff, "zero-emission-year", { market: m, year: y }, 2035);
    path.push({ year: y, zev: y >= zevYear, hurdleOverride: Number.isNaN(h) ? null : h, ratios });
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
  const co2 = (cls: VehicleClass, k: Powertrain) => inp.vehicles[cls][k]?.co2.value ?? 0;
  const { path, tco } = ratioPath(inp, m, o.from, o.to, o.diff);
  const sim = simulateCells(path, o.params, o.groupSizes, w, m, observedShares(inp, m, o.from));
  return sim.map((step, i) => {
    const y = o.from + i;
    const cells = step.cells;
    const shares = weighted(cells, w);
    const growth = leverValue(o.diff, "market-growth", { market: m, year: y }, mk.cagr.value);
    const total =
      y <= 2025
        ? (inp.registrations[m][String(y)]?.total ?? 0)
        : mk.registrations2025.value * (1 + growth) ** (y - 2025);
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
      for (const k of POWERTRAINS) co2Sum += s[k] * co2(cls, k);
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
  for (let y = 2018; y <= 2025; y++) {
    const s = observedShares(inp, m, y);
    const tot = inp.registrations[m][String(y)]?.total ?? 0;
    out[y] = { ICE: s.ICE * tot, FHEV: s.FHEV * tot, PHEV: s.PHEV * tot, BEV: s.BEV * tot };
  }
  for (const r of forecast) if (r.year > 2025) out[r.year] = r.volumes;
  return out;
}

export const cellKey = cellId;
