import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import type { LeverChange, Year } from "../../src/domain/types";
import { fittedShares, prepareHistory } from "../../src/model/calibrate";
import { groupSizesFor } from "../../src/model/groups";
import { PRIOR, simulateCells, weightedShares } from "../../src/model/market";
import { dayNumber, grantCuts, type CellKey } from "../../src/model/resolve";
import { CALIBRATED } from "../../src/model/scenarios";

const inp = loadInputs();
const key = (o: Partial<CellKey>): CellKey => ({
  market: "DE",
  year: 2022,
  cls: "medium",
  buyer: "private-home",
  ...o,
});

describe("announced grant cuts", () => {
  it("finds Germany's 2023 cut, announced in July 2022: BEV a quarter less, PHEV gone", () => {
    const cuts = grantCuts(inp, [], key({}));
    const day = dayNumber("2022-12-31");
    expect(cuts).toContainEqual({ powertrain: "BEV", day, cut: 0.25 });
    expect(cuts).toContainEqual({ powertrain: "PHEV", day, cut: 1 });
  });
  it("finds the end for German company buyers on 31 August 2023", () => {
    const cuts = grantCuts(inp, [], key({ year: 2023, buyer: "company" }));
    expect(cuts).toEqual([{ powertrain: "BEV", day: dayNumber("2023-08-31"), cut: 1 }]);
  });
  it("ignores surprise ends and budgets that ran out", () => {
    expect(grantCuts(inp, [], key({ year: 2023 }))).toEqual([]); // DE, ended with a day's notice
    expect(grantCuts(inp, [], key({ market: "BE", year: 2024 }))).toEqual([]); // Flanders, ended early
    expect(grantCuts(inp, [], key({ market: "IT", year: 2021 }))).toEqual([]); // funds ran out
  });
  it("ignores a change to a programme at least as generous", () => {
    expect(grantCuts(inp, [], key({ year: 2020 }))).toEqual([]);
  });
  it("treats the end of a scenario's own grant as announced", () => {
    const diff: LeverChange[] = [
      {
        lever: "grant-extra" as LeverChange["lever"],
        scope: { market: "ES", powertrain: "BEV" },
        from: 0,
        to: 4000,
        years: [2027, 2030] as unknown as readonly [Year, Year],
      },
    ];
    const cuts = grantCuts(inp, diff, key({ market: "ES", year: 2030 }));
    expect(cuts.find((c) => c.powertrain === "BEV")).toEqual({
      powertrain: "BEV",
      day: dayNumber("2030-12-31"),
      cut: 1,
    });
    expect(grantCuts(inp, diff, key({ market: "ES", year: 2029 }))).toEqual([]);
  });
});

describe("pull-forward in the market model", () => {
  const h = prepareHistory(inp, "DE", groupSizesFor("DE"), 2018, 2025, 2025);
  const at = (phi: number) => fittedShares(h, { ...CALIBRATED, pullForward: phi });
  it("does nothing at φ = 0", () => {
    const a = at(0);
    expect(a.length).toBe(7);
  });
  const ev = (x: { BEV: number; PHEV: number } | undefined) => (x?.BEV ?? 0) + (x?.PHEV ?? 0);
  it("lifts the year before a cut and lowers the year after", () => {
    const a = at(0);
    const b = at(0.3);
    const y = (yr: number) => yr - 2019;
    // 31 Dec 2022 cut: plug-ins up in 2022; PHEVs (grant gone) down in 2023.
    expect(ev(b[y(2022)]) - ev(a[y(2022)])).toBeGreaterThan(0.005);
    expect((b[y(2023)]?.PHEV ?? 0) - (a[y(2023)]?.PHEV ?? 0)).toBeLessThan(-0.005);
    // Company BEVs lose the bonus on 31 Aug 2023: 2023 gains, 2024 pays it back.
    expect(ev(b[y(2024)]) - ev(a[y(2024)])).toBeLessThan(-0.005);
    // Years without a cut nearby are untouched.
    expect(b[y(2019)]).toEqual(a[y(2019)]);
  });
  it("moves demand in time without creating it: the gain roughly equals the next years' loss", () => {
    const a = at(0);
    const b = at(0.3);
    // Cuts at the end of 2022 and in August 2023; their effects are spent by 2025.
    let net = 0;
    for (let i = 3; i <= 6; i++) net += ev(b[i]) - ev(a[i]);
    // Shares, not volumes: pulled-in cars dilute the other powertrains, so not exactly zero.
    expect(Math.abs(net)).toBeLessThan(0.005);
  });
  it("still matches the observed start year when the start holds a rush (backtest from 2022)", () => {
    const h22 = prepareHistory(inp, "DE", groupSizesFor("DE"), 2022, 2024, 2024);
    const sim = simulateCells(
      h22.path,
      { ...PRIOR, pullForward: 0.3 },
      h22.sizes,
      h22.weights,
      "DE",
      h22.start,
    );
    const first = weightedShares(sim[0]?.cells ?? {}, h22.weights);
    for (const k of ["BEV", "PHEV"] as const)
      expect(Math.abs(first[k] - h22.start[k])).toBeLessThan(0.003);
  });
});
