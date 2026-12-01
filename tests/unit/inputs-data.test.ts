import { describe, expect, it } from "vitest";
import raw from "../../src/data/generated/inputs.json";
import { inputsSchema, loadInputs, passports } from "../../src/data/inputs";
import { passportSchema } from "../../src/domain/schema";
import { MARKETS } from "../../src/domain/types";

// Guards the curated inputs: rerun scripts/data/build_inputs.py and these must still hold.
const row = (m: (typeof MARKETS)[number], y: string) => {
  const r = loadInputs().registrations[m][y];
  if (!r) throw new Error(`no ${m} ${y}`);
  return r;
};

describe("curated inputs", () => {
  it("load and validate", () => {
    expect(() => loadInputs()).not.toThrow();
  });

  it("every value carries a valid passport", () => {
    const all = passports(raw);
    expect(all.length).toBeGreaterThan(300);
    for (const { path, passport } of all) {
      const r = passportSchema.safeParse(passport);
      expect(r.success, `${path}: ${r.success ? "" : r.error.issues[0]?.message}`).toBe(true);
    }
  });

  it("registrations match ACEA's printed 2025 totals", () => {
    expect(row("DE", "2025").total).toBe(2_857_591);
    expect(row("NL", "2025").BEV).toBe(156_139);
    expect(row("ES", "2018").total).toBe(1_321_438);
  });

  it("has every year 2018 to 2025 for every market, and real prices from deflated nominal ones", () => {
    const i = loadInputs();
    for (const m of MARKETS) {
      expect(Object.keys(i.registrations[m])).toEqual([
        "2018",
        "2019",
        "2020",
        "2021",
        "2022",
        "2023",
        "2024",
        "2025",
      ]);
      expect(i.deflators[m]["2025"]).toBe(1);
      expect(i.deflators[m]["2018"]).toBeGreaterThan(1.15);
    }
  });

  it("rejects a value without a source and a broken registration row", () => {
    const bad = structuredClone(raw) as Record<string, unknown> & typeof raw;
    // @ts-expect-error deliberately broken
    delete bad.markets.DE.vat.source;
    expect(inputsSchema.safeParse(bad).success).toBe(false);
    const bad2 = structuredClone(raw);
    bad2.registrations.FR["2025"].BEV += 1;
    expect(inputsSchema.safeParse(bad2).success).toBe(false);
  });

  it("small PHEVs are not offered and have no taxes", () => {
    const i = loadInputs();
    expect(i.vehicles.small.PHEV).toBeNull();
    expect(i.taxes.NL.registration["2026"]?.small.PHEV).toBeNull();
  });
});
