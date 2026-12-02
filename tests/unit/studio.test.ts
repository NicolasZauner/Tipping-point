import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import { forecast, forecastFromDiff, scenarioDiff } from "../../src/model/forecast";
import { change } from "../../src/model/scenarios";
import { attribution, MAX_EXACT, tippingPath } from "../../src/model/studio";

const inp = loadInputs();

describe("scenario studio", () => {
  it("a saved scenario's lever list gives the same forecast as the saved scenario", () => {
    expect(forecastFromDiff(inp, scenarioDiff(inp, "S4"), "S4")).toEqual(forecast(inp, "S4"));
  });

  it("Shapley parts add up to the whole change and one change gets all of it", () => {
    const changes = [
      change("grant-extra", 3000, { market: "DE", powertrain: "BEV" }, [2027, 2030]),
      change("fuel-price", 1.2, { market: "DE" }, [2027, 2040]),
      change("vehicle-price", 0.9, { market: "DE", powertrain: "BEV" }, [2028, 2040]),
    ];
    const a = attribution(inp, "DE", 2030, [], changes);
    expect(a.method).toBe("shapley");
    const sum = a.parts.reduce((s, p) => s + p.points, 0);
    expect(sum).toBeCloseTo(a.after - a.before, 12);
    expect(a.parts.every((p) => p.points > 0)).toBe(true);
    const one = attribution(inp, "DE", 2030, [], changes.slice(0, 1));
    expect(one.parts[0]?.points).toBeCloseTo(one.after - one.before, 12);
  });

  it("falls back to scaled leave-one-out above the exact limit, still adding up", () => {
    const changes = Array.from({ length: MAX_EXACT + 1 }, (_, i) =>
      change("fuel-price", 1 + 0.02 * (i + 1), { market: "FR" }, [2027 + i, 2027 + i]),
    );
    const a = attribution(inp, "FR", 2034, [], changes);
    expect(a.method).toBe("leave-one-out");
    expect(a.parts.reduce((s, p) => s + p.points, 0)).toBeCloseTo(a.after - a.before, 12);
  });
});

describe("tipping-point view", () => {
  const path = tippingPath(inp, "DE", "medium", "private-home");
  it("covers 2018 to 2040 and puts the line at the BEV ratio less its appeal", () => {
    expect(path.years[0]?.year).toBe(2018);
    expect(path.years.at(-1)?.year).toBe(2040);
    for (const y of path.years)
      expect(y.line).toBeCloseTo((y.ratios.BEV ?? 0) - path.bevAppeal, 12);
  });
  it("innovators switch before laggards, and the line falls as BEVs get cheaper", () => {
    const y30 = path.years.find((y) => y.year === 2030);
    const inn = y30?.groups.find((g) => g.group === "innovators");
    const lag = y30?.groups.find((g) => g.group === "laggards");
    expect(inn?.shares.BEV ?? 0).toBeGreaterThan(lag?.shares.BEV ?? 1);
    expect(inn?.centre ?? 0).toBeGreaterThan(lag?.centre ?? 1);
    const y18 = path.years.find((y) => y.year === 2018);
    expect(y30?.line ?? 9).toBeLessThan(y18?.line ?? 0);
  });
  it("group sizes sum to one", () => {
    const sizes = path.years[0]?.groups.reduce((s, g) => s + g.size, 0) ?? 0;
    expect(sizes).toBeCloseTo(1, 9);
  });
});
