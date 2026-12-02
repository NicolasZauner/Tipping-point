// The six scenarios (plan, "Scenarios"), goal seek and the one-at-a-time sensitivity that
// replaces the Shapley attribution in this build (model spec section 8; cut agreed 1 Dec 2026).

import type { Inputs } from "../data/inputs";
import calibration from "../data/generated/calibration.json";
import {
  MARKETS,
  type LeverChange,
  type LeverId,
  type LeverScope,
  type Market,
  type Year,
} from "../domain/types";
import { backtestForecast } from "./calibrate";
import { groupSizesFor } from "./groups";
import { LEVERS, type LeverKey } from "./levers";
import {
  OBSERVED_TO,
  PRIOR,
  pooledCo2Path,
  runMarket,
  type Params,
  type YearResult,
} from "./market";

type CalibrationFile = { params?: Params; backtest?: { params?: Record<string, Params> } };
const cal = calibration as unknown as CalibrationFile;
/** Parameters fitted on 2018-2026 (scripts/calibrate.ts); the prior if the file has none. */
export const CALIBRATED: Params = { ...PRIOR, ...cal.params };
/** Parameters fitted on data to 2023 only, for the bonus-cliff hindcast. */
export const FITTED_TO_2023: Params = { ...CALIBRATED, ...cal.backtest?.params?.["2023"] };

export const change = (
  lever: LeverKey,
  to: number,
  scope: LeverScope,
  years: [number, number],
): LeverChange => ({
  lever: lever as LeverId,
  scope,
  from: Number.isNaN(LEVERS[lever].neutral) ? to : LEVERS[lever].neutral,
  to,
  years: years as unknown as readonly [Year, Year],
});

export type ScenarioDef = {
  id: "base" | "S1" | "S2" | "S3" | "S4" | "S5" | "S6";
  markets: readonly Market[];
  /** "forecast" runs 2026-2040; "hindcast" fits to 2023 and predicts 2024-2025 (S1). */
  kind: "forecast" | "hindcast";
  diff: (inp: Inputs) => LeverChange[];
};

const privateBuyers = ["private-home", "private-no-home"] as const;

export const SCENARIOS: ScenarioDef[] = [
  { id: "base", markets: MARKETS, kind: "forecast", diff: () => [] },
  // S1 Bonus cliff: Germany, fitted on data to 2023, then the bonus ends on 17 Dec 2023.
  { id: "S1", markets: ["DE"], kind: "hindcast", diff: () => [] },
  // S2 Plan Auto+ kept to 2030: €4,000 for private BEV buyers under the €45,000 net price cap
  // (small, medium and large classes; premium cars are mostly above the cap). The bonus runs to
  // the end of 2031 so 2030, the year we read, holds no rush before the deadline (Nico, 1 Dec).
  {
    id: "S2",
    markets: ["ES"],
    kind: "forecast",
    diff: () =>
      (["small", "medium", "large"] as const).flatMap((c) =>
        privateBuyers.map((b) =>
          change(
            "grant-extra",
            4_000,
            { market: "ES", powertrain: "BEV", vehicleClass: c, buyerType: b },
            [2027, 2031],
          ),
        ),
      ),
  },
  // S3 Company push: the proposed EU corporate-fleet rules from 2030, modelled as a €5,000 cost
  // advantage for company BEVs in all six markets (proxy; the rule's design isn't final).
  {
    id: "S3",
    markets: MARKETS,
    kind: "forecast",
    diff: () => [
      change("grant-extra", 5_000, { powertrain: "BEV", buyerType: "company" }, [2030, 2040]),
    ],
  },
  // S4 China price war: BEV net prices 15% lower from 2027 in the small and medium classes.
  {
    id: "S4",
    markets: MARKETS,
    kind: "forecast",
    diff: () =>
      (["small", "medium"] as const).map((c) =>
        change("vehicle-price", 0.85, { powertrain: "BEV", vehicleClass: c }, [2027, 2040]),
      ),
  },
  // S5 Automotive Package (Commission proposal, Dec 2025; not law): the 90% target keeps
  // non-BEVs on sale after 2035, and 2030-2032 averaging plus banking lets carmakers price less
  // hard for compliance (compliance pricing at 60% of current law from 2030, M23).
  {
    id: "S5",
    markets: MARKETS,
    kind: "forecast",
    diff: () => [
      change("zero-emission-year", 2051, {}, [2026, 2040]),
      change("co2-pressure", 0.6, {}, [2030, 2040]),
    ],
  },
  // S6 The Middle East conflict persists: fuel stays at its 2026 level through 2030 instead of
  // fading (the base lets the 2026 premium halve every two years, M15). One change per year,
  // since the gap to the fading base grows each year.
  {
    id: "S6",
    markets: MARKETS,
    kind: "forecast",
    diff: (inp) =>
      MARKETS.flatMap((m) => {
        const f = inp.energy[m].petrol;
        const premium =
          f.ytd2026Nominal / 1.02 / (f.history["2025"]?.value ?? f.ytd2026Nominal) - 1;
        const half = inp.common.fuelShockHalfLife.value;
        return [2027, 2028, 2029, 2030].map((y) => {
          const factor = (1 + premium) / (1 + premium * 0.5 ** ((y - 2026) / half));
          return change("fuel-price", Math.round(factor * 1000) / 1000, { market: m }, [y, y]);
        });
      }),
  },
];

