// Carmakers' CO2 compliance pricing (model spec section 4, added 2 Dec 2026, M23).
//
// A carmaker above its EU fleet target pays the excess-emissions premium (€95 per g/km per car,
// Regulation (EU) 2019/631 Art. 8). It therefore prices as if every g/km a car emits above the
// target cost a shadow price s, and every g/km below it earned s back: the price of powertrain k
// moves by s × (CO2_k − target). That cuts BEV prices and raises ICE prices; what matters for the
// choice is s, because the gap between any two powertrains is s × (CO2_a − CO2_b).
//
// s = ψ × premium (real) × pressure, where ψ ("compliance" in Params) is the share of the premium
// carmakers pass into prices (calibrated) and pressure ∈ [0, 1] grows with how far last year's
// new-car CO2 in the market sits above this year's target. Pure.

import type { Inputs } from "../data/inputs";
import type { Market, Powertrain, VehicleClass } from "../domain/types";

const v = (p: { value: number }) => p.value;

/** EU fleet target in force in a registration year, g/km WLTP (current law). */
export function co2Target(inp: Inputs, year: number): number {
  const t = inp.common.euCo2Target;
  if (year >= 2035) return v(t["2035"]);
  if (year >= 2030) return v(t["2030"]);
  if (year >= 2025) return v(t["2025"]);
  if (year >= 2020) return v(t["2020"]);
  return v(t["2019"]);
}

/** Official PHEV CO2 relative to the pre-2025 utility factor (Euro 6e-bis steps). */
export function phevUfFactor(inp: Inputs, year: number): number {
  const f = inp.common.co2Compliance.phevUfFactor;
  if (year >= 2028) return v(f["2028"]);
  if (year === 2027) return v(f["2027"]);
  if (year === 2026) return v(f["2026"]);
  if (year === 2025) return v(f["2025"]);
  return 1;
}

/** CO2 a car counts for in its maker's fleet, g/km WLTP; null when the class doesn't offer it. */
export function complianceCo2(
  inp: Inputs,
  cls: VehicleClass,
  pt: Powertrain,
  year: number,
): number | null {
  const veh = inp.vehicles[cls][pt];
  if (!veh) return null;
  return veh.co2.value * (pt === "PHEV" ? phevUfFactor(inp, year) : 1);
}

/** The €95 premium in real 2025 euros: HICP-deflated to 2025, then eroded by the inflation
 * assumption (the premium is fixed in nominal euros). */
export function realPremium(inp: Inputs, m: Market, year: number): number {
  const c = inp.common.co2Compliance;
  const nominal = v(c.excessPremium);
  if (year <= 2025) return nominal * (inp.deflators[m][String(year)] ?? 1);
  return nominal * (1 + v(c.inflation)) ** -(year - 2025);
}

/** Pressure in [0, 1]: zero at or below the target, one at `fullGap` g/km above it. */
export function pressure(lastCo2: number | null, target: number, fullGap: number): number {
  if (lastCo2 === null) return 0;
  return Math.min(1, Math.max(0, (lastCo2 - target) / fullGap));
}
