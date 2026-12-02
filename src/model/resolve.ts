// From curated inputs and a scenario to the TCO of every cell (market, year, class, buyer type,
// powertrain), and from there to effective ratios (model spec sections 1 and 2). Everything the
// model assumes beyond the passports is written next to the line that does it, and listed in
// docs/model-assumptions.md.

import type { Inputs } from "../data/inputs";
import type { BuyerType, LeverChange, Market, Powertrain, VehicleClass } from "../domain/types";
import { POWERTRAINS } from "../domain/types";
import { leverValue, type Where } from "./levers";
import { tco, type TcoBreakdown, type TcoInput } from "./tco";

type Pt = Powertrain;

/** Days since 1970-01-01 for a civil date (no Date object: the model is pure). */
function days(iso: string): number {
  const [y0, m, d] = iso.split("-").map(Number) as [number, number, number];
  const y = m <= 2 ? y0 - 1 : y0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Share of calendar year `y` covered by [start, end] (inclusive), day-weighted. */
export function yearOverlap(start: string, end: string, y: number): number {
  const a = Math.max(days(start), days(`${y}-01-01`));
  const b = Math.min(days(end), days(`${y}-12-31`));
  if (b < a) return 0;
  return (b - a + 1) / (days(`${y}-12-31`) - days(`${y}-01-01`) + 1);
}

const v = (p: { value: number }) => p.value;
const hist = (h: Record<string, { value: number }>, y: number) => {
  const p = h[String(Math.min(2025, Math.max(2018, y)))];
  if (!p) throw new Error(`missing history value for ${y}`);
  return p.value;
};

export type CellKey = { market: Market; year: number; cls: VehicleClass; buyer: BuyerType };

/** Net list price, real 2025 EUR, in registration year y (price trend, then the lever). */
export function netPrice(
  inp: Inputs,
  diff: readonly LeverChange[],
  k: CellKey,
  pt: Pt,
): number | null {
  const veh = inp.vehicles[k.cls][pt];
  if (!veh) return null;
  const trend = v(inp.priceTrend[pt]);
  // Assumption: the trend also runs backwards into 2018-2024 (BEVs were dearer then).
  const base = v(veh.netPrice) * (1 + trend) ** (k.year - 2025);
  return (
    base *
    leverValue(diff, "vehicle-price", {
      market: k.market,
      year: k.year,
      vehicleClass: k.cls,
      powertrain: pt,
    })
  );
}

function fuelPrice(
  inp: Inputs,
  diff: readonly LeverChange[],
  m: Market,
  yy: number,
  fuel: "petrol" | "diesel",
  net: boolean,
): number {
  const e = inp.energy[m];
  const c = inp.common;
  const vat = v(inp.markets[m].vat);
  let p: number;
  if (yy <= 2025) p = hist(e[fuel].history, yy);
  else if (yy === 2026) {
    // 2026 is observed: the year-to-date average, about 2% inflation taken out (assumption M15).
    p = (e[fuel].ytd2026Nominal / 1.02) * leverValue(diff, "fuel-price", { market: m, year: yy });
  } else {
    // Mixed expectations (M15, changed 1 Dec 2026): the 2026 premium over 2025 fades with a
    // half-life instead of vanishing in 2027.
    const p25 = hist(e[fuel].history, 2025);
    const premium = e[fuel].ytd2026Nominal / 1.02 / p25 - 1;
    const fade = 0.5 ** ((yy - 2026) / v(c.fuelShockHalfLife));
    p = p25 * (1 + premium * fade) * (1 + v(c.fuelPricePath)) ** (yy - 2025);
    p *= leverValue(diff, "fuel-price", { market: m, year: yy });
  }
  const ets = c.ets2;
  if (yy >= v(ets.startYear)) {
    // ETS2 replaces a national CO2 price already in the 2025 fuel price (Germany's BEHG).
    const perTonne =
      leverValue(diff, "ets2-price", { market: m, year: yy }, v(ets.pricePerTonne)) -
      v(inp.markets[m].nationalCo2PriceInFuel);
    const kg = v(fuel === "petrol" ? ets.petrolKgPerLitre : ets.dieselKgPerLitre);
    p += ((perTonne * kg) / 1000) * (1 + vat);
  }
  return net ? p / (1 + vat) : p;
}

function electricity(
  inp: Inputs,
  diff: readonly LeverChange[],
  m: Market,
  yy: number,
  buyer: BuyerType,
  net: boolean,
): number {
  const e = inp.energy[m];
  const c = inp.common;
  const vat = v(inp.markets[m].vat);
  const w: Where = { market: m, year: yy };
  const home =
    (yy <= 2025
      ? hist(e.homeElectricity.history, yy)
      : hist(e.homeElectricity.history, 2025) * (1 + v(c.electricityPricePath)) ** (yy - 2025)) *
    (yy > 2025 ? leverValue(diff, "electricity-price", w) : 1);
  // Assumption: before 2025 public prices moved with home prices.
  const pubScale =
    (yy <= 2025 ? hist(e.homeElectricity.history, yy) / hist(e.homeElectricity.history, 2025) : 1) *
    (yy > 2025 ? leverValue(diff, "public-charging-price", w) : 1);
  const mix = c.chargingMix[buyer];
  const price =
    v(mix.home) * home +
    v(mix.ac) * v(e.publicAC) * pubScale +
    v(mix.dc) * v(e.publicDC) * pubScale;
  return net ? price / (1 + vat) : price;
}

function dieselShare(inp: Inputs, m: Market, y: number): number {
  if (y <= 2025) {
    const r = inp.registrations[m][String(Math.max(2018, y))];
    if (!r) throw new Error(`no registrations ${m} ${y}`);
    return r.diesel / (r.petrol + r.diesel);
  }
  const c = inp.common;
  return v(inp.markets[m].dieselShareOfIce2025) * (1 + v(c.dieselShareTrend)) ** (y - 2025);
}

/** EUR per km in calendar year yy for a car registered in year y. */
export function energyPerKm(
  inp: Inputs,
  diff: readonly LeverChange[],
  k: CellKey,
  pt: Pt,
  yy: number,
): number {
  const veh = inp.vehicles[k.cls][pt];
  if (!veh) throw new Error("not offered");
  const c = inp.common;
  const net = k.buyer === "company";
  const up = 1 + v(c.realWorldUplift[pt]);
  const L = veh.litresPer100km ? (v(veh.litresPer100km) * up) / 100 : 0;
  const kwh = veh.kWhPer100km ? (v(veh.kWhPer100km) * up * (1 + v(c.chargingLoss))) / 100 : 0;
  switch (pt) {
    case "ICE": {
      const d = dieselShare(inp, k.market, k.year);
      const petrol = fuelPrice(inp, diff, k.market, yy, "petrol", net);
      const diesel = fuelPrice(inp, diff, k.market, yy, "diesel", net) * v(c.dieselLitresFactor);
      return L * ((1 - d) * petrol + d * diesel);
    }
    case "FHEV":
      return L * fuelPrice(inp, diff, k.market, yy, "petrol", net);
    case "BEV":
      return kwh * electricity(inp, diff, k.market, yy, k.buyer, net);
    case "PHEV": {
      const uf = v(c.phevUtilityFactor[k.buyer]);
      // PHEVs charge where their owners charge BEVs; without a home charger, publicly.
      return (
        uf * kwh * electricity(inp, diff, k.market, yy, k.buyer, net) +
        (1 - uf) * L * fuelPrice(inp, diff, k.market, yy, "petrol", net)
      );
    }
    default: {
      const never: never = pt;
      return never;
    }
  }
}

function taxTable(
  inp: Inputs,
  m: Market,
  kind: "registration" | "annual",
  yy: number,
  cls: VehicleClass,
  pt: Pt,
): number {
  // Assumption: 2025 rules apply back to 2018 except the dated changes handled below (doubt D14).
  const t = inp.taxes[m][kind][yy >= 2026 ? "2026" : "2025"];
  const x = t?.[cls][pt];
  if (x === null || x === undefined) throw new Error(`no ${kind} tax for ${m} ${cls} ${pt}`);
  return x;
}

function registrationTax(inp: Inputs, diff: readonly LeverChange[], k: CellKey, pt: Pt): number {
  let x = taxTable(inp, k.market, "registration", k.year, k.cls, pt);
  if (k.market === "NL" && pt === "BEV" && k.year <= 2024) x = 0; // BPM exemption for BEVs to 2024
  return (
    x *
    leverValue(diff, "registration-tax-scale", {
      market: k.market,
      year: k.year,
      vehicleClass: k.cls,
      powertrain: pt,
    })
  );
}

const NL_BEV_MRB: Record<number, number> = {
  2025: 0.25,
  2026: 0.7,
  2027: 0.7,
  2028: 0.7,
  2029: 0.75,
};

function annualTax(
  inp: Inputs,
  diff: readonly LeverChange[],
  k: CellKey,
  pt: Pt,
  yy: number,
  age: number,
): number {
  const m = k.market;
  let x: number;
  if (m === "NL" && pt === "BEV") {
    const full = taxTable(inp, m, "annual", 2026, k.cls, pt) / 0.7;
    x = full * (yy <= 2024 ? 0 : (NL_BEV_MRB[yy] ?? 1));
  } else if (m === "DE" && pt === "BEV") {
    // Exempt to 31 Dec 2035 for BEVs registered by 2030; about €100 a year after (assumption).
    x = k.year <= 2030 && yy <= 2035 ? 0 : 100;
  } else if (m === "IT" && pt === "BEV") {
    // Five years exempt, then 25% of the equivalent petrol car's bollo.
    x = age <= 5 ? 0 : 0.25 * taxTable(inp, m, "annual", yy, k.cls, "ICE");
  } else x = taxTable(inp, m, "annual", yy, k.cls, pt);
  return (
    x *
    leverValue(diff, "annual-tax-scale", {
      market: m,
      year: k.year,
      vehicleClass: k.cls,
      powertrain: pt,
    })
  );
}

function grant(
  inp: Inputs,
  diff: readonly LeverChange[],
  k: CellKey,
  pt: Pt,
  gross: number,
): number {
  const w: Where = {
    market: k.market,
    year: k.year,
    vehicleClass: k.cls,
    powertrain: pt,
    buyerType: k.buyer,
  };
  const extra = leverValue(diff, "grant-extra", w);
  if (pt !== "BEV" && pt !== "PHEV") return extra;
  let g = 0;
  for (const p of inp.grants) {
    if (p.market !== k.market || !buyerMatches(p.buyer, k.buyer)) continue;
    const amount = pt === "BEV" ? p.bev : p.phev;
    if (!amount || (p.priceCapGross !== null && gross > p.priceCapGross)) continue; // a price at the cap is eligible
    if (p.priceFloorGross !== null && gross <= p.priceFloorGross) continue; // upper tiers start above their floor
    const share = yearOverlap(p.start, p.end, k.year);
    // Nominal at the time; deflated with the registration year's factor (2026+ taken as 2025 euros).
    const defl = inp.deflators[k.market][String(Math.min(2025, k.year))] ?? 1;
    g += amount * share * p.reach * defl;
  }
  return g * leverValue(diff, "grant-scale", w) + extra;
}

const buyerMatches = (programme: "private" | "company", b: BuyerType) =>
  programme === "company" ? b === "company" : b !== "company";

/** One car's programme grant on a given day (cap and reach applied, before levers). */
function grantOnDay(
  inp: Inputs,
  k: CellKey,
  pt: "BEV" | "PHEV",
  gross: number,
  day: number,
): number {
  let g = 0;
  for (const p of inp.grants) {
    if (p.market !== k.market || !buyerMatches(p.buyer, k.buyer)) continue;
    if (day < days(p.start) || day > days(p.end)) continue;
    const amount = pt === "BEV" ? p.bev : p.phev;
    if (!amount || (p.priceCapGross !== null && gross > p.priceCapGross)) continue;
    if (p.priceFloorGross !== null && gross <= p.priceFloorGross) continue;
    g += amount * p.reach;
  }
  return g;
}

/** A grant cut buyers saw coming: on `day` (the last day of the higher grant) the grant for this
 * cell and powertrain falls by the share `cut` of its value. */
export type GrantCut = { powertrain: "BEV" | "PHEV"; day: number; cut: number };

/**
 * Announced grant cuts that fall in registration year `k.year` (model spec 4, pull-forward).
 * Two sources: programmes whose end was announced ahead (`endNotice`), and the scenario's own
 * grant levers dropping between this year and the next (a planner's scenario is known ahead by
 * construction). Surprise ends and budgets that ran out move nothing.
 */
export function grantCuts(inp: Inputs, diff: readonly LeverChange[], k: CellKey): GrantCut[] {
  const out: GrantCut[] = [];
  const yearEnd = days(`${k.year}-12-31`);
  for (const pt of ["BEV", "PHEV"] as const) {
    const net = netPrice(inp, diff, k, pt);
    if (net === null) continue;
    const gross = net * (1 + inp.markets[k.market].vat.value);
    const w = (y: number): Where => ({
      market: k.market,
      year: y,
      vehicleClass: k.cls,
      powertrain: pt,
      buyerType: k.buyer,
    });
    const total = (day: number, y: number) =>
      grantOnDay(inp, k, pt, gross, day) * leverValue(diff, "grant-scale", w(y)) +
      leverValue(diff, "grant-extra", w(y));
    const candidates = new Set<number>();
    for (const p of inp.grants) {
      if (p.market !== k.market || !buyerMatches(p.buyer, k.buyer) || p.endNotice !== "announced")
        continue;
      const d = days(p.end);
      if (d >= days(`${k.year}-01-01`) && d <= yearEnd) candidates.add(d);
    }
    const leversDrop =
      leverValue(diff, "grant-scale", w(k.year)) !==
        leverValue(diff, "grant-scale", w(k.year + 1)) ||
      leverValue(diff, "grant-extra", w(k.year)) !== leverValue(diff, "grant-extra", w(k.year + 1));
    if (leversDrop) candidates.add(yearEnd);
    for (const d of [...candidates].sort((a, b) => a - b)) {
      const before = total(d, k.year);
      const after = total(d + 1, d === yearEnd ? k.year + 1 : k.year);
      if (before > 0 && after < before)
        out.push({ powertrain: pt, day: d, cut: (before - after) / before });
    }
  }
  return out;
}

/** Day number of a civil date, exported for the pull-forward window. */
export const dayNumber = days;

function bikPerYear(
  inp: Inputs,
  diff: readonly LeverChange[],
  k: CellKey,
  pt: Pt,
  gross: number,
  yy: number,
): number {
  const r = inp.companyCars[k.market].bikRate[pt];
  let b: number;
  switch (k.market) {
    case "DE":
      b = pt === "BEV" ? (gross <= 100_000 ? 0.03 : 0.06) * gross : r * gross;
      break;
    case "NL": {
      if (pt !== "BEV") {
        b = 0.22 * gross;
        break;
      }
      const sched: Record<number, [number, number]> = {
        2018: [0.04, 50_000],
        2019: [0.04, 50_000],
        2020: [0.08, 45_000],
        2021: [0.12, 40_000],
        2022: [0.16, 35_000],
        2023: [0.16, 30_000],
        2024: [0.16, 30_000],
        2025: [0.17, 30_000],
        2026: [0.18, 30_000],
      };
      // Rate fixed for 60 months from first registration (Dutch rule), so use the registration year.
      const [rate, cap] = sched[k.year] ?? [0.22, 30_000];
      b = rate * Math.min(gross, cap) + 0.22 * Math.max(0, gross - cap);
      break;
    }
    case "FR":
      b = pt === "BEV" ? 0.15 * gross - Math.min(0.7 * 0.15 * gross, 4_582) : r * gross;
      break;
    case "IT":
      b = r * 7_500; // share of the ACI cost of 15,000 km
      break;
    case "ES":
    case "BE":
      b = r * gross;
      break;
    default: {
      const never: never = k.market;
      return never;
    }
  }
  void yy;
  return b * leverValue(diff, "bik-scale", { market: k.market, year: k.year, powertrain: pt });
}

/** The TCO inputs for one cell and powertrain, or null when the powertrain isn't offered. */
export function tcoInput(
  inp: Inputs,
  diff: readonly LeverChange[],
  k: CellKey,
  pt: Pt,
): TcoInput | null {
  const net = netPrice(inp, diff, k, pt);
  if (net === null) return null;
  const c = inp.common;
  const mk = inp.markets[k.market];
  const company = k.buyer === "company";
  const vat = v(mk.vat);
  const gross = net * (1 + vat);
  const view = company ? "company" : "private";
  const years = v(c.holdingYears[view]);
  const km = company ? v(c.companyMileage) : v(mk.privateMileage);
  const energy: number[] = [];
  const taxes: number[] = [];
  const bik: number[] = [];
  for (let t = 1; t <= years; t++) {
    const yy = k.year + t - 1;
    energy.push(energyPerKm(inp, diff, k, pt, yy));
    taxes.push(annualTax(inp, diff, k, pt, yy, t));
    if (company) bik.push(bikPerYear(inp, diff, k, pt, gross, yy));
  }
  const rv = Math.min(
    1,
    Math.max(
      0,
      v(c.residualValue[view][pt]) +
        leverValue(diff, "residual-shift", {
          market: k.market,
          year: k.year,
          powertrain: pt,
          buyerType: k.buyer,
        }),
    ),
  );
  const deductible = inp.companyCars[k.market].deductible;
  const ded = typeof deductible === "number" ? deductible : deductible[pt];
  return {
    price: company ? net : gross,
    dealerDiscount: v(c.dealerDiscount),
    registrationTax: registrationTax(inp, diff, k, pt),
    grant: grant(inp, diff, k, pt, gross),
    km,
    years,
    rate: v(c.discountRate[view]),
    energyPerKm: energy,
    maintenancePerKm: v(c.maintenancePerKm[pt]),
    insurancePerYear: v(c.insuranceRate[pt]) * gross,
    annualTax: taxes,
    residualShare: rv,
    residualBase: company ? net : gross,
    company: company
      ? {
          costTaxShield: v(mk.corporateTax) * ded,
          depreciation: depreciationSchedule(inp, k, pt, years),
          bikPerYear: bik,
          incomeTax: v(mk.marginalIncomeTax),
          driverWeight: 1,
        }
      : null,
  };
}

/**
 * Tax depreciation of a company car's price over the holding period: straight line over the
 * market's usual years, or Germany's special BEV schedule for cars bought in its window. What is
 * left at sale is deducted in the last year held (model spec 1, added 1 Dec 2026, M20). A car
 * registered in a year counts as bought mid-year, so the German window covers 2025 (half) to 2027.
 */
export function depreciationSchedule(inp: Inputs, k: CellKey, pt: Pt, years: number): number[] {
  const cc = inp.companyCars[k.market];
  const special = cc.bevSpecialDepreciation;
  const share = pt === "BEV" && special ? yearOverlap(special.from, special.to, k.year) : 0;
  const straight = Array.from({ length: cc.depreciationYears }, () => 1 / cc.depreciationYears);
  const mix = (sched: number[]) => {
    const out = Array.from({ length: years }, (_, t) => sched[t] ?? 0);
    const used = out.reduce((a, b) => a + b, 0);
    out[years - 1] = (out[years - 1] ?? 0) + Math.max(0, 1 - used);
    return out;
  };
  const a = mix(straight);
  if (share <= 0 || !special) return a;
  const b = mix(special.schedule);
  return a.map((x, t) => (1 - share) * x + share * (b[t] ?? 0));
}

export type CellTco = Record<Pt, TcoBreakdown | null>;

export function cellTco(inp: Inputs, diff: readonly LeverChange[], k: CellKey): CellTco {
  const out = {} as CellTco;
  for (const pt of POWERTRAINS) {
    const i = tcoInput(inp, diff, k, pt);
    out[pt] = i ? tco(i) : null;
  }
  return out;
}

/**
 * How much each powertrain's TCO moves per euro of net list price (VAT, insurance, residual
 * value, benefit in kind and the company tax shield all follow the price; grants and registration
 * taxes are held). TCO is linear in these, so one finite step is exact. Used to turn the CO2
 * compliance shadow price, a change in net price, into a change in TCO (M23).
 */
export function cellPriceSlope(
  inp: Inputs,
  diff: readonly LeverChange[],
  k: CellKey,
): Record<Pt, number | null> {
  const out = {} as Record<Pt, number | null>;
  const eps = 0.01;
  for (const pt of POWERTRAINS) {
    const i = tcoInput(inp, diff, k, pt);
    const net = netPrice(inp, diff, k, pt);
    if (!i || net === null) {
      out[pt] = null;
      continue;
    }
    const j: TcoInput = {
      ...i,
      price: i.price * (1 + eps),
      insurancePerYear: i.insurancePerYear * (1 + eps),
      residualBase: i.residualBase * (1 + eps),
      company: i.company
        ? { ...i.company, bikPerYear: i.company.bikPerYear.map((b) => b * (1 + eps)) }
        : null,
    };
    out[pt] = (tco(j).total - tco(i).total) / (eps * net);
  }
  return out;
}

/** Effective ratios e_k = TCO_k / TCO_ICE, with the BEV hurdle for private buyers without a
 * home charger (model spec section 2). */
export function effectiveRatios(
  t: CellTco,
  buyer: BuyerType,
  hurdle: number,
): Record<Pt, number | null> {
  const ice = t.ICE;
  if (!ice || !(ice.total > 0)) throw new Error("ICE TCO must be positive");
  const out = {} as Record<Pt, number | null>;
  for (const pt of POWERTRAINS) {
    const x = t[pt];
    if (!x) {
      out[pt] = null;
      continue;
    }
    const r = x.total / ice.total;
    out[pt] = pt === "BEV" && buyer === "private-no-home" ? r * (1 + hurdle) : r;
  }
  return out;
}