export type ScenarioRun = Record<Market, YearResult[]>;

export function runScenario(
  inp: Inputs,
  id: ScenarioDef["id"],
  params: Params = CALIBRATED,
  extra: readonly LeverChange[] = [],
  to = 2040,
): Partial<ScenarioRun> {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`unknown scenario ${id}`);
  if (s.kind === "hindcast") throw new Error("S1 is a hindcast; read it from the backtest");
  const diff = [...s.diff(inp), ...extra];
  const pooledCo2 = pooledCo2Path(inp, diff, params, groupSizesFor, to);
  const out: Partial<ScenarioRun> = {};
  for (const m of s.markets)
    out[m] = runMarket(inp, m, {
      from: OBSERVED_TO,
      to,
      params,
      diff,
      groupSizes: groupSizesFor(m),
      pooledCo2,
    });
  return out;
}

/** S1: Germany's BEV share in 2024 and 2025 as the model predicts it from 2023, knowing only
 * the policy (the Umweltbonus ends on 17 Dec 2023), against what happened. */
export function bonusCliff(inp: Inputs, params: Params = FITTED_TO_2023) {
  return backtestForecast(inp, "DE", groupSizesFor("DE"), params, 2023, 2)
    .filter((r) => r.key === "BEV")
    .map((r) => ({ year: r.year, actual: r.actual, predicted: r.model, naiveLast: r.naiveLast }));
}

// ---- goal seek ------------------------------------------------------------------------------

export type GoalSeek =
  | { status: "ok"; value: number; result: number; steps: number }
  | { status: "unreachable"; atMin: number; atMax: number }
  | { status: "not-monotone"; samples: { x: number; y: number }[] };

/** Bisection on one lever between its limits until the result is within `tol` of the target
 * (model spec section 8). Refuses levers that don't move the result one way. */
export function goalSeek(
  evaluate: (x: number) => number,
  lo: number,
  hi: number,
  target: number,
  tol = 0.0005,
  maxSteps = 60,
): GoalSeek {
  const samples = Array.from({ length: 11 }, (_, i) => {
    const x = lo + ((hi - lo) * i) / 10;
    return { x, y: evaluate(x) };
  });
  const diffs = samples.slice(1).map((s, i) => s.y - (samples[i] as { y: number }).y);
  const up = diffs.every((d) => d >= -1e-12);
  const down = diffs.every((d) => d <= 1e-12);
  if (!up && !down) return { status: "not-monotone", samples };
  const yLo = (samples[0] as { y: number }).y;
  const yHi = (samples[10] as { y: number }).y;
  if (target < Math.min(yLo, yHi) - tol || target > Math.max(yLo, yHi) + tol)
    return { status: "unreachable", atMin: yLo, atMax: yHi };
  let a = lo;
  let b = hi;
  for (let step = 1; step <= maxSteps; step++) {
    const mid = (a + b) / 2;
    const y = evaluate(mid);
    if (Math.abs(y - target) <= tol) return { status: "ok", value: mid, result: y, steps: step };
    if (y < target === up) a = mid;
    else b = mid;
  }
  const mid = (a + b) / 2;
  return { status: "ok", value: mid, result: evaluate(mid), steps: maxSteps };
}

