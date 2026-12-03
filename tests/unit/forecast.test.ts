import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import { MARKETS, POWERTRAINS } from "../../src/domain/types";
import { forecast, marketForecast, scenarioDiff } from "../../src/model/forecast";
import { observedShares } from "../../src/model/market";
import { APP_VERSION } from "../../src/version";
import pkg from "../../package.json";

const inp = loadInputs();
const base = forecast(inp, "base");

describe("forecast facade", () => {
  it("covers 2018 to 2040 in every market, history observed to 2026 (Jan-Oct provisional)", () => {
    for (const m of MARKETS) {
      const f = base.markets[m];
      expect(f.years.map((y) => y.year)).toEqual(Array.from({ length: 23 }, (_, i) => 2018 + i));
      expect(f.years.filter((y) => y.observed).map((y) => y.year)).toEqual([
        2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026,
      ]);
      expect(f.stock.length).toBe(23);
    }
  });
  it("shows observed shares as ACEA reports them (mild hybrids as ICE) and keeps every split at 1", () => {
    const de = base.markets.DE;
    expect(de.years[2]?.shares).toEqual(observedShares(inp, "DE", 2020));
    for (const m of MARKETS)
      for (const y of base.markets[m].years) {
        expect(POWERTRAINS.reduce((a, k) => a + y.shares[k], 0)).toBeCloseTo(1, 9);
        expect(POWERTRAINS.reduce((a, k) => a + y.volumes[k], 0)).toBeCloseTo(y.total, 3);
      }
  });
  it("starts the forecast from the observed 2026 split", () => {
    for (const m of MARKETS) {
      const y26 = base.markets[m].years.find((y) => y.year === 2026);
      for (const k of POWERTRAINS)
        expect(y26?.shares[k]).toBeCloseTo(observedShares(inp, m, 2026)[k], 2);
    }
  });
  it("calls parity only once the BEV stays at or below the petrol car", () => {
    for (const m of MARKETS) {
      const f = base.markets[m];
      for (const b of ["private-home", "private-no-home", "company"] as const) {
        const p = f.parityYear[b];
        if (p === null) continue;
        expect(f.bevRatio[b].filter((r) => r.year >= p).every((r) => r.ratio <= 1)).toBe(true);
      }
    }
  });
  it("moves markets outside a one-market scenario only through the shared CO2 pool", () => {
    // Spain's bonus lowers the six-market CO2 a little, so carmakers' compliance pricing (pooled,
    // M23) eases slightly everywhere; the other markets stay within 0.2 points of the base.
    const s2 = forecast(inp, "S2");
    for (const [i, y] of s2.markets.DE.years.entries())
      expect(Math.abs(y.shares.BEV - (base.markets.DE.years[i]?.shares.BEV ?? 0))).toBeLessThan(
        0.002,
      );
    expect(s2.markets.ES.years.find((y) => y.year === 2030)?.shares.BEV).toBeGreaterThan(
      base.markets.ES.years.find((y) => y.year === 2030)?.shares.BEV ?? 1,
    );
  });
  it("is deterministic", () => {
    expect(marketForecast(inp, "IT", scenarioDiff(inp, "S6"))).toEqual(
      marketForecast(inp, "IT", scenarioDiff(inp, "S6")),
    );
  });
});

describe("release", () => {
  it("the version shown in the app is package.json's", () => {
    expect(APP_VERSION).toBe(pkg.version);
  });
});

describe("chart labels", () => {
  it("spread keeps direct labels apart and inside the plot", async () => {
    const { spread } = await import("../../src/ui/charts/TimeChart");
    const out = spread([{ y: 100 }, { y: 104 }, { y: 2 }], 13, 200);
    const ys = out.map((o) => o.y).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++)
      expect((ys[i] ?? 0) - (ys[i - 1] ?? 0)).toBeGreaterThanOrEqual(12.9);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  });
});
