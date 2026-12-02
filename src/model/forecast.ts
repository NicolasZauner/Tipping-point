// The one call the UI makes (plan, "Architecture"): a whole forecast for one scenario, every
// market, history and forecast on one timeline. Pure; the worker runs it off the main thread.

import type { Inputs } from "../data/inputs";
import {
  BUYER_TYPES,
  MARKETS,
  POWERTRAINS,
  type BuyerType,
  type LeverChange,
  type Market,
  type Powertrain,
} from "../domain/types";
import type { Shares } from "./choice";
import { groupSizesFor } from "./groups";
import {
  OBSERVED_TO,
  observedCo2,
  observedRow,
  observedShares,
  pooledCo2Path,
  ratioPath,
  registrationsPath,
  runMarket,
  runStock,
  type Params,
} from "./market";
import { CALIBRATED, SCENARIOS } from "./scenarios";

export const FORECAST_SCENARIOS = ["base", "S2", "S3", "S4", "S5", "S6"] as const;
export type ForecastScenario = (typeof FORECAST_SCENARIOS)[number];
/** A saved scenario, or "custom": the scenario studio's (or the copilot's) own lever list. */
export type ScenarioKey = ForecastScenario | "custom";

export type MarketYear = {
  year: number;
  /** 2018 to 2026 are registrations as observed (mild hybrids counted as ICE; 2026 is ACEA's
   * January to October, provisional). */
  observed: boolean;
  shares: Shares;
  volumes: Shares;
  total: number;
  /** Average WLTP CO2 of new cars, g/km. */
  fleetCo2: number;
};

export type StockPoint = {
  year: number;
  total: number;
  shares: Shares;
  /** Public charging power AFIR asks for, kW. */
  afirKw: number;
};

export type MarketForecast = {
  market: Market;
  years: MarketYear[];
  stock: StockPoint[];
  /** First year from which a medium BEV keeps costing no more than its petrol twin over the
   * holding period (sustained parity; a grant-driven dip below 1 that later reverses doesn't
   * count). Null if it never stays there by 2040. */
  parityYear: Record<BuyerType, number | null>;
  /** Effective BEV-to-ICE cost ratio, medium class, by buyer type and year (2018 to 2040). */
  bevRatio: Record<BuyerType, { year: number; ratio: number }[]>;
};

export type Forecast = { scenario: ScenarioKey; markets: Record<Market, MarketForecast> };

export const FROM_YEAR = 2018;
export const TO_YEAR = 2040;
const zero = (): Shares => ({ ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 });
const sum = (s: Shares) => POWERTRAINS.reduce((a, k) => a + s[k], 0);

export function scenarioDiff(inp: Inputs, scenario: ForecastScenario): LeverChange[] {
  const def = SCENARIOS.find((s) => s.id === scenario);
  if (!def) throw new Error(`unknown scenario ${scenario}`);
  return def.diff(inp);
}

export function marketForecast(
  inp: Inputs,
  m: Market,
  diff: readonly LeverChange[],
  params: Params = CALIBRATED,
  pooled: Readonly<Record<number, number>> = pooledCo2Path(
    inp,
    diff,
    params,
    groupSizesFor,
    TO_YEAR,
  ),
): MarketForecast {
  const run = runMarket(inp, m, {
    from: OBSERVED_TO,
    to: TO_YEAR,
    params,
    diff,
    groupSizes: groupSizesFor(m),
    pooledCo2: pooled,
  });
  const years: MarketYear[] = [];
  for (let y = FROM_YEAR; y < OBSERVED_TO; y++) {
    const shares = observedShares(inp, m, y);
    const total = observedRow(inp, m, y)?.total ?? 0;
    const volumes = zero();
    for (const k of POWERTRAINS) volumes[k] = shares[k] * total;
    years.push({
      year: y,
      observed: true,
      shares,
      volumes,
      total,
      fleetCo2: observedCo2(inp, m, shares, y),
    });
  }
  for (const r of run)
    years.push({
      year: r.year,
      observed: r.year <= OBSERVED_TO,
      shares: r.shares,
      volumes: r.volumes,
      total: r.total,
      fleetCo2: r.fleetCo2,
    });

  const stock = runStock(inp, m, registrationsPath(inp, m, run), TO_YEAR).map((s) => {
    const shares = zero();
    for (const k of POWERTRAINS) shares[k] = s.total > 0 ? s.stock[k] / s.total : 0;
    return { year: s.year, total: s.total, shares, afirKw: s.afirKw };
  });

  const { path } = ratioPath(inp, m, FROM_YEAR, TO_YEAR, diff, pooled);
  const bevRatio = {} as MarketForecast["bevRatio"];
  const parityYear = {} as MarketForecast["parityYear"];
  for (const b of BUYER_TYPES) {
    bevRatio[b] = [];
    for (const step of path) {
      const r = step.ratios[`medium/${b}`]?.BEV;
      if (r !== null && r !== undefined) bevRatio[b].push({ year: step.year, ratio: r });
    }
    let since: number | null = null;
    for (const p of bevRatio[b]) since = p.ratio <= 1 ? (since ?? p.year) : null;
    parityYear[b] = since;
  }
  return { market: m, years, stock, parityYear, bevRatio };
}

/** The forecast for one scenario in every market. Scenarios scoped to one market (S2) leave the
 * others at the base, because their lever changes don't reach them. */
export function forecast(
  inp: Inputs,
  scenario: ForecastScenario,
  params: Params = CALIBRATED,
): Forecast {
  return forecastFromDiff(inp, scenarioDiff(inp, scenario), scenario, params);
}

/** A forecast for any lever list: the studio's and the copilot's scenarios. */
export function forecastFromDiff(
  inp: Inputs,
  diff: readonly LeverChange[],
  scenario: ScenarioKey = "custom",
  params: Params = CALIBRATED,
): Forecast {
  const markets = {} as Record<Market, MarketForecast>;
  const pooled = pooledCo2Path(inp, diff, params, groupSizesFor, TO_YEAR);
  for (const m of MARKETS) markets[m] = marketForecast(inp, m, diff, params, pooled);
  return { scenario, markets };
}

/** Plug-in share (BEV + PHEV) of a split. */
export const pluginShare = (s: Shares) => s.BEV + s.PHEV;
export const shareOf = (s: Shares, k: Powertrain) => (sum(s) > 0 ? s[k] / sum(s) : 0);
