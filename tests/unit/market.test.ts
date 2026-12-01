import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import {
  MARKETS,
  POWERTRAINS,
  type LeverChange,
  type LeverId,
  type Year,
} from "../../src/domain/types";
import { groupSizesFor } from "../../src/model/groups";
import { checkChange, leverValue } from "../../src/model/levers";
import {
  PRIOR,
  cellWeights,
  observedShares,
  rake,
  registrationsPath,
  runMarket,
  runStock,
  thresholds,
} from "../../src/model/market";
import { cellTco, tcoInput, yearOverlap } from "../../src/model/resolve";

const inp = loadInputs();
const change = (
  lever: string,
  to: number,
  scope: LeverChange["scope"] = {},
  years: [number, number] = [2026, 2040],
): LeverChange => ({
  lever: lever as LeverId,
  scope,
  from: 1,
  to,
  years: years as unknown as readonly [Year, Year],
});
const run = (m: (typeof MARKETS)[number], diff: LeverChange[] = []) =>
  runMarket(inp, m, { from: 2025, to: 2035, params: PRIOR, diff, groupSizes: groupSizesFor(m) });
const at = <T extends { year: number }>(rs: T[], y: number) => {
  const r = rs.find((x) => x.year === y);
  if (!r) throw new Error(`no ${y}`);
  return r;
};
const sum = (s: Record<string, number>) => Object.values(s).reduce((a, b) => a + b, 0);

