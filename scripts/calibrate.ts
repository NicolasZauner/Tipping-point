// Recovery test, calibration on 2018-2026 (2026 = ACEA Jan-Oct, provisional), rolling-origin backtest.
// Writes src/data/generated/calibration.json. Run: npx tsx scripts/calibrate.ts [--quick]
// Deterministic: same inputs and seeds, same file.

import { writeFileSync } from "node:fs";
import { loadInputs } from "../src/data/inputs";
import { MARKETS } from "../src/domain/types";
import type { Shares } from "../src/model/choice";
import {
  backtestForecast,
  calibrate,
  fittedShares,
  fromVector,
  mae,
  prepareHistory,
  toVector,
  type BacktestRow,
  type MarketHistory,
} from "../src/model/calibrate";
import { groupSizesFor } from "../src/model/groups";
import { PRIOR, type Params } from "../src/model/market";
import { normalQuantile } from "../src/model/normal";
import { createRng } from "../src/model/rng";

import { existsSync, readFileSync } from "node:fs";
const quick = process.argv.includes("--quick");
// Warm start from the previous fit when there is one (new parameters start at their prior).
const prev = existsSync("src/data/generated/calibration.json")
  ? (JSON.parse(readFileSync("src/data/generated/calibration.json", "utf8")) as {
      params?: Partial<Params>;
      backtest?: { params?: Record<string, Partial<Params>> };
    })
  : {};
const warm = (p?: Partial<Params>): Params => ({ ...PRIOR, ...p });
const STARTS = quick ? 2 : 8;
const EVALS = quick ? 1500 : 9000;
const inp = loadInputs();
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);
const keys = ["BEV", "PHEV", "FHEV"] as const;

function history(to: number): MarketHistory[] {
  return MARKETS.map((m) => prepareHistory(inp, m, groupSizesFor(m), 2018, to, to));
}

function inSample(hist: MarketHistory[], p: Params) {
  const out: Record<string, { year: number; observed: Shares; fitted: Shares }[]> = {};
  for (const h of hist) {
    const fit = fittedShares(h, p);
    out[h.market] = h.observed.map((o, i) => ({
      year: 2019 + i,
      observed: o,
      fitted: fit[i] as Shares,
    }));
  }
  return out;
}

// 1. Recovery: simulate from known parameters plus 0.5-point noise, fit, compare.
log("recovery test");
const truth: Params = {
  ...PRIOR,
  appeal: { BEV: -0.12, PHEV: -0.05, FHEV: 0.04 },
  gamma: { DE: 0.05, FR: 0.0, ES: -0.12, IT: -0.1, NL: 0.12, BE: 0.02 },
  lambda: 0.45,
  pullForward: 0.2,
  bevCharging: 0.04,
  imitation: 8,
  compliance: 0.45,
};
const rng = createRng(2026);
const synthetic = history(2026).map((h) => {
  const fit = fittedShares(h, truth);
  const observed = fit.map((s) => {
    const o = { ...s };
    for (const k of keys) o[k] = Math.max(0, s[k] + 0.005 * normalQuantile(rng.next()));
    o.ICE = 1 - o.BEV - o.PHEV - o.FHEV;
    return o;
  });
  return { ...h, observed };
});
const rec = calibrate(synthetic, { starts: quick ? 1 : 3, maxEvals: EVALS });
const recFit = inSample(synthetic, rec.params);
const recShareErr = Math.max(
  ...Object.values(recFit).flatMap((rows) =>
    rows.flatMap((r) => keys.map((k) => Math.abs(r.fitted[k] - r.observed[k]))),
  ),
);
log(
  "recovery done",
  rec.objective.toFixed(1),
  "max share error",
  (recShareErr * 100).toFixed(2),
  "points",
);

// 2. Calibration on 2018-2026.
log("calibration", STARTS, "starts", EVALS, "evals");
const hist = history(2026);
const fit = calibrate(hist, { starts: STARTS, maxEvals: EVALS, start: warm(prev.params) });
log(
  "calibrated",
  fit.objective.toFixed(1),
  "seed",
  fit.seed,
  fit.starts.map((s) => s.f.toFixed(0)).join(" "),
);
const fitted = inSample(hist, fit.params);
const inSampleMae = Object.fromEntries(
  Object.entries(fitted).map(([m, rows]) => [
    m,
    rows.reduce(
      (a, r) => a + keys.reduce((b, k) => b + Math.abs(r.fitted[k] - r.observed[k]), 0),
      0,
    ) /
      (rows.length * keys.length),
  ]),
);

