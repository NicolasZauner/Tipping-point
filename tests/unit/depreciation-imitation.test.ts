import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import { tco, type TcoInput } from "../../src/model/tco";
import { depreciationSchedule } from "../../src/model/resolve";
import { CALIBRATED } from "../../src/model/scenarios";
import { observedShares, ratioPath, runMarket } from "../../src/model/market";
import { groupSizesFor } from "../../src/model/groups";

const inp = loadInputs();
const base: TcoInput = {
  price: 40_000,
  dealerDiscount: 0,
  registrationTax: 0,
  grant: 0,
  km: 20_000,
  years: 4,
  rate: 0.05,
  energyPerKm: [0.05, 0.05, 0.05, 0.05],
  maintenancePerKm: 0.03,
  insurancePerYear: 800,
  annualTax: [0, 0, 0, 0],
  residualShare: 0.4,
  residualBase: 40_000,
  company: { costTaxShield: 0.3, bikPerYear: [0, 0, 0, 0], incomeTax: 0.42, driverWeight: 1 },
};

describe("company-car tax depreciation (M20)", () => {
  it("deducting the price over time is worth less than deducting it at once", () => {
    const now = tco(base);
    const straight = tco({
      ...base,
      company: {
        costTaxShield: 0.3,
        bikPerYear: [0, 0, 0, 0],
        incomeTax: 0.42,
        driverWeight: 1,
        depreciation: [0.25, 0.25, 0.25, 0.25],
      },
    });
    expect(straight.total).toBeGreaterThan(now.total);
    // The gap is the price's shield lost to discounting: 0.3 × 40,000 × (1 − PV of the schedule).
    const pv = [1, 2, 3, 4].reduce((a, t) => a + 0.25 / 1.05 ** t, 0);
    expect(straight.total - now.total).toBeCloseTo(0.3 * 40_000 * (1 - pv), 6);
  });
  it("Germany's 75% first-year write-off applies to BEVs bought July 2025 to December 2027", () => {
    const k = (year: number) => ({
      market: "DE" as const,
      year,
      cls: "medium" as const,
      buyer: "company" as const,
    });
    const d26 = depreciationSchedule(inp, k(2026), "BEV", 4);
    expect(d26[0]).toBeCloseTo(0.75, 9);
    expect(d26.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(depreciationSchedule(inp, k(2026), "ICE", 4)[0]).toBeCloseTo(1 / 6, 9);
    expect(depreciationSchedule(inp, k(2028), "BEV", 4)[0]).toBeCloseTo(1 / 6, 9);
    // 2025 counts half: the window opens on 1 July.
    expect(depreciationSchedule(inp, k(2025), "BEV", 4)[0]).toBeCloseTo((0.75 + 1 / 6) / 2, 2);
  });
});

describe("imitation: speed rises with BEV exposure", () => {
  it("exposure entering a year comes from observed registrations since 2018", () => {
    const { path } = ratioPath(inp, "NL", 2026, 2027, []);
    let e = 0;
    for (let y = 2018; y < 2026; y++)
      e = (14 / 15) * e + (1 / 15) * observedShares(inp, "NL", y).BEV;
    expect(path[0]?.exposureStart).toBeCloseTo(e, 12);
  });
  it("with imitation the market closes more of the gap each year", () => {
    const run = (imitation: number) =>
      runMarket(inp, "DE", {
        from: 2026,
        to: 2030,
        params: { ...CALIBRATED, imitation },
        diff: [],
        groupSizes: groupSizesFor("DE"),
      });
    const slow = run(0);
    const fast = run(50);
    const gap = (r: typeof slow) => Math.abs((r[3]?.shares.BEV ?? 0) - (r[0]?.shares.BEV ?? 0));
    expect(gap(fast)).toBeGreaterThan(gap(slow));
  });
});
