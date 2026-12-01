import { describe, expect, it } from "vitest";
import { tco, type TcoInput } from "../../src/model/tco";

// Model spec section 9: Germany 2026, medium class, private buyer with a home charger, 13,000 km,
// six years, 5% real. The spec's table is the independent truth here.
const base = {
  km: 13_000,
  years: 6,
  rate: 0.05,
  registrationTax: 0,
  dealerDiscount: 0,
  company: null,
} satisfies Partial<TcoInput>;

const ice: TcoInput = {
  ...base,
  price: 33_000,
  grant: 0,
  energyPerKm: Array(6).fill((6.0 / 100) * 1.75),
  maintenancePerKm: 0.045,
  insurancePerYear: 700,
  annualTax: Array(6).fill(100),
  residualShare: 0.4,
  residualBase: 33_000,
};

describe("tco", () => {
  it("rebuilds the spec's ICE column to the euro", () => {
    const t = tco(ice);
    expect(Math.round(t.energy)).toBe(6_928);
    expect(Math.round(t.maintenance)).toBe(2_969);
    expect(Math.round(t.insurance)).toBe(3_553);
    expect(Math.round(t.tax)).toBe(508);
    expect(Math.round(t.residual)).toBe(-9_850);
    expect(Math.round(t.total)).toBe(37_108);
  });

  it("rebuilds the BEV column, grant included", () => {
    const bev: TcoInput = {
      ...ice,
      price: 38_000,
      grant: 3_000,
      energyPerKm: Array(6).fill((17 / 100) * 1.1 * 0.36),
      maintenancePerKm: 0.03,
      insurancePerYear: 750,
      annualTax: Array(6).fill(0),
      residualShare: 0.35,
      residualBase: 38_000,
    };
    const t = tco(bev);
    expect(Math.round(t.total)).toBe(35_304);
    expect(t.total / tco(ice).total).toBeCloseTo(0.951, 3);
  });

  it("only ratios matter: scaling every money input scales the total", () => {
    const k = 1.37;
    const scaled: TcoInput = {
      ...ice,
      price: ice.price * k,
      residualBase: ice.residualBase * k,
      energyPerKm: ice.energyPerKm.map((e) => e * k),
      maintenancePerKm: ice.maintenancePerKm * k,
      insurancePerYear: ice.insurancePerYear * k,
      annualTax: ice.annualTax.map((x) => x * k),
    };
    expect(tco(scaled).total).toBeCloseTo(tco(ice).total * k, 6);
  });

  it("applies the discount, insurance as a share of list price, and the company view", () => {
    const t = tco({
      ...ice,
      dealerDiscount: 0.1,
      insurancePerYear: 0.02 * 33_000,
    });
    expect(t.price).toBeCloseTo(29_700, 6);
    expect(t.insurance).toBeCloseTo(tco(ice).insurance * (660 / 700), 6);
    const c = tco({
      ...ice,
      company: {
        costTaxShield: 0.3,
        bikPerYear: Array(6).fill(3_960),
        incomeTax: 0.42,
        driverWeight: 1,
      },
    });
    // Employer cost after the 30% shield, plus the driver's tax on the benefit in kind.
    const annuity = (1 - 1.05 ** -6) / 0.05;
    expect(c.total).toBeCloseTo(tco(ice).total * 0.7 + 3_960 * 0.42 * annuity, 6);
    expect(c.bik).toBeCloseTo(3_960 * 0.42 * annuity, 6);
  });

  it("rejects inputs that can't be right", () => {
    expect(() => tco({ ...ice, years: 0 })).toThrow();
    expect(() => tco({ ...ice, energyPerKm: [0.1] })).toThrow(/one value per year/);
    expect(() => tco({ ...ice, residualShare: 1.2 })).toThrow();
  });
});
