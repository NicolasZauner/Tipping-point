import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import { POWERTRAINS, type Powertrain } from "../../src/domain/types";
import {
  co2Target,
  complianceCo2,
  phevUfFactor,
  pressure,
  realPremium,
} from "../../src/model/compliance";
import { groupSizesFor } from "../../src/model/groups";
import { compliancePriced, ratioPath, runMarket } from "../../src/model/market";
import { cellTco, effectiveRatios, netPrice } from "../../src/model/resolve";
import { CALIBRATED, change } from "../../src/model/scenarios";

const inp = loadInputs();

describe("CO2 compliance pricing (M23)", () => {
  it("follows the targets in law, year by year", () => {
    expect(co2Target(inp, 2019)).toBeCloseTo(157.5, 6);
    expect(co2Target(inp, 2020)).toBeCloseTo(115.1, 6);
    expect(co2Target(inp, 2024)).toBeCloseTo(115.1, 6);
    expect(co2Target(inp, 2025)).toBeCloseTo(93.6, 6);
    expect(co2Target(inp, 2029)).toBeCloseTo(93.6, 6);
    expect(co2Target(inp, 2030)).toBeCloseTo(49.5, 6);
    expect(co2Target(inp, 2035)).toBe(0);
  });

  it("counts plug-in hybrids at the Euro 6e-bis utility factors, others unchanged", () => {
    expect(phevUfFactor(inp, 2024)).toBe(1);
    expect(phevUfFactor(inp, 2026)).toBeGreaterThan(phevUfFactor(inp, 2025));
    expect(phevUfFactor(inp, 2028)).toBeGreaterThan(phevUfFactor(inp, 2027));
    expect(phevUfFactor(inp, 2040)).toBe(phevUfFactor(inp, 2028));
    const phev = inp.vehicles.medium.PHEV?.co2.value ?? 0;
    expect(complianceCo2(inp, "medium", "PHEV", 2028)).toBeCloseTo(phev * 2.7, 9);
    expect(complianceCo2(inp, "medium", "ICE", 2028)).toBe(inp.vehicles.medium.ICE?.co2.value);
    expect(complianceCo2(inp, "small", "PHEV", 2028)).toBeNull();
  });

  it("deflates the nominal premium and lets inflation erode it later", () => {
    expect(realPremium(inp, "DE", 2025)).toBeCloseTo(95, 9);
    expect(realPremium(inp, "DE", 2020)).toBeGreaterThan(95);
    expect(realPremium(inp, "DE", 2030)).toBeCloseTo(95 / 1.02 ** 5, 9);
  });

  it("pressure is zero at or below the target and full at the gap", () => {
    expect(pressure(null, 50, 10)).toBe(0);
    expect(pressure(45, 50, 10)).toBe(0);
    expect(pressure(55, 50, 10)).toBeCloseTo(0.5, 12);
    expect(pressure(90, 50, 10)).toBe(1);
  });

  it("moves each ratio exactly as re-pricing the cars would", () => {
    // Germany 2025, private buyer with home charging: no grant, no registration tax, so the
    // price moves pass straight through and the two routes must agree.
    const key = {
      market: "DE" as const,
      year: 2025,
      cls: "medium" as const,
      buyer: "private-home" as const,
    };
    const { path } = ratioPath(inp, "DE", 2025, 2025, []);
    const step = path[0];
    if (!step) throw new Error("no step");
    const id = "medium/private-home";
    const shadow = 40; // EUR per g/km
    const priced = compliancePriced(step.ratios[id] ?? ({} as never), step, id, shadow);
    const diff = POWERTRAINS.flatMap((k: Powertrain) => {
      const net = netPrice(inp, [], key, k);
      const co2 = step.co2[id]?.[k];
      if (net === null || co2 === null || co2 === undefined) return [];
      const factor = 1 + (shadow * (co2 - step.target)) / net;
      return [change("vehicle-price", factor, { market: "DE", powertrain: k }, [2025, 2025])];
    });
    const direct = effectiveRatios(cellTco(inp, diff, key), "private-home", 0);
    for (const k of POWERTRAINS) {
      const a = priced[k];
      const b = direct[k];
      if (a === null || b === null) expect(a).toBe(b);
      else expect(a).toBeCloseTo(b, 9);
    }
    expect(priced.BEV ?? 1).toBeLessThan(step.ratios[id]?.BEV ?? 0);
  });

  it("more pass-through means more BEVs; the lever at zero switches it off", () => {
    const run = (compliance: number, scale = 1) =>
      runMarket(inp, "DE", {
        from: 2026,
        to: 2030,
        params: { ...CALIBRATED, compliance },
        diff: scale === 1 ? [] : [change("co2-pressure", scale, {}, [2026, 2040])],
        groupSizes: groupSizesFor("DE"),
      }).at(-1)?.shares.BEV ?? 0;
    expect(run(0.6)).toBeGreaterThan(run(0.2));
    expect(run(0.2)).toBeGreaterThan(run(0));
    expect(run(0.6, 0)).toBeCloseTo(run(0), 12);
  });
});