// 3. Rolling-origin backtest: fit to the origin, forecast +1 and +2.
const rows: BacktestRow[] = [];
const fits: Record<number, Params> = {};
for (const origin of [2021, 2022, 2023, 2024, 2025]) {
  log("backtest origin", origin);
  const f = calibrate(history(origin), {
    starts: quick ? 1 : 4,
    maxEvals: EVALS,
    start: warm(prev.backtest?.params?.[String(origin)]),
  });
  fits[origin] = f.params;
  for (const m of MARKETS)
    rows.push(
      ...backtestForecast(inp, m, groupSizesFor(m), f.params, origin, Math.min(2, 2026 - origin)),
    );
}
const summary = {
  model: mae(rows, "model"),
  naiveLast: mae(rows, "naiveLast"),
  naiveTrend: mae(rows, "naiveTrend"),
  byKey: Object.fromEntries(
    keys.map((k) => [
      k,
      {
        model: mae(
          rows.filter((r) => r.key === k),
          "model",
        ),
        naiveLast: mae(
          rows.filter((r) => r.key === k),
          "naiveLast",
        ),
        naiveTrend: mae(
          rows.filter((r) => r.key === k),
          "naiveTrend",
        ),
      },
    ]),
  ),
  // Origins 2023 onwards only: fits on five or more years, the regime the forecast runs in.
  recent: {
    model: mae(
      rows.filter((r) => r.origin >= 2023),
      "model",
    ),
    naiveLast: mae(
      rows.filter((r) => r.origin >= 2023),
      "naiveLast",
    ),
    naiveTrend: mae(
      rows.filter((r) => r.origin >= 2023),
      "naiveTrend",
    ),
  },
  recentByMarket: Object.fromEntries(
    MARKETS.map((m) => [
      m,
      {
        model: mae(
          rows.filter((r) => r.market === m && r.origin >= 2023),
          "model",
        ),
        naiveLast: mae(
          rows.filter((r) => r.market === m && r.origin >= 2023),
          "naiveLast",
        ),
      },
    ]),
  ),
  byMarket: Object.fromEntries(
    MARKETS.map((m) => [
      m,
      {
        model: mae(
          rows.filter((r) => r.market === m),
          "model",
        ),
        naiveLast: mae(
          rows.filter((r) => r.market === m),
          "naiveLast",
        ),
        naiveTrend: mae(
          rows.filter((r) => r.market === m),
          "naiveTrend",
        ),
      },
    ]),
  ),
};
log(
  "backtest MAE points",
  (summary.model * 100).toFixed(2),
  "last",
  (summary.naiveLast * 100).toFixed(2),
  "trend",
  (summary.naiveTrend * 100).toFixed(2),
);

const round = (x: unknown): unknown =>
  typeof x === "number"
    ? Math.round(x * 1e6) / 1e6
    : Array.isArray(x)
      ? x.map(round)
      : x && typeof x === "object"
        ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, round(v)]))
        : x;

writeFileSync(
  "src/data/generated/calibration.json",
  JSON.stringify(
    round({
      generatedBy: "scripts/calibrate.ts",
      quick,
      settings: {
        starts: STARTS,
        evalsPerStart: EVALS,
        observationSd: 0.01,
        fitYears: [2019, 2026],
        keys,
      },
      params: fit.params,
      vector: toVector(fit.params),
      objective: fit.objective,
      bestSeed: fit.seed,
      starts: fit.starts,
      inSampleMae,
      fitted,
      recovery: {
        truth,
        recovered: rec.params,
        objective: rec.objective,
        maxShareErrorPoints: recShareErr * 100,
      },
      backtest: { rows, summary, params: fits },
    }),
    null,
    1,
  ) + "\n",
);
log("wrote src/data/generated/calibration.json");
void fromVector;