/** S2's question: what private BEV bonus (small to large classes, from 2027) gets Spain's BEV
 * share to `target` in `year`? The bonus runs a year past `year`, so the answer isn't inflated by
 * buyers rushing before the deadline. Bisection on the grant-extra lever between €0 and its €15,000 cap. */
export function seekSpainBonus(
  inp: Inputs,
  target: number,
  year = 2030,
  params: Params = CALIBRATED,
): GoalSeek {
  const diffFor = (eur: number) =>
    (["small", "medium", "large"] as const).flatMap((c) =>
      privateBuyers.map((b) =>
        change(
          "grant-extra",
          eur,
          { market: "ES", powertrain: "BEV", vehicleClass: c, buyerType: b },
          [2027, year + 1],
        ),
      ),
    );
  // Spain is a sixth of the pool: its bonus barely moves pooled CO2, so the base path is held.
  const pooledCo2 = pooledCo2Path(inp, [], params, groupSizesFor, year);
  const bev = (eur: number) => {
    const r = runMarket(inp, "ES", {
      from: OBSERVED_TO,
      to: year,
      params,
      diff: diffFor(eur),
      groupSizes: groupSizesFor("ES"),
      pooledCo2,
    });
    return (r.at(-1) as YearResult).shares.BEV;
  };
  return goalSeek(bev, LEVERS["grant-extra"].min, LEVERS["grant-extra"].max, target);
}

// ---- one-at-a-time sensitivity ----------------------------------------------------------------

export type Swing = {
  id: string;
  lever: LeverKey;
  low: number;
  high: number;
  atLow: number;
  atHigh: number;
  swing: number;
};

export const SENSITIVITY: {
  id: string;
  lever: LeverKey;
  low: number;
  high: number;
  scope: LeverScope;
}[] = [
  { id: "bev-price", lever: "vehicle-price", low: 0.85, high: 1.15, scope: { powertrain: "BEV" } },
  { id: "fuel-price", lever: "fuel-price", low: 0.75, high: 1.25, scope: {} },
  { id: "electricity-price", lever: "electricity-price", low: 0.75, high: 1.25, scope: {} },
  { id: "public-charging", lever: "public-charging-price", low: 0.75, high: 1.25, scope: {} },
  {
    id: "bev-residual",
    lever: "residual-shift",
    low: -0.1,
    high: 0.1,
    scope: { powertrain: "BEV" },
  },
  { id: "bev-grant", lever: "grant-extra", low: 0, high: 3_000, scope: { powertrain: "BEV" } },
  { id: "company-bik-bev", lever: "bik-scale", low: 0, high: 2, scope: { powertrain: "BEV" } },
  { id: "ets2-price", lever: "ets2-price", low: 30, high: 80, scope: {} },
];

/** Change in BEV share in `year` when one lever moves to its low and high value, all else base;
 * sorted by swing, ties by id. */
export function sensitivity(
  inp: Inputs,
  m: Market,
  year: number,
  params: Params = CALIBRATED,
): Swing[] {
  // One market's lever held against the base pooled CO2 (a one-market change moves the pool a
  // little; the swing is that market's own response).
  const pooledCo2 = pooledCo2Path(inp, [], params, groupSizesFor, year);
  const at = (diff: LeverChange[]) => {
    const r = runMarket(inp, m, {
      from: OBSERVED_TO,
      to: year,
      params,
      diff,
      groupSizes: groupSizesFor(m),
      pooledCo2,
    });
    return (r.at(-1) as YearResult).shares.BEV;
  };
  const out = SENSITIVITY.map((s) => {
    const scope = { ...s.scope, market: m };
    const allowed = Object.fromEntries(
      Object.entries(scope).filter(([k]) =>
        LEVERS[s.lever].scopable.includes(k as keyof LeverScope),
      ),
    ) as LeverScope;
    const atLow = at([change(s.lever, s.low, allowed, [2026, 2040])]);
    const atHigh = at([change(s.lever, s.high, allowed, [2026, 2040])]);
    return {
      id: s.id,
      lever: s.lever,
      low: s.low,
      high: s.high,
      atLow,
      atHigh,
      swing: Math.abs(atHigh - atLow),
    };
  });
  return out.sort((a, b) => b.swing - a.swing || a.id.localeCompare(b.id));
}
