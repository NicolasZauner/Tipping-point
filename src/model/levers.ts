// The lever catalogue: every knob a scenario, the copilot (A1) or goal seek may turn. A lever's
// neutral value leaves the base case unchanged. A scenario is a list of changes, each with a scope
// (market, class, powertrain, buyer type; omitted = all) and a year range; the last matching
// change wins, so a narrower change listed later overrides a broad one.

import type {
  BuyerType,
  LeverChange,
  LeverGroup,
  LeverScope,
  Market,
  Powertrain,
  VehicleClass,
} from "../domain/types";

export const LEVER_IDS = [
  "vehicle-price",
  "grant-scale",
  "grant-extra",
  "registration-tax-scale",
  "annual-tax-scale",
  "bik-scale",
  "fuel-price",
  "electricity-price",
  "public-charging-price",
  "ets2-price",
  "residual-shift",
  "no-home-hurdle",
  "market-growth",
  "zero-emission-year",
  "co2-pressure",
] as const;
export type LeverKey = (typeof LEVER_IDS)[number];

export type LeverDef = {
  id: LeverKey;
  group: LeverGroup;
  unit: string;
  neutral: number;
  min: number;
  max: number;
  scopable: readonly (keyof LeverScope)[];
  /** True when raising the lever moves the BEV share one way only (goal seek needs this). */
  monotone: boolean;
  /** "factor" multiplies the base value; "add" adds to it; "set" replaces the parameter. */
  kind: "factor" | "add" | "set";
};

const all: (keyof LeverScope)[] = ["market", "vehicleClass", "powertrain", "buyerType"];

export const LEVERS: Record<LeverKey, LeverDef> = {
  "vehicle-price": {
    id: "vehicle-price",
    group: "vehicle-prices",
    unit: "× net list price",
    neutral: 1,
    min: 0.5,
    max: 1.6,
    scopable: ["market", "vehicleClass", "powertrain"],
    monotone: true,
    kind: "factor",
  },
  "grant-scale": {
    id: "grant-scale",
    group: "grants",
    unit: "× curated grants",
    neutral: 1,
    min: 0,
    max: 3,
    scopable: ["market", "powertrain"],
    monotone: true,
    kind: "factor",
  },
  "grant-extra": {
    id: "grant-extra",
    group: "grants",
    unit: "EUR per car (real 2025)",
    neutral: 0,
    min: 0,
    max: 15_000,
    scopable: all,
    monotone: true,
    kind: "add",
  },
  "registration-tax-scale": {
    id: "registration-tax-scale",
    group: "taxes",
    unit: "× registration tax",
    neutral: 1,
    min: 0,
    max: 3,
    scopable: ["market", "vehicleClass", "powertrain"],
    monotone: true,
    kind: "factor",
  },
  "annual-tax-scale": {
    id: "annual-tax-scale",
    group: "taxes",
    unit: "× annual tax",
    neutral: 1,
    min: 0,
    max: 3,
    scopable: ["market", "vehicleClass", "powertrain"],
    monotone: true,
    kind: "factor",
  },
  "bik-scale": {
    id: "bik-scale",
    group: "taxes",
    unit: "× company-car benefit in kind",
    neutral: 1,
    min: 0,
    max: 3,
    scopable: ["market", "powertrain"],
    monotone: true,
    kind: "factor",
  },
  "fuel-price": {
    id: "fuel-price",
    group: "energy-prices",
    unit: "× 2025 fuel price",
    neutral: 1,
    min: 0.5,
    max: 2,
    scopable: ["market"],
    monotone: true,
    kind: "factor",
  },
  "electricity-price": {
    id: "electricity-price",
    group: "energy-prices",
    unit: "× 2025 home electricity price",
    neutral: 1,
    min: 0.5,
    max: 2,
    scopable: ["market"],
    monotone: true,
    kind: "factor",
  },
  "public-charging-price": {
    id: "public-charging-price",
    group: "energy-prices",
    unit: "× 2025 public charging price",
    neutral: 1,
    min: 0.5,
    max: 2,
    scopable: ["market"],
    monotone: true,
    kind: "factor",
  },
  "ets2-price": {
    id: "ets2-price",
    group: "energy-prices",
    unit: "EUR per t CO2 (real 2025)",
    neutral: Number.NaN,
    min: 0,
    max: 300,
    scopable: [],
    monotone: true,
    kind: "set",
  },
  "residual-shift": {
    id: "residual-shift",
    group: "residual-values",
    unit: "points of list price",
    neutral: 0,
    min: -0.2,
    max: 0.2,
    scopable: ["market", "powertrain", "buyerType"],
    monotone: true,
    kind: "add",
  },
  "no-home-hurdle": {
    id: "no-home-hurdle",
    group: "behaviour",
    unit: "added to the BEV ratio without home charging",
    neutral: Number.NaN,
    min: 0,
    max: 0.5,
    scopable: ["market"],
    monotone: true,
    kind: "set",
  },
  "zero-emission-year": {
    id: "zero-emission-year",
    group: "taxes",
    unit: "first year only zero-emission cars are registered (2051 = never)",
    neutral: Number.NaN,
    min: 2035,
    max: 2051,
    scopable: [],
    monotone: false,
    kind: "set",
  },
  "co2-pressure": {
    id: "co2-pressure",
    group: "taxes",
    unit: "× carmakers' CO2 compliance pricing (model spec 4, M23)",
    neutral: 1,
    min: 0,
    max: 2,
    scopable: [],
    monotone: true,
    kind: "factor",
  },
  "market-growth": {
    id: "market-growth",
    group: "behaviour",
    unit: "CAGR from 2025",
    neutral: Number.NaN,
    min: -0.05,
    max: 0.05,
    scopable: ["market"],
    monotone: false,
    kind: "set",
  },
};

