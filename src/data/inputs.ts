// The curated model inputs (TP P6 + P7), validated at load: a value without a passport, a share
// mix that doesn't sum to 1 or a registration row that doesn't add up stops the app from starting
// with a clear message instead of producing a wrong forecast. Built by scripts/data/build_inputs.py.

import { z } from "zod";
import raw from "./generated/inputs.json";
import { passportSchema, sourceSchema } from "../domain/schema";
import { BUYER_TYPES, MARKETS, POWERTRAINS, VEHICLE_CLASSES } from "../domain/types";

const P = passportSchema;
const byMarket = <T extends z.ZodType>(s: T) =>
  z
    .object(Object.fromEntries(MARKETS.map((m) => [m, s])) as Record<(typeof MARKETS)[number], T>)
    .strict();
const byClass = <T extends z.ZodType>(s: T) =>
  z
    .object(
      Object.fromEntries(VEHICLE_CLASSES.map((c) => [c, s])) as Record<
        (typeof VEHICLE_CLASSES)[number],
        T
      >,
    )
    .strict();
const byPowertrain = <T extends z.ZodType>(s: T) =>
  z
    .object(
      Object.fromEntries(POWERTRAINS.map((k) => [k, s])) as Record<(typeof POWERTRAINS)[number], T>,
    )
    .strict();
const byBuyer = <T extends z.ZodType>(s: T) =>
  z
    .object(
      Object.fromEntries(BUYER_TYPES.map((b) => [b, s])) as Record<(typeof BUYER_TYPES)[number], T>,
    )
    .strict();
const YEAR = z.string().regex(/^20\d\d$/);
const count = z.number().int().nonnegative();

const registrationRow = z
  .object({
    ICE: count,
    FHEV: count,
    PHEV: count,
    BEV: count,
    total: count,
    petrol: count,
    diesel: count,
    other: count,
    source: sourceSchema,
  })
  .strict()
  .refine(
    (r) => r.ICE + r.FHEV + r.PHEV + r.BEV === r.total,
    "powertrains must add up to the total",
  )
  .refine((r) => r.petrol + r.diesel + r.other === r.ICE, "ICE must be petrol + diesel + other");

const vehicle = z
  .object({
    netPrice: P,
    litresPer100km: P.nullable(),
    kWhPer100km: P.nullable(),
    co2: P,
    batteryKWh: P.nullable(),
  })
  .strict();

const sumsToOne = (parts: Record<string, { value: number }>) =>
  Math.abs(Object.values(parts).reduce((t, p) => t + p.value, 0) - 1) < 1e-9;

const market = z
  .object({
    name: z.string(),
    vat: P,
    registrations2025: P,
    cagr: P,
    buyerMix: z
      .object({ private: P, company: P, tactical: P })
      .strict()
      .refine(sumsToOne, "buyer mix must sum to 1"),
    homeChargingShare: P,
    classMix: byClass(P).refine(sumsToOne, "class mix must sum to 1"),
    privateMileage: P,
    marginalIncomeTax: P,
    dieselShareOfIce2025: P,
    mildShareOfHev: P,
    corporateTax: P,
    youngCarExportRate: P,
    fleet2023: P,
    publicChargingPoints2023: P,
    bevFleetShare2023: P,
    nationalCo2PriceInFuel: P,
  })
  .strict();

const grant = z
  .object({
    market: z.enum(MARKETS),
    start: z.iso.date(),
    end: z.iso.date(),
    bev: z.number().nonnegative(),
    phev: z.number().nonnegative(),
    priceCapGross: z.number().positive().nullable(),
    /** Lower price bound of an upper tier (gross); null = no floor. */
    priceFloorGross: z.number().positive().nullable(),
    buyer: z.enum(["private", "company"]),
    reach: z.number().gt(0).lte(1),
    /** How buyers learned of the end date; only "announced" ends pull demand forward. */
    endNotice: z.enum(["announced", "surprise", "budget", "successor"]),
    source: sourceSchema,
    confidence: z.enum(["high", "medium", "low"]),
    note: z.string().min(10),
  })
  .strict()
  .refine((g) => g.start <= g.end, "a programme must start before it ends");

const taxTable = z.record(YEAR, byClass(byPowertrain(z.number().nonnegative().nullable())));

