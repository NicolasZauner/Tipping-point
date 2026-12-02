// Writes docs/calibration-results.md from src/data/generated/calibration.json, so the numbers in
// the doc are the numbers the app uses. Run: npx tsx scripts/calibration-report.ts
import { readFileSync, writeFileSync } from "node:fs";
import { MARKETS } from "../src/domain/types";
import { fittedShares, prepareHistory } from "../src/model/calibrate";
import { loadInputs } from "../src/data/inputs";
import { groupSizesFor } from "../src/model/groups";
import { PRIOR, type Params } from "../src/model/market";
import { PRIOR_SD } from "../src/model/calibrate";

type Row = {
  origin: number;
  market: string;
  year: number;
  key: string;
  actual: number;
  model: number;
  naiveLast: number;
  naiveTrend: number;
};
const c = JSON.parse(readFileSync("src/data/generated/calibration.json", "utf8")) as {
  quick: boolean;
  settings: { starts: number; evalsPerStart: number };
  params: Params;
  objective: number;
  starts: { seed: number; f: number }[];
  inSampleMae: Record<string, number>;
  fitted: Record<
    string,
    { year: number; observed: Record<string, number>; fitted: Record<string, number> }[]
  >;
  recovery: { truth: Params; recovered: Params; maxShareErrorPoints: number };
  backtest: {
    rows: Row[];
    summary: {
      model: number;
      naiveLast: number;
      naiveTrend: number;
      recent?: Record<string, number>;
      recentByMarket?: Record<string, Record<string, number>>;
      byKey: Record<string, Record<string, number>>;
      byMarket: Record<string, Record<string, number>>;
    };
  };
};
const pt = (x: number) => (x * 100).toFixed(1);
const n2 = (x: number) => x.toFixed(3);

// Recovery: compare each parameter with the truth in prior standard deviations, and the noise-free
// shares the recovered parameters produce against the truth's.
const inp = loadInputs();
const flat = (p: Params): [string, number, number][] => [
  ["laggard threshold", p.laggard, PRIOR_SD.laggard],
  ...p.gaps.map((g, i): [string, number, number] => [`gap ${i + 1}`, g, PRIOR_SD.gap]),
  ...MARKETS.map((m): [string, number, number] => [
    `market shift ${m}`,
    p.gamma[m],
    PRIOR_SD.gamma,
  ]),
  ["taste spread σ", p.sigma, PRIOR_SD.sigma],
  ["novelty PHEV", p.novelty.PHEV, PRIOR_SD.noveltyPHEV],
  ["novelty FHEV", p.novelty.FHEV, PRIOR_SD.noveltyFHEV],
  ["appeal BEV", p.appeal.BEV, PRIOR_SD.appeal],
  ["appeal PHEV", p.appeal.PHEV, PRIOR_SD.appeal],
  ["appeal FHEV", p.appeal.FHEV, PRIOR_SD.appeal],
  ["choice noise τ", p.tau, PRIOR_SD.tau],
  ["no-home hurdle", p.hurdle, PRIOR_SD.hurdle],
  ["adjustment speed λ", p.lambda, PRIOR_SD.lambda],
  ["pull-forward φ", p.pullForward ?? 0, PRIOR_SD.pullForward],
  ["BEV preference per log charging density", p.bevCharging ?? 0, PRIOR_SD.bevCharging],
  ["imitation κ", p.imitation ?? 0, PRIOR_SD.imitation],
  ["CO2 compliance pass-through ψ", p.compliance ?? 0, PRIOR_SD.compliance],
];
const truth = flat(c.recovery.truth);
const rec = flat(c.recovery.recovered);
const prior = flat(PRIOR);
const fit = flat(c.params);
let worstShare = 0;
for (const m of MARKETS) {
  const h = prepareHistory(inp, m, groupSizesFor(m), 2018, 2026, 2026);
  const a = fittedShares(h, c.recovery.truth);
  const b = fittedShares(h, c.recovery.recovered);
  a.forEach((s, i) => {
    for (const k of ["BEV", "PHEV", "FHEV"] as const)
      worstShare = Math.max(worstShare, Math.abs(s[k] - (b[i] as typeof s)[k]));
  });
}
const worstSd = Math.max(
  ...truth.map((t, i) => Math.abs(t[1] - (rec[i] as [string, number, number])[1]) / t[2]),
);

