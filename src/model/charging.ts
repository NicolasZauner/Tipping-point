// Charging-density index for the market-specific BEV preference (model spec section 3, added
// 1 Dec 2026). One fitted coefficient times the log of public charging points per 1,000 cars in
// use at the end of 2023 (ACEA), centred on the six-market mean. A covariate with one parameter
// instead of six free constants: it says why markets differ and doesn't overfit.

import { loadInputs } from "../data/inputs";
import { MARKETS, type Market } from "../domain/types";

function build(): Record<Market, number> {
  const inp = loadInputs();
  const raw = MARKETS.map((m) => {
    const mk = inp.markets[m];
    return Math.log((mk.publicChargingPoints2023.value / mk.fleet2023.value) * 1000);
  });
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  return Object.fromEntries(MARKETS.map((m, i) => [m, (raw[i] ?? mean) - mean])) as Record<
    Market,
    number
  >;
}

/** Centred log charging density per market (0 = six-market average). */
export const CHARGING_INDEX: Record<Market, number> = build();