export const inputsSchema = z
  .object({
    about: z.object({}).loose(),
    registrations: byMarket(z.record(YEAR, registrationRow)),
    /** 2026 so far (ACEA, provisional): the 2026 split; annualise the total with 12/months. */
    registrations2026ytd: byMarket(
      z
        .object({
          ICE: count,
          FHEV: count,
          PHEV: count,
          BEV: count,
          total: count,
          months: z.number().int().min(1).max(12),
          source: sourceSchema,
        })
        .strict(),
    ),
    deflators: byMarket(z.record(YEAR, z.number().positive())),
    energy: byMarket(
      z
        .object({
          petrol: z
            .object({
              history: z.record(YEAR, P),
              ytd2026Nominal: z.number(),
              ytd2026Weeks: z.number(),
            })
            .strict(),
          diesel: z
            .object({
              history: z.record(YEAR, P),
              ytd2026Nominal: z.number(),
              ytd2026Weeks: z.number(),
            })
            .strict(),
          homeElectricity: z
            .object({ history: z.record(YEAR, P), s1_2026Nominal: z.number().nullable() })
            .strict(),
          publicAC: P,
          publicDC: P,
        })
        .strict(),
    ),
    vehicles: byClass(byPowertrain(vehicle.nullable())),
    priceTrend: byPowertrain(P),
    common: z
      .object({
        discountRate: z.object({ private: P, company: P }).strict(),
        holdingYears: z.object({ private: P, company: P }).strict(),
        realWorldUplift: byPowertrain(P),
        chargingLoss: P,
        phevUtilityFactor: byBuyer(P),
        chargingMix: byBuyer(
          z
            .object({ home: P, ac: P, dc: P })
            .strict()
            .refine(sumsToOne, "charging mix must sum to 1"),
        ),
        maintenancePerKm: byPowertrain(P),
        insuranceRate: byPowertrain(P),
        residualValue: z.object({ private: byPowertrain(P), company: byPowertrain(P) }).strict(),
        dealerDiscount: P,
        companyMileage: P,
        ets2: z
          .object({ startYear: P, pricePerTonne: P, petrolKgPerLitre: P, dieselKgPerLitre: P })
          .strict(),
        fuelPricePath: P,
        fuelShockHalfLife: P,
        electricityPricePath: P,
        stock: z.object({ weibullShape: P, weibullScale: P, oldFleetExitRate: P }).strict(),
        afirKwPerBev: P,
        afirKwPerPhev: P,
        dieselShareTrend: P,
        dieselLitresFactor: P,
        euCo2Target: z.object({ "2019": P, "2020": P, "2025": P, "2030": P, "2035": P }).strict(),
        /** Carmakers' CO2 compliance pricing (model spec 4, M23). */
        co2Compliance: z
          .object({
            excessPremium: P,
            fullPressureGap: P,
            inflation: P,
            phevUfFactor: z.object({ "2025": P, "2026": P, "2027": P, "2028": P }).strict(),
          })
          .strict(),
      })
      .strict(),
    markets: byMarket(market),
    taxes: byMarket(z.object({ registration: taxTable, annual: taxTable }).strict()),
    taxNotes: byMarket(z.string()),
    grants: z.array(grant),
    /** Other forecasts, for the outside view on the Market screen; the model never reads them. */
    benchmarks: z.array(
      z
        .object({
          id: z.string(),
          scope: z.enum(["DE", "FR", "ES", "IT", "NL", "BE", "EU"]),
          metric: z.enum(["bev", "plugin"]),
          year: z.number().int(),
          basis: z.enum(["forecast", "carmakers"]),
          value: P,
        })
        .strict(),
    ),
    companyCars: byMarket(
      z
        .object({
          bikRate: byPowertrain(z.number().nonnegative()),
          bevCapGross: z.number().positive().nullable(),
          deductible: z.union([z.number().min(0).max(1), byPowertrain(z.number().min(0).max(1))]),
          basis: z.string().optional(),
          /** Ordinary straight-line tax depreciation of a company car, years (assumption). */
          depreciationYears: z.number().int().min(1).max(10),
          /** A special BEV schedule in force for cars acquired in a window (Germany 2025-2027). */
          bevSpecialDepreciation: z
            .object({
              from: z.string(),
              to: z.string(),
              schedule: z.array(z.number().min(0).max(1)),
              source: sourceSchema,
              note: z.string(),
            })
            .nullable(),
          note: z.string(),
          source: sourceSchema,
          confidence: z.enum(["high", "medium", "low"]),
        })
        .strict(),
    ),
  })
  .strict()
  .superRefine((d, ctx) => {
    // Domain invariant 7: a powertrain not offered in a class is null everywhere it appears.
    for (const c of VEHICLE_CLASSES)
      for (const k of POWERTRAINS) {
        const offered = d.vehicles[c][k] !== null;
        for (const m of MARKETS)
          for (const kind of ["registration", "annual"] as const)
            for (const [y, t] of Object.entries(d.taxes[m][kind]))
              if ((t[c][k] !== null) !== offered)
                ctx.addIssue({
                  code: "custom",
                  message: `${m} ${kind} tax ${y} ${c} ${k}: offered=${offered}`,
                });
      }
  });

export type Inputs = z.infer<typeof inputsSchema>;

/** Every passport anywhere in a value, with its path; used by tests and the sources screen. */
export function passports(value: unknown, path = ""): { path: string; passport: unknown }[] {
  if (value && typeof value === "object") {
    if ("value" in value && "unit" in value && "source" in value)
      return [{ path, passport: value }];
    return Object.entries(value).flatMap(([k, v]) => passports(v, path ? `${path}.${k}` : k));
  }
  return [];
}

let cached: Inputs | null = null;
export function loadInputs(): Inputs {
  cached ??= inputsSchema.parse(raw);
  return cached;
}
