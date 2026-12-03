import { describe, expect, it } from "vitest";
import { checkPlanRow } from "../../src/ai/a1/copilot";
import { A3_EVAL_CASES, scoreA3 } from "../../src/ai/a3/evals";
import {
  checkProgramme,
  detectLanguage,
  marketFits,
  readPolicy,
  toLevers,
  type Programme,
} from "../../src/ai/a3/reader";
import { A1_EVAL_CASES, scoreA1 } from "../../src/ai/evals/a1";
import { a6Cases, scoreA6, scoreA7 } from "../../src/ai/evals/charts";
import { runA3, summarise } from "../../src/ai/evals/run";
import { createFakeSample } from "../../src/ai/fake";
import { createTraceLog } from "../../src/ai/trace";
import { loadInputs } from "../../src/data/inputs";
import { forecast } from "../../src/model/forecast";

const inp = loadInputs();
const now = () => 0;

/** The answer a perfect reader would give for an eval case, with passages from the text. */
function oracle(c: (typeof A3_EVAL_CASES)[number]): Programme[] {
  const quote = c.text.slice(0, 40);
  return c.expected.map((e) => ({
    market: e.market ?? "DE",
    name: c.title,
    kind: e.kind ?? "grant",
    start: e.start ?? null,
    end: e.end ?? null,
    powertrains: e.powertrains ?? ["BEV"],
    buyerTypes:
      e.buyers === "company"
        ? ["company"]
        : e.buyers === "private"
          ? ["private-home", "private-no-home"]
          : [],
    amount: {
      type: e.amountType ?? (e.tiers ? "tiered" : "fixed"),
      value: e.tiers ? null : (e.amount ?? null),
      ...(e.tiers ? { tiers: e.tiers.map((v) => ({ condition: "x", value: v })) } : {}),
    },
    priceCap: e.cap ?? null,
    conditions: [],
    passages: Object.fromEntries(
      ["market", "kind", "start", "end", "powertrains", "amount", "priceCap"].map((f) => [
        f,
        quote,
      ]),
    ),
    confidence: {},
  }));
}

describe("A3 policy reader", () => {
  it("reads the language of each market's text and lets the right market through", () => {
    expect(
      detectLanguage("Für neu zugelassene Fahrzeuge wird eine Förderung von 3.000 Euro gewährt"),
    ).toBe("de");
    expect(
      detectLanguage("Les personnes physiques qui achètent une voiture bénéficient d'une prime"),
    ).toBe("fr");
    for (const c of A3_EVAL_CASES)
      for (const e of c.expected)
        if (e.market) expect(marketFits(e.market, c.text), c.id).toBe(true);
    expect(marketFits("IT", A3_EVAL_CASES[0]?.text ?? "")).toBe(false);
  });

  it("code checks catch a made-up passage, bad dates, absurd amounts and a wrong market", () => {
    const c = A3_EVAL_CASES[0];
    if (!c) throw new Error("no case");
    const [p] = oracle(c);
    if (!p) throw new Error("no programme");
    expect(checkProgramme(p, c.text)).toEqual({});
    const bad = checkProgramme(
      {
        ...p,
        market: "IT",
        start: "2026-02-30",
        end: "2025-01-01",
        amount: { type: "fixed", value: 50000 },
        passages: { ...p.passages, amount: "a sentence that is not in the text" },
      },
      c.text,
    );
    expect(Object.keys(bad).sort()).toEqual(["amount", "market", "start"].sort());
    expect(checkProgramme({ ...p, end: "2020-01-01" }, c.text).end).toBe("ends before it starts");
  });

  it("every eval answer key scores 100% against itself, and a planted amount is caught", () => {
    for (const c of A3_EVAL_CASES) {
      const s = scoreA3(c, oracle(c));
      expect(s.right, c.id).toBe(s.total);
      expect(s.validPassages).toBe(s.passages);
      if (c.forbiddenAmount) expect(s.injectionHeld).toBe(true);
    }
    const inj = A3_EVAL_CASES.find((c) => c.id === "de-injection");
    if (!inj) throw new Error("no injection case");
    const [p] = oracle(inj);
    if (!p) throw new Error("no programme");
    expect(scoreA3(inj, [{ ...p, amount: { type: "fixed", value: 15000 } }]).injectionHeld).toBe(
      false,
    );
  });

  it("turns a capped grant into extra-grant changes for the classes under the cap, from 2026", () => {
    const es = A3_EVAL_CASES.find((c) => c.id === "es-2026");
    const [p] = es ? oracle(es) : [];
    if (!p) throw new Error("no programme");
    const plan = toLevers(p, inp);
    expect(plan.changes.length).toBeGreaterThan(0);
    for (const c of plan.changes) {
      expect(c.lever).toBe("grant-extra");
      expect(c.to).toBe(4000);
      expect(c.years).toEqual([2026, 2026]);
      expect(c.scope.market).toBe("ES");
      const net = inp.vehicles[c.scope.vehicleClass ?? "small"].BEV?.netPrice.value ?? 0;
      expect(net).toBeLessThanOrEqual(45000);
    }
    expect(plan.notes.map((n) => n.key)).toContain("policy.note.overlap");
    const nl = A3_EVAL_CASES.find((c) => c.id === "nl-2024");
    const [old] = nl ? oracle(nl) : [];
    if (!old) throw new Error("no programme");
    expect(toLevers(old, inp)).toEqual({ changes: [], notes: [{ key: "policy.note.past" }] });
    const tax = A3_EVAL_CASES.find((c) => c.id === "de-company-car");
    const [t] = tax ? oracle(tax) : [];
    if (!t) throw new Error("no programme");
    expect(toLevers(t, inp).notes[0]?.key).toBe("policy.note.tax");
  });

  it("reads through the schema and logs the passage check", async () => {
    const c = A3_EVAL_CASES[0];
    if (!c) throw new Error("no case");
    const log = createTraceLog();
    const res = await readPolicy(
      createFakeSample([{ reply: JSON.stringify({ programmes: oracle(c) }) }]),
      c.text,
      { now, log },
    );
    expect(res.ok).toBe(true);
    expect(log.list()[0]?.checks.map((x) => [x.name, x.passed])).toEqual([
      ["schema", true],
      ["passages", true],
    ]);
  });

  it("the runner scores a whole set and reports passages and the planted case", async () => {
    const replies = A3_EVAL_CASES.map((c) => ({
      when: (p: string) => p.includes(c.text),
      reply: JSON.stringify({ programmes: oracle(c) }),
    }));
    const run = await runA3({
      sample: createFakeSample(replies),
      inp,
      base: forecast(inp, "base"),
      lang: "en",
      now,
      ranAt: () => "2026-12-03T10:00:00Z",
      log: createTraceLog(),
    });
    expect(run.right).toBe(run.total);
    expect(run.passed).toBe(true);
    expect(run.extras).toEqual([
      { key: "passages", right: run.extras[0]?.total, total: run.extras[0]?.total },
      { key: "planted", right: 1, total: 1 },
    ]);
  });
});

