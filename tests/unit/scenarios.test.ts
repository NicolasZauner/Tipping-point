import { describe, expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import { MARKETS, type Market } from "../../src/domain/types";
import { checkChange } from "../../src/model/levers";
import type { YearResult } from "../../src/model/market";
import {
  SCENARIOS,
  bonusCliff,
  goalSeek,
  runScenario,
  seekSpainBonus,
  sensitivity,
} from "../../src/model/scenarios";

const inp = loadInputs();
const at = (r: Partial<Record<Market, YearResult[]>>, m: Market, y: number) =>
  (r[m]?.find((x) => x.year === y) as YearResult).shares;

describe("goal seek", () => {
  it("finds the value on a rising and a falling curve within tolerance", () => {
    const up = goalSeek((x) => x / 100, 0, 100, 0.37);
    expect(up.status).toBe("ok");
    if (up.status === "ok") expect(Math.abs(up.result - 0.37)).toBeLessThanOrEqual(0.0005);
    const down = goalSeek((x) => 1 - x / 100, 0, 100, 0.37);
    expect(down.status).toBe("ok");
    if (down.status === "ok") expect(down.value).toBeCloseTo(63, 0);
  });
  it("says unreachable when the target lies outside the lever's range", () => {
    expect(goalSeek((x) => x / 100, 0, 50, 0.8)).toMatchObject({
      status: "unreachable",
      atMax: 0.5,
    });
  });
  it("refuses a lever that doesn't move the result one way", () => {
    expect(goalSeek((x) => Math.sin(x), 0, 10, 0.2).status).toBe("not-monotone");
  });
  it("stops after the step limit", () => {
    const r = goalSeek((x) => x, 0, 1, 1 / 3, 0, 10);
    expect(r.status === "ok" && r.steps).toBe(10);
  });
});

describe("scenarios", () => {
  it("are valid lever changes", () => {
    for (const s of SCENARIOS)
      for (const c of s.diff(inp)) expect(checkChange(c), s.id).toEqual([]);
  });

  const base = runScenario(inp, "base");
  it("give shares that sum to one, and the same answer twice", () => {
    for (const m of MARKETS)
      for (const y of base[m] ?? []) {
        const s = y.shares;
        expect(s.ICE + s.FHEV + s.PHEV + s.BEV).toBeCloseTo(1, 9);
      }
    expect(runScenario(inp, "base")).toEqual(base);
  });
  it("move BEV share the way the story says in 2030", () => {
    const s3 = runScenario(inp, "S3");
    const s4 = runScenario(inp, "S4");
    const s5 = runScenario(inp, "S5");
    const s6 = runScenario(inp, "S6");
    for (const m of MARKETS) {
      const b = at(base, m, 2030).BEV;
      expect(at(s3, m, 2030).BEV, `S3 ${m}`).toBeGreaterThan(b);
      expect(at(s4, m, 2030).BEV, `S4 ${m}`).toBeGreaterThan(b);
      expect(at(s5, m, 2030).BEV, `S5 ${m}`).toBeLessThan(b);
      expect(at(s6, m, 2030).BEV, `S6 ${m}`).toBeGreaterThan(b);
    }
    const s2 = runScenario(inp, "S2");
    expect(at(s2, "ES", 2030).BEV).toBeGreaterThan(at(base, "ES", 2030).BEV);
  });
  it("sell only BEVs from 2035 under current law, and keep the other powertrains in S5", () => {
    expect(at(base, "DE", 2035).BEV).toBeCloseTo(1, 9);
    expect(at(runScenario(inp, "S5"), "DE", 2035).ICE).toBeGreaterThan(0.1);
  });
  it("S1 hindcasts Germany 2024-2025 from data to 2023", () => {
    const rows = bonusCliff(inp);
    expect(rows.map((r) => r.year)).toEqual([2024, 2025]);
    expect(rows[0]?.actual).toBeCloseTo(0.135, 2);
  });
  it("S2 goal seek finds a Spanish bonus for a reachable target and refuses an unreachable one", () => {
    const ok = seekSpainBonus(inp, 0.18);
    expect(ok.status).toBe("ok");
    if (ok.status === "ok") expect(ok.value).toBeGreaterThan(0);
    expect(seekSpainBonus(inp, 0.6).status).toBe("unreachable");
  });
});

describe("one-at-a-time sensitivity", () => {
  const rows = sensitivity(inp, "DE", 2030);
  it("is sorted by swing and moves the expected way", () => {
    for (let i = 1; i < rows.length; i++)
      expect((rows[i - 1] as { swing: number }).swing).toBeGreaterThanOrEqual(
        (rows[i] as { swing: number }).swing,
      );
    const get = (id: string) => rows.find((r) => r.id === id) as (typeof rows)[number];
    expect(get("bev-price").atLow).toBeGreaterThan(get("bev-price").atHigh);
    expect(get("fuel-price").atHigh).toBeGreaterThan(get("fuel-price").atLow);
    expect(get("bev-grant").atHigh).toBeGreaterThan(get("bev-grant").atLow);
  });
});