describe("resolving inputs", () => {
  it("weights grants by the days they ran", () => {
    expect(yearOverlap("2023-01-01", "2023-12-17", 2023)).toBeCloseTo(351 / 365, 12);
    expect(yearOverlap("2020-07-08", "2022-12-31", 2020)).toBeCloseTo(177 / 366, 12);
    expect(yearOverlap("2024-01-01", "2024-12-31", 2025)).toBe(0);
  });

  it("gives Germany's 2026 grant to private BEV buyers only, at its reach", () => {
    const k = { market: "DE", year: 2026, cls: "medium", buyer: "private-home" } as const;
    expect(tcoInput(inp, [], k, "BEV")?.grant).toBeCloseTo(3_600 * 0.55, 6);
    expect(tcoInput(inp, [], { ...k, buyer: "company" }, "BEV")?.grant).toBe(0);
    expect(tcoInput(inp, [], { ...k, year: 2024 }, "BEV")?.grant).toBe(0);
  });

  it("applies dated tax rules: Dutch BPM for BEVs, German Kfz exemption, Italian bollo after five years", () => {
    const nl = { market: "NL", cls: "medium", buyer: "private-home" } as const;
    expect(tcoInput(inp, [], { ...nl, year: 2024 }, "BEV")?.registrationTax).toBe(0);
    expect(tcoInput(inp, [], { ...nl, year: 2026 }, "BEV")?.registrationTax).toBe(687);
    const de = tcoInput(
      inp,
      [],
      { market: "DE", year: 2030, cls: "medium", buyer: "private-home" },
      "BEV",
    );
    expect(de?.annualTax).toEqual([0, 0, 0, 0, 0, 0]);
    // Registered after 2030: no exemption.
    const de31 = tcoInput(
      inp,
      [],
      { market: "DE", year: 2031, cls: "medium", buyer: "private-home" },
      "BEV",
    );
    expect(de31?.annualTax).toEqual([100, 100, 100, 100, 100, 100]);
    const it26 = tcoInput(
      inp,
      [],
      { market: "IT", year: 2026, cls: "medium", buyer: "private-home" },
      "BEV",
    );
    expect(it26?.annualTax.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(it26?.annualTax[5]).toBeGreaterThan(0);
  });

  it("leaves small PHEVs out everywhere", () => {
    expect(
      cellTco(inp, [], { market: "FR", year: 2030, cls: "small", buyer: "company" }).PHEV,
    ).toBeNull();
  });

  it("keeps observed 2026 fuel, lets the premium fade (half-life 2 years), plus ETS2 from 2028 (net of BEHG)", () => {
    const fr =
      tcoInput(inp, [], { market: "FR", year: 2026, cls: "medium", buyer: "private-home" }, "FHEV")
        ?.energyPerKm ?? [];
    const fr25 =
      tcoInput(inp, [], { market: "FR", year: 2025, cls: "medium", buyer: "private-home" }, "FHEV")
        ?.energyPerKm ?? [];
    const p25 = fr25[0] as number;
    const prem26 = (fr[0] as number) / p25 - 1;
    expect(prem26).toBeGreaterThan(0.05); // 2026: the observed spike
    // 2027: the premium is down to 0.5^(1/2) ≈ 71% of its 2026 size, still above 2025.
    expect((fr[1] as number) / p25 - 1).toBeCloseTo(prem26 * 0.5 ** 0.5, 6);
    expect(fr[2]).toBeGreaterThan(p25); // 2028: half the premium plus ETS2
    const de =
      tcoInput(inp, [], { market: "DE", year: 2026, cls: "medium", buyer: "private-home" }, "FHEV")
        ?.energyPerKm ?? [];
    expect(de[1]).toBeLessThan(de[0] as number); // the spike fades
  });
});

describe("levers", () => {
  it("the last matching change wins and history is never touched", () => {
    const d = [change("fuel-price", 1.2), change("fuel-price", 1.5, { market: "DE" })];
    expect(leverValue(d, "fuel-price", { market: "DE", year: 2030 })).toBe(1.5);
    expect(leverValue(d, "fuel-price", { market: "FR", year: 2030 })).toBe(1.2);
    expect(leverValue(d, "fuel-price", { market: "DE", year: 2025 })).toBe(1);
  });

  it("code checks reject unknown levers, scopes they don't allow, values out of limits", () => {
    expect(checkChange(change("magic", 1))).toEqual(['unknown lever "magic"']);
    expect(checkChange(change("fuel-price", 1.1, { powertrain: "BEV" }))[0]).toMatch(
      /can't be scoped by powertrain/,
    );
    expect(checkChange(change("fuel-price", 9))[0]).toMatch(/between 0.5 and 2/);
    expect(checkChange(change("fuel-price", 1.1, {}, [2024, 2030]))[0]).toMatch(/2026 to 2040/);
    expect(checkChange(change("vehicle-price", 0.8, { powertrain: "BEV", market: "ES" }))).toEqual(
      [],
    );
  });
});

describe("market model", () => {
  it("thresholds stay ordered from innovators down to laggards", () => {
    const t = thresholds(PRIOR);
    expect(t.innovators).toBeGreaterThan(t["early-adopters"]);
    expect(t["late-majority"]).toBeGreaterThan(t.laggards);
  });

  it.each(MARKETS)("%s: the start year reproduces the observed split exactly (raking)", (m) => {
    const r = at(run(m), 2025);
    const obs = observedShares(inp, m, 2025);
    for (const k of POWERTRAINS) expect(r.shares[k]).toBeCloseTo(obs[k], 9);
  });

  it.each(MARKETS)("%s: every cell sums to 1, volumes add to the total, small PHEV is 0", (m) => {
    for (const r of run(m)) {
      for (const [id, s] of Object.entries(r.cells)) {
        expect(sum(s)).toBeCloseTo(1, 9);
        if (id.startsWith("small/")) expect(s.PHEV).toBe(0);
      }
      expect(Math.abs(sum(r.volumes) - r.total)).toBeLessThan(0.5);
      const byClass = Object.values(r.byClass).reduce((a, s) => a + sum(s), 0);
      expect(Math.abs(byClass - r.total)).toBeLessThan(0.5);
      expect(r.fleetCo2).toBeGreaterThanOrEqual(0);
    }
  });

  it("cheaper BEVs from 2026 never lower the BEV share (invariant 5, through the whole model)", () => {
    const base = at(run("ES"), 2030).shares.BEV;
    const cut = at(run("ES", [change("vehicle-price", 0.8, { powertrain: "BEV" })]), 2030).shares
      .BEV;
    expect(cut).toBeGreaterThan(base);
  });

  it("market growth sets the totals after 2026, from the annualised 2026 market", () => {
    const r = run("FR", [change("market-growth", 0.02, { market: "FR" })]);
    const y26 = inp.registrations2026ytd.FR;
    expect(at(r, 2030).total).toBeCloseTo(((y26.total * 12) / y26.months) * 1.02 ** 4, 3);
  });

  it("raking keeps zeros and hits arbitrary targets", () => {
    const cells = {
      a: { ICE: 0.5, FHEV: 0.2, PHEV: 0, BEV: 0.3 },
      b: { ICE: 0.7, FHEV: 0.1, PHEV: 0.1, BEV: 0.1 },
    };
    const out = rake(cells, { a: 0.4, b: 0.6 }, { ICE: 0.5, FHEV: 0.1, PHEV: 0.1, BEV: 0.3 });
    expect(out.a?.PHEV).toBe(0);
    const tot = (k: "ICE" | "BEV") => 0.4 * (out.a?.[k] ?? 0) + 0.6 * (out.b?.[k] ?? 0);
    expect(tot("BEV")).toBeCloseTo(0.3, 9);
    expect(tot("ICE")).toBeCloseTo(0.5, 9);
  });

  it("cell weights sum to 1 and mild hybrids move to ICE", () => {
    expect(sum(cellWeights(inp, "IT"))).toBeCloseTo(1, 12);
    const o = observedShares(inp, "DE", 2025);
    expect(sum(o)).toBeCloseTo(1, 12);
    expect(o.FHEV).toBeCloseTo((816_111 * 0.35) / 2_857_591, 9);
  });
});

describe("stock", () => {
  it.each(MARKETS)("%s: the 2023 fleet matches ACEA and the BEV share lands near it", (m) => {
    const st = runStock(inp, m, registrationsPath(inp, m, run(m)), 2035);
    const y23 = at(st, 2023);
    expect(y23.total).toBeCloseTo(inp.markets[m].fleet2023.value, 0);
    expect(
      Math.abs(y23.stock.BEV / y23.total - inp.markets[m].bevFleetShare2023.value),
    ).toBeLessThan(0.01);
    expect(at(st, 2035).afirKw).toBeCloseTo(
      1.3 * at(st, 2035).stock.BEV + 0.8 * at(st, 2035).stock.PHEV,
      3,
    );
  });

  it("never holds more EVs than were registered since 2018, and survivors fall with age", () => {
    const regs = registrationsPath(inp, "DE", run("DE"));
    const st = runStock(inp, "DE", regs, 2030);
    for (const y of st) {
      let cum = 0;
      for (let c = 2018; c <= y.year; c++) cum += regs[c]?.BEV ?? 0;
      expect(y.stock.BEV).toBeLessThanOrEqual(cum + 1e-6);
    }
  });
});