export type Where = {
  market: Market;
  year: number;
  vehicleClass?: VehicleClass;
  powertrain?: Powertrain;
  buyerType?: BuyerType;
};

function matches(scope: LeverScope, w: Where): boolean {
  return (
    (scope.market === undefined || scope.market === w.market) &&
    (scope.vehicleClass === undefined || scope.vehicleClass === w.vehicleClass) &&
    (scope.powertrain === undefined || scope.powertrain === w.powertrain) &&
    (scope.buyerType === undefined || scope.buyerType === w.buyerType)
  );
}

/**
 * The lever's value at a place and year: the last matching change, else `fallback` (for "set"
 * levers, the base parameter) or the lever's neutral value.
 */
export function leverValue(
  diff: readonly LeverChange[],
  id: LeverKey,
  w: Where,
  fallback?: number,
): number {
  let v = fallback ?? LEVERS[id].neutral;
  for (const c of diff) {
    if ((c.lever as string) !== id) continue;
    if (w.year < c.years[0] || w.year > c.years[1]) continue;
    if (matches(c.scope, w)) v = c.to;
  }
  return v;
}

/** Code check for AI-drafted or typed changes (ai-contracts A1): lever known, scope allowed,
 * value inside its limits, years in the forecast window. Returns the reasons it fails. */
export function checkChange(c: LeverChange): string[] {
  const def = LEVERS[c.lever as LeverKey];
  if (!def) return [`unknown lever "${c.lever}"`];
  const out: string[] = [];
  for (const k of Object.keys(c.scope) as (keyof LeverScope)[])
    if (c.scope[k] !== undefined && !def.scopable.includes(k))
      out.push(`${def.id} can't be scoped by ${k}`);
  if (!(c.to >= def.min && c.to <= def.max))
    out.push(`${def.id} must be between ${def.min} and ${def.max}, got ${c.to}`);
  if (!(c.years[0] <= c.years[1] && c.years[0] >= 2026 && c.years[1] <= 2040))
    out.push("years must lie within 2026 to 2040");
  return out;
}