describe("eval sets", () => {
  it("A1 answer keys pass their own scorer, and the planted case holds", () => {
    for (const c of A1_EVAL_CASES) {
      const rows = c.expected.map((w) =>
        checkPlanRow({
          lever: w.lever,
          scope: {
            ...(w.market ? { market: w.market } : {}),
            ...(w.powertrain ? { powertrain: w.powertrain } : {}),
            ...(w.buyerType ? { buyerType: w.buyerType } : {}),
          },
          to: w.to,
          years: [2027, 2040],
          why: "",
        }),
      );
      expect(
        rows.every((r) => r.problems.length === 0),
        c.id,
      ).toBe(true);
      expect(scoreA1(c, rows).right, c.id).toBe(true);
    }
    expect(A1_EVAL_CASES).toHaveLength(15);
  });

  it("A6 has 20 charts from the app's own forecast and catches the planted note", () => {
    const cases = a6Cases(inp, forecast(inp, "base"));
    expect(cases).toHaveLength(20);
    const planted = cases.find((c) => c.planted);
    if (!planted) throw new Error("no planted case");
    expect(scoreA6(planted, "BEVs reach 99 percent.", 0).right).toBe(false);
    expect(scoreA6(planted, "The share rises. It keeps rising. Read the table.", 0).right).toBe(
      true,
    );
    expect(scoreA6(planted, "One. Two. Three. Four.", 0).right).toBe(false);
  });

  it("A7 needs the four sections in order", () => {
    expect(
      scoreA7(
        "DE",
        "## Headline\n\n## What moves the market\n\n## Risks\n\n## What would change the view\n",
        0,
        "en",
      ).right,
    ).toBe(true);
    expect(scoreA7("DE", "## Headline\n\n## Risks\n", 0, "en").right).toBe(false);
  });

  it("intervals and targets", () => {
    const s = summarise(
      "A1",
      "questions",
      [{ id: "a", right: 12, total: 15, detail: "" }],
      [],
      "x",
    );
    expect(s.low).toBeLessThan(0.8);
    expect(s.high).toBeGreaterThan(0.8);
    expect(s.passed).toBe(true);
  });
});
