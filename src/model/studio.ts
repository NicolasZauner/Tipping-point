// Scenario studio and tipping-point view (plan, "Screens"; TP P14, built on day 5).
//
// attribution(): how much of a scenario's change in one market's BEV share each lever change
// brings, by Shapley value over the changes (exact up to MAX_EXACT changes; with more, each
// change's leave-one-out effect, scaled to the total, and labelled as such). The six markets' CO2
// pool is held at the base scenario's path while changes are switched on and off, so a run is one
// market, not six (the pool moves a market's result by a fraction of a point; model spec 4).
//
// tippingPath(): for one market, class and buyer type, the BEV cost ratio buyers face each year
// and where each adopter group sits, for the bell-curve view. Pure.

import type { Inputs } from "../data/inputs";
import {
  ADOPTER_GROUPS,
  type AdopterGroup,
  type BuyerType,
  type LeverChange,
  type Market,
  type Powertrain,
  type VehicleClass,
} from "../domain/types";
import { groupShares, type Shares } from "./choice";
import { groupSizesFor } from "./groups";
import {
  OBSERVED_TO,
  choiceParams,
  pooledCo2Path,
  runMarket,
  thresholds,
  type Params,
} from "./market";
import { CALIBRATED } from "./scenarios";

export const MAX_EXACT = 6;

export type Attribution = {
  market: Market;
  year: number;
  /** BEV share with the starting scenario only, and with every change on. */
  before: number;
  after: number;
  /** One entry per change, in the order given; parts sum to after − before. */
  parts: { index: number; points: number }[];
  method: "shapley" | "leave-one-out";
};

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

export function attribution(
  inp: Inputs,
  m: Market,
  year: number,
  start: readonly LeverChange[],
  changes: readonly LeverChange[],
  params: Params = CALIBRATED,
): Attribution {
  const pooledCo2 = pooledCo2Path(inp, start, params, groupSizesFor, Math.max(year, 2027));
  const memo = new Map<number, number>();
  const bev = (mask: number) => {
    const hit = memo.get(mask);
    if (hit !== undefined) return hit;
    const diff = [...start, ...changes.filter((_, i) => mask & (1 << i))];
    const r = runMarket(inp, m, {
      from: OBSERVED_TO,
      to: year,
      params,
      diff,
      groupSizes: groupSizesFor(m),
      pooledCo2,
    });
    const v = r.find((x) => x.year === year)?.shares.BEV ?? 0;
    memo.set(mask, v);
    return v;
  };
  const n = changes.length;
  const all = (1 << n) - 1;
  const before = bev(0);
  const after = bev(all);
  if (n === 0) return { market: m, year, before, after, parts: [], method: "shapley" };
  if (n <= MAX_EXACT) {
    const parts = changes.map((_, i) => {
      let phi = 0;
      for (let mask = 0; mask <= all; mask++) {
        if (mask & (1 << i)) continue;
        let size = 0;
        for (let b = mask; b; b &= b - 1) size++;
        const w = (factorial(size) * factorial(n - size - 1)) / factorial(n);
        phi += w * (bev(mask | (1 << i)) - bev(mask));
      }
      return { index: i, points: phi };
    });
    return { market: m, year, before, after, parts, method: "shapley" };
  }
  const raw = changes.map((_, i) => after - bev(all & ~(1 << i)));
  const sum = raw.reduce((a, b) => a + b, 0);
  const scale = Math.abs(sum) > 1e-12 ? (after - before) / sum : 0;
  return {
    market: m,
    year,
    before,
    after,
    parts: raw.map((v, index) => ({ index, points: v * scale })),
    method: "leave-one-out",
  };
}

// ---- tipping-point view -----------------------------------------------------------------------

export type TippingGroup = {
  group: AdopterGroup;
  /** Share of the cell's buyers in this group. */
  size: number;
  /** Centre of the group's tolerance: the BEV-to-petrol cost ratio its typical buyer accepts. */
  centre: number;
  /** What the group buys this year under the full choice rule (all four powertrains). */
  shares: Shares;
};

export type TippingYear = {
  year: number;
  /** Effective cost ratios to petrol this year (hurdle and compliance pricing included). */
  ratios: Record<Powertrain, number | null>;
  /** Where the line sits on the tolerance axis: a buyer prefers the BEV to the petrol car when
   * their tolerance exceeds the BEV ratio less the BEV's appeal (model spec 3). */
  line: number;
  groups: TippingGroup[];
  /** The cell's equilibrium split and what the model has it selling (sales follow with a lag). */
  equilibrium: Shares;
  sales: Shares;
};

export type TippingPath = {
  market: Market;
  cls: VehicleClass;
  buyer: BuyerType;
  /** Spread of tolerance within every group. */
  sigma: number;
  /** BEV appeal in this market: the line sits at ratio − appeal. */
  bevAppeal: number;
  years: TippingYear[];
};

export function tippingPath(
  inp: Inputs,
  m: Market,
  cls: VehicleClass,
  buyer: BuyerType,
  diff: readonly LeverChange[] = [],
  params: Params = CALIBRATED,
  to = 2040,
): TippingPath {
  const sizes = groupSizesFor(m);
  const pooledCo2 = pooledCo2Path(inp, diff, params, groupSizesFor, to);
  const run = runMarket(inp, m, {
    from: 2018,
    to,
    params,
    diff,
    groupSizes: sizes,
    pooledCo2,
  });
  const id = `${cls}/${buyer}`;
  const mu = thresholds(params);
  const choice = choiceParams(params, m);
  const bevAppeal = choice.appeal.BEV;
  const years = run.flatMap((r): TippingYear[] => {
    const ratios = r.ratios[id];
    const sales = r.cells[id];
    const eq = r.equilibrium[id];
    if (!ratios || !sales || !eq || ratios.BEV === null) return [];
    const groups = ADOPTER_GROUPS.map((g) => ({
      group: g,
      size: sizes[g],
      centre: mu[g] + params.gamma[m],
      shares: groupShares(ratios, mu[g] + params.gamma[m], params.sigma, choice),
    }));
    return [{ year: r.year, ratios, line: ratios.BEV - bevAppeal, groups, equilibrium: eq, sales }];
  });
  return { market: m, cls, buyer, sigma: params.sigma, bevAppeal, years };
}
