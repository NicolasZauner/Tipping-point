// v1.0 model review (TP P19): properties the frozen model must keep, written as tests so they
// rerun on every build. Each one answers a question a reviewer would ask of the forecast.
import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import { MARKETS, POWERTRAINS } from "../../src/domain/types";
import { forecast, forecastFromDiff } from "../../src/model/forecast";
import { LEVER_IDS, LEVERS } from "../../src/model/levers";
import { change, sensitivity } from "../../src/model/scenarios";

const inp = loadInputs();
const base = forecast(inp, "base");
const at = (f: ReturnType<typeof forecast>, m: (typeof MARKETS)[number], y: number) =>
  f.markets[m].years.find((r) => r.year === y);

describe("model review v1.0", () => {
  it("every lever at its limits gives finite shares that sum to one", () => {
    for (const id of LEVER_IDS) {
      const def = LEVERS[id];
      for (const v of [def.min, def.max]) {
        const f = forecastFromDiff(inp, [change(id, v, {}, [2027, 2040])]);
        for (const m of MARKETS)
          for (const y of f.markets[m].years) {
            const sum = POWERTRAINS.reduce((s, k) => s + y.shares[k], 0);
            expect(Number.isFinite(sum), `${id}=${v} ${m} ${y.year}`).toBe(true);
            expect(sum).toBeCloseTo(1, 9);
            for (const k of POWERTRAINS) expect(y.shares[k]).toBeGreaterThanOrEqual(-1e-12);
          }
      }
    }
  }, 120_000);

  it("cheaper BEVs, dearer fuel and bigger grants never lower the 2030 BEV share", () => {
    for (const m of MARKETS) {
      const s = Object.fromEntries(sensitivity(inp, m, 2030).map((x) => [x.id, x]));
      expect(s["bev-price"]?.atLow ?? 0).toBeGreaterThan(s["bev-price"]?.atHigh ?? 1);
      expect(s["fuel-price"]?.atHigh ?? 0).toBeGreaterThan(s["fuel-price"]?.atLow ?? 1);
      expect(s["bev-grant"]?.atHigh ?? 0).toBeGreaterThan(s["bev-grant"]?.atLow ?? 1);
      expect(s["bev-residual"]?.atHigh ?? 0).toBeGreaterThan(s["bev-residual"]?.atLow ?? 1);
    }
  });

  it("scenarios order as their stories say in every market (2030 BEV share)", () => {
    const s3 = forecast(inp, "S3");
    const s4 = forecast(inp, "S4");
    const s5 = forecast(inp, "S5");
    for (const m of MARKETS) {
      const b = at(base, m, 2030)?.shares.BEV ?? 0;
      expect(at(s3, m, 2030)?.shares.BEV ?? 0).toBeGreaterThanOrEqual(b);
      expect(at(s4, m, 2030)?.shares.BEV ?? 0).toBeGreaterThan(b);
      expect(at(s5, m, 2030)?.shares.BEV ?? 1).toBeLessThan(b);
    }
  });

  it("from 2035 only zero-emission cars are sold under current law", () => {
    for (const m of MARKETS)
      for (const y of [2035, 2040]) expect(at(base, m, y)?.shares.BEV).toBeCloseTo(1, 6);
  });

  it("the forecast doesn't jump from the last observed year (2026 to 2027 within 8 points)", () => {
    for (const m of MARKETS) {
      const a = at(base, m, 2026)?.shares.BEV ?? 0;
      const b = at(base, m, 2027)?.shares.BEV ?? 0;
      expect(Math.abs(b - a)).toBeLessThan(0.08);
    }
  });

  it("BEV share rises from 2026 to 2034 in every market", () => {
    for (const m of MARKETS)
      expect(at(base, m, 2034)?.shares.BEV ?? 0).toBeGreaterThan(
        at(base, m, 2026)?.shares.BEV ?? 1,
      );
  });

  it("registrations move at most 3% a year after the last observed year", () => {
    for (const m of MARKETS) {
      const ys = base.markets[m].years.filter((r) => r.year >= 2026 && r.year <= 2034);
      for (let i = 1; i < ys.length; i++)
        expect(Math.abs((ys[i]?.total ?? 0) / (ys[i - 1]?.total ?? 1) - 1)).toBeLessThan(0.03);
    }
  });
});