const s = c.backtest.summary;
const lines = [
  "# Calibration results (generated)",
  "",
  `Written by \`scripts/calibration-report.ts\` from \`src/data/generated/calibration.json\`${c.quick ? " (QUICK RUN, not final)" : ""}. Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2026 in six markets (144 points; 2026 is ACEA's January to October, provisional; observation sd 1 point), 24 parameters, Nelder–Mead from ${c.settings.starts} seeded starts, ${c.settings.evalsPerStart} evaluations each.`,
  "",
  "## Recovery test",
  "",
  `Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: ${worstSd.toFixed(2)} prior sd (pass: under 2). Worst noise-free share miss: ${pt(worstShare)} points (pass: under 0.5). Worst fit against the noisy data: ${c.recovery.maxShareErrorPoints.toFixed(2)} points.`,
  "",
  "| Parameter | Truth | Recovered | Miss in prior sd |",
  "| --- | --- | --- | --- |",
  ...truth.map(
    (t, i) =>
      `| ${t[0]} | ${n2(t[1])} | ${n2((rec[i] as [string, number, number])[1])} | ${(Math.abs(t[1] - (rec[i] as [string, number, number])[1]) / t[2]).toFixed(2)} |`,
  ),
  "",
  "## Fitted parameters",
  "",
  `Objective ${c.objective.toFixed(1)}; starts: ${c.starts.map((x) => `seed ${x.seed} → ${x.f.toFixed(0)}`).join(", ")}.`,
  "",
  "| Parameter | Prior | Fitted | Shift in prior sd |",
  "| --- | --- | --- | --- |",
  ...prior.map(
    (p, i) =>
      `| ${p[0]} | ${n2(p[1])} | ${n2((fit[i] as [string, number, number])[1])} | ${(((fit[i] as [string, number, number])[1] - p[1]) / p[2]).toFixed(1)} |`,
  ),
  "",
  "## In-sample fit, 2019-2026 (mean absolute error, points)",
  "",
  "| Market | MAE |",
  "| --- | --- |",
  ...MARKETS.map((m) => `| ${m} | ${pt(c.inSampleMae[m] ?? 0)} |`),
  "",
  "BEV share, observed against fitted:",
  "",
  "| Market | " + [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].join(" | ") + " |",
  "| --- |" + " --- |".repeat(8),
  ...MARKETS.map(
    (m) =>
      `| ${m} | ${(c.fitted[m] ?? []).map((r) => `${pt(r.observed.BEV ?? 0)} / ${pt(r.fitted.BEV ?? 0)}`).join(" | ")} |`,
  ),
  "",
  "## Rolling-origin backtest (origins 2021 to 2025; one and two years ahead, to 2026)",
  "",
  "Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.",
  "",
  "| | Model | Last value | Trend |",
  "| --- | --- | --- | --- |",
  `| All | ${pt(s.model)} | ${pt(s.naiveLast)} | ${pt(s.naiveTrend)} |`,
  ...(s.recent
    ? [
        `| Origins 2023 to 2025 only | ${pt(s.recent.model ?? 0)} | ${pt(s.recent.naiveLast ?? 0)} | ${pt(s.recent.naiveTrend ?? 0)} |`,
      ]
    : []),
  ...Object.entries(s.byKey).map(
    ([k, v]) =>
      `| ${k} | ${pt(v.model ?? 0)} | ${pt(v.naiveLast ?? 0)} | ${pt(v.naiveTrend ?? 0)} |`,
  ),
  ...Object.entries(s.byMarket).map(
    ([k, v]) =>
      `| ${k} | ${pt(v.model ?? 0)} | ${pt(v.naiveLast ?? 0)} | ${pt(v.naiveTrend ?? 0)} |`,
  ),
  ...(s.recentByMarket
    ? [
        "",
        "Origins 2023 to 2025 only (fits on five or more years, the regime the forecast runs in):",
        "",
        "| Market | Model | Last value |",
        "| --- | --- | --- |",
        ...Object.entries(s.recentByMarket).map(
          ([k, v]) => `| ${k} | ${pt(v.model ?? 0)} | ${pt(v.naiveLast ?? 0)} |`,
        ),
      ]
    : []),
  "",
];
writeFileSync("docs/calibration-results.md", lines.join("\n"));
console.log("wrote docs/calibration-results.md");
