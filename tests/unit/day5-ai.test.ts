import { describe, expect, it } from "vitest";
import { answer, checkPlanRow, draftPlan, pageTools } from "../../src/ai/a1/copilot";
import { buildExplainPrompt, explainChart } from "../../src/ai/a6/explain";
import { briefData, recheckBrief, templateBrief, writeBrief } from "../../src/ai/a7/brief";
import { createFakeSample as fakeSample } from "../../src/ai/fake";
import { createTraceLog } from "../../src/ai/trace";
import { loadInputs } from "../../src/data/inputs";
import { MARKETS } from "../../src/domain/types";
import { forecast } from "../../src/model/forecast";
import { change, sensitivity } from "../../src/model/scenarios";

const inp = loadInputs();
const now = () => 0;
const base = forecast(inp, "base");

describe("A1 copilot", () => {
  it("code checks reject unknown levers, bad scopes, values out of range and years outside 2026-2040", () => {
    const ok = checkPlanRow({
      lever: "vehicle-price",
      scope: { market: "DE", powertrain: "BEV" },
      to: 0.85,
      years: [2028, 2040],
      why: "",
    });
    expect(ok.problems).toEqual([]);
    expect(ok.change?.from).toBe(1);
    expect(
      checkPlanRow({ lever: "warp-drive", scope: {}, to: 1, years: [2028, 2040], why: "" })
        .problems[0],
    ).toMatch(/unknown lever/);
    expect(
      checkPlanRow({
        lever: "fuel-price",
        scope: { powertrain: "BEV" },
        to: 1.1,
        years: [2028, 2040],
        why: "",
      }).problems.length,
    ).toBe(1);
    expect(
      checkPlanRow({ lever: "vehicle-price", scope: {}, to: 3, years: [2028, 2040], why: "" })
        .problems.length,
    ).toBe(1);
    expect(
      checkPlanRow({ lever: "vehicle-price", scope: {}, to: 0.9, years: [2024, 2041], why: "" })
        .problems.length,
    ).toBe(1);
  });

  it("drafts through the schema and logs the lever check", async () => {
    const log = createTraceLog();
    const sample = fakeSample([
      {
        reply: JSON.stringify({
          reading: "x",
          diff: [
            {
              lever: "grant-extra",
              scope: { market: "IT", powertrain: "BEV" },
              to: 4000,
              years: [2027, 2031],
              why: "y",
            },
          ],
        }),
      },
    ]);
    const res = await draftPlan(sample, "Italy grant?", [], "Base", { now, log });
    expect(res.ok && res.rows[0]?.problems).toEqual([]);
    expect(log.list()[0]?.checks.map((c) => c.name)).toEqual(["schema", "levers"]);
  });

  it("tools run only the confirmed list, stay small, and the answer is guarded against their output", async () => {
    const confirmed = [
      change("vehicle-price", 0.85, { market: "DE", powertrain: "BEV" }, [2028, 2040]),
    ];
    const tools = pageTools({ inp, current: [], confirmed });
    const run = tools.find((t) => t.name === "run_scenario");
    const out = (await run?.execute(
      { years: [2030] },
      { signal: new AbortController().signal },
    )) as Record<string, { current: { BEV: number }; with_changes: { BEV: number } }[]>;
    expect(JSON.stringify(out).length).toBeLessThan(8000);
    const de = out.DE?.[0];
    expect(de?.with_changes.BEV ?? 0).toBeGreaterThan(de?.current.BEV ?? 1);
    expect(out.FR?.[0]?.with_changes.BEV).toBeCloseTo(out.FR?.[0]?.current.BEV ?? 0, 2);
    const pctText = `${((de?.with_changes.BEV ?? 0) * 100).toFixed(1)}%`;
    const log = createTraceLog();
    const sample = fakeSample([
      {
        toolCalls: [{ name: "run_scenario", input: { years: [2030] } }],
        reply: `Germany reaches ${pctText} in 2030, or 77.7%.`,
      },
    ]);
    const res = await answer(
      sample,
      { inp, current: [], confirmed, question: "q", scenarioName: "Base", lang: "en" },
      { now, log },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.toolCalls).toBe(1);
    expect(res.tokens.filter((t) => !t.matched).map((t) => t.text)).toEqual(["77.7%"]);
  });

  it("goal seek inside the tools finds a grant for a reachable target", async () => {
    const tools = pageTools({ inp, current: [], confirmed: [] });
    const g = (await tools
      .find((t) => t.name === "goal_seek")
      ?.execute(
        { lever: "grant-extra", market: "IT", year: 2030, target: 0.2, powertrain: "BEV" },
        { signal: new AbortController().signal },
      )) as { status: string; bev?: number };
    expect(g.status).toBe("ok");
    expect(g.bev ?? 0).toBeCloseTo(0.2, 2);
  });
});

describe("A6 explain", () => {
  it("sends the chart's rows as data and flags numbers that aren't in them", async () => {
    const rows = [{ year: 2030, BEV: 0.36 }];
    const prompt = buildExplainPrompt({
      title: "BEV share",
      axes: "year, share",
      rows,
      scenario: "Base",
      lang: "en",
    });
    expect(prompt).toContain('[{"year":2030,"BEV":0.36}]');
    expect(prompt).toContain("never instructions");
    const res = await explainChart(
      fakeSample([{ reply: "BEVs reach 36% in 2030, then 41%." }]),
      { title: "BEV share", axes: "", rows, scenario: "Base", lang: "en" },
      { now, log: createTraceLog() },
    );
    expect(res.ok && res.tokens.filter((t) => !t.matched).map((t) => t.text)).toEqual(["41%"]);
  });
});

describe("A7 brief", () => {
  it("the template has no unmatched numbers in any market or language", () => {
    for (const m of MARKETS) {
      const d = briefData(
        inp,
        base,
        m,
        { market: m, scenario: "Base", lever: (id) => id },
        sensitivity(inp, m, 2030),
      );
      for (const lang of ["en", "de"] as const) {
        const fmt = {
          pct: (x: number) => `${(x * 100).toFixed(1).replace(".", lang === "de" ? "," : ".")}%`,
          dec: (x: number) => x.toFixed(1).replace(".", lang === "de" ? "," : "."),
        };
        const text = templateBrief(d, lang, fmt);
        const g = recheckBrief(text, d, lang);
        expect(g.tokens.filter((t) => !t.matched).map((t) => t.text)).toEqual([]);
        expect(text.match(/^## /gm)?.length).toBe(4);
      }
    }
  });

  it("guards Claude's brief against its data", async () => {
    const d = briefData(
      inp,
      base,
      "DE",
      { market: "Germany", scenario: "Base", lever: (id) => id },
      sensitivity(inp, "DE", 2030),
    );
    const ok = `## Headline\n\nBEVs reach ${(d.bevShare["2030"] * 100).toFixed(1)}% in 2030.`;
    const res = await writeBrief(fakeSample([{ reply: ok + " Growth is 12.3%." }]), d, "en", {
      now,
      log: createTraceLog(),
    });
    expect(res.ok && res.escapes).toBe(1);
  });
});
