// Total cost of ownership for one reference car and one buyer (model spec section 1). Every input
// is already resolved to real 2025 euros and to the buyer's view (gross or net of VAT), so this
// function is plain arithmetic and easy to check by hand.

import { DomainError } from "../domain/types";

export type CompanyView = {
  /** Corporate tax rate × deductible share: the part of the employer's cost the tax saves. */
  costTaxShield: number;
  /** Taxable benefit in kind per year of ownership (EUR). */
  bikPerYear: number[];
  /** Driver's marginal income tax rate. */
  incomeTax: number;
  /** Weight of the driver's tax against the employer's cost (default 1). */
  driverWeight: number;
  /** Tax depreciation of the purchase price: share deducted in each year of ownership (sums to
   * 1; the book value left at sale is deducted in the last year). Absent = the whole price is
   * deducted at once, as before 1 Dec 2026. */
  depreciation?: number[] | undefined;
};

export type TcoInput = {
  /** List price the buyer pays before discount: gross for private, net for company. */
  price: number;
  dealerDiscount: number;
  registrationTax: number;
  grant: number;
  km: number;
  years: number;
  rate: number;
  /** EUR per km for each year of ownership (energy prices move with the calendar year). */
  energyPerKm: number[];
  maintenancePerKm: number;
  /** Insurance per year (the resolver computes rate × list price). */
  insurancePerYear: number;
  /** Annual circulation tax for each year of ownership. */
  annualTax: number[];
  residualShare: number;
  residualBase: number;
  company: CompanyView | null;
};

export type TcoBreakdown = {
  price: number;
  registrationTax: number;
  grant: number;
  energy: number;
  maintenance: number;
  insurance: number;
  tax: number;
  residual: number;
  bik: number;
  shield: number;
  total: number;
};

const check = (ok: boolean, msg: string) => {
  if (!ok) throw new DomainError(msg);
};

export function tco(i: TcoInput): TcoBreakdown {
  check(
    Number.isInteger(i.years) && i.years >= 1 && i.years <= 15,
    `holding period must be 1 to 15 years, got ${i.years}`,
  );
  check(
    i.energyPerKm.length === i.years && i.annualTax.length === i.years,
    "energy and tax need one value per year of ownership",
  );
  check(i.rate > -0.5 && i.rate < 1, `discount rate out of range: ${i.rate}`);
  check(
    i.residualShare >= 0 && i.residualShare <= 1,
    `residual share must be in [0, 1], got ${i.residualShare}`,
  );
  check(
    i.dealerDiscount >= 0 && i.dealerDiscount < 1,
    `discount must be in [0, 1), got ${i.dealerDiscount}`,
  );
  check(i.price > 0 && i.km >= 0, "price must be positive and mileage non-negative");

  const df = (t: number) => (1 + i.rate) ** -t;
  let energy = 0;
  let maintenance = 0;
  let insurance = 0;
  let tax = 0;
  let bik = 0;
  for (let t = 1; t <= i.years; t++) {
    const d = df(t);
    energy += i.km * (i.energyPerKm[t - 1] as number) * d;
    maintenance += i.km * i.maintenancePerKm * d;
    insurance += i.insurancePerYear * d;
    tax += (i.annualTax[t - 1] as number) * d;
    if (i.company)
      bik += i.company.driverWeight * (i.company.bikPerYear[t - 1] ?? 0) * i.company.incomeTax * d;
  }
  const price = i.price * (1 - i.dealerDiscount);
  const residual = -i.residualShare * i.residualBase * df(i.years);
  const cost =
    price + i.registrationTax - i.grant + energy + maintenance + insurance + tax + residual;
  let shield = i.company ? -cost * i.company.costTaxShield : 0;
  const dep = i.company?.depreciation;
  if (i.company && dep) {
    // The price is deducted as it depreciates, not at once: its shield is discounted per year.
    check(dep.length === i.years, "depreciation needs one share per year of ownership");
    const pv = dep.reduce((a, d, t) => a + d * df(t + 1), 0);
    shield += price * i.company.costTaxShield * (1 - pv);
  }
  return {
    price,
    registrationTax: i.registrationTax,
    grant: -i.grant,
    energy,
    maintenance,
    insurance,
    tax,
    residual,
    bik,
    shield,
    total: cost + shield + bik,
  };
}
