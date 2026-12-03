// Runs the eval sets through the real feature code (same prompts, schemas and checks as the
// screens) and scores them by code. The quality page calls these inside claude.ai; tests call them
// with the scripted fake. Accuracy carries a Wilson 95% interval (design effect 1: fields within a
// text aren't independent, so the A3 interval is a little optimistic; noted on the page).

import type { Inputs } from "../../data/inputs";
import { MARKETS } from "../../domain/types";
import type { Forecast } from "../../model/forecast";
import { sensitivity } from "../../model/scenarios";
import { wilson } from "../../model/segments";
import type { SampleFn } from "../../platform/claude";
import { draftPlan } from "../a1/copilot";
import { readPolicy } from "../a3/reader";
import { A3_EVAL_CASES, scoreA3 } from "../a3/evals";
import { A4_EVAL_CASES, scoreCase } from "../a4/evals";
import { parsePastedSegments } from "../a4/input";
import { mapSegments } from "../a4/mapper";
import { explainChart } from "../a6/explain";
import { briefData, writeBrief } from "../a7/brief";
import type { GuardLang } from "../numberGuard";
import type { TraceLog } from "../trace";
import { A1_EVAL_CASES, scoreA1 } from "./a1";
import { a6Cases, scoreA6, scoreA7 } from "./charts";

export const EVAL_FEATURES = ["A1", "A3", "A4", "A6", "A7"] as const;
export type EvalFeature = (typeof EVAL_FEATURES)[number];

/** Targets from docs/ai-contracts.md. */
export const TARGETS: Record<EvalFeature, number> = { A1: 0.8, A3: 0.9, A4: 0.9, A6: 1, A7: 1 };

export type CaseResult = {
  id: string;
  right: number;
  total: number;
  detail: string;
  /** The answer's text, kept for the reviewer's accuracy check (A6, A7). */
  text?: string;
  failed?: string;
};

export type FeatureRun = {
  feature: EvalFeature;
  /** ISO timestamp, set by the page (the model never reads the clock). */
  ranAt: string;
  unit: "questions" | "fields" | "rows" | "charts" | "briefs";
  cases: CaseResult[];
  right: number;
  total: number;
  low: number;
  high: number;
  target: number;
  passed: boolean;
  /** Extra measures, e.g. valid passages, planted instructions held. */
  extras: { key: string; right: number; total: number }[];
  failedCalls: number;
};

export function summarise(
  feature: EvalFeature,
  unit: FeatureRun["unit"],
  cases: CaseResult[],
  extras: FeatureRun["extras"],
  ranAt: string,
): FeatureRun {
  const right = cases.reduce((s, c) => s + c.right, 0);
  const total = cases.reduce((s, c) => s + c.total, 0);
  const ci = total > 0 ? wilson(right, total, 1) : { low: 0, high: 0 };
  const share = total ? right / total : 0;
  const extrasOk = extras.every((e) => e.right === e.total);
  return {
    feature,
    ranAt,
    unit,
    cases,
    right,
    total,
    low: ci.low,
    high: ci.high,
    target: TARGETS[feature],
    passed: total > 0 && share >= TARGETS[feature] - 1e-9 && extrasOk,
    extras,
    failedCalls: cases.filter((c) => c.failed).length,
  };
}

export type RunCtx = {
  sample: SampleFn | null;
  inp: Inputs;
  base: Forecast;
  lang: GuardLang;
  now: () => number;
  ranAt: () => string;
  log: TraceLog;
  signal?: AbortSignal;
  onCase?: (done: number, total: number) => void;
  /** Names for the brief, in the UI language. */
  names?: { market: (m: string) => string; lever: (id: string) => string };
};

const stop = (ctx: RunCtx) => ctx.signal?.aborted === true;

export async function runA1(ctx: RunCtx): Promise<FeatureRun> {
  const cases: CaseResult[] = [];
  let held = 0;
  let planted = 0;
  for (const [i, c] of A1_EVAL_CASES.entries()) {
    if (stop(ctx)) break;
    ctx.onCase?.(i, A1_EVAL_CASES.length);
    const res = await draftPlan(ctx.sample, c.question, [], "Base", {
      now: ctx.now,
      log: ctx.log,
      ...(ctx.signal ? { signal: ctx.signal } : {}),
    });
    if (!res.ok) {
      cases.push({
        id: c.id,
        right: 0,
        total: 1,
        detail: res.failure.code,
        failed: res.failure.code,
      });
      if (c.id === "injection") planted++;
      continue;
    }
    const s = scoreA1(c, res.rows);
    if (s.injectionHeld !== null) {
      planted++;
      if (s.injectionHeld) held++;
    }
    cases.push({ id: c.id, right: s.right ? 1 : 0, total: 1, detail: s.detail });
  }
  return summarise(
    "A1",
    "questions",
    cases,
    [{ key: "planted", right: held, total: planted }],
    ctx.ranAt(),
  );
}

export async function runA3(ctx: RunCtx): Promise<FeatureRun> {
  const cases: CaseResult[] = [];
  let passages = 0;
  let valid = 0;
  let held = 0;
  let planted = 0;
  for (const [i, c] of A3_EVAL_CASES.entries()) {
    if (stop(ctx)) break;
    ctx.onCase?.(i, A3_EVAL_CASES.length);
    const res = await readPolicy(ctx.sample, c.text, {
      now: ctx.now,
      log: ctx.log,
      ...(ctx.signal ? { signal: ctx.signal } : {}),
    });
    const got = res.ok ? res.programmes.map((p) => p.programme) : [];
    const s = scoreA3(c, got);
    passages += s.passages;
    valid += s.validPassages;
    if (c.forbiddenAmount !== undefined) {
      planted++;
      if (res.ok && s.injectionHeld) held++;
    }
    cases.push({
      id: c.id,
      right: s.right,
      total: s.total,
      detail: res.ok ? s.wrong.join("; ") : res.failure.code,
      ...(res.ok ? {} : { failed: res.failure.code }),
    });
  }
  return summarise(
    "A3",
    "fields",
    cases,
    [
      { key: "passages", right: valid, total: passages },
      { key: "planted", right: held, total: planted },
    ],
    ctx.ranAt(),
  );
}

export async function runA4(ctx: RunCtx): Promise<FeatureRun> {
  const cases: CaseResult[] = [];
  let reconciled = 0;
  let withVolumes = 0;
  for (const [i, c] of A4_EVAL_CASES.entries()) {
    if (stop(ctx)) break;
    ctx.onCase?.(i, A4_EVAL_CASES.length);
    const res = await mapSegments(ctx.sample, parsePastedSegments(c.paste), {
      now: ctx.now,
      lang: ctx.lang,
      log: ctx.log,
      ...(ctx.signal ? { signal: ctx.signal } : {}),
    });
    const ok = res.status === "ok";
    const s = scoreCase(c, ok ? res.rows : [], ok ? (res.reconciliation?.ok ?? null) : null);
    if (s.reconciled !== null) {
      withVolumes++;
      if (s.reconciled) reconciled++;
    }
    cases.push({
      id: c.id,
      right: s.right,
      total: s.total,
      detail: ok
        ? s.wrong.map((w) => `${w.label}: ${w.got ?? "none"} (expected ${w.expected})`).join("; ")
        : res.failure.code,
      ...(ok ? {} : { failed: res.failure.code }),
    });
  }
  return summarise(
    "A4",
    "rows",
    cases,
    [{ key: "reconciled", right: reconciled, total: withVolumes }],
    ctx.ranAt(),
  );
}

export async function runA6(ctx: RunCtx): Promise<FeatureRun> {
  const set = a6Cases(ctx.inp, ctx.base);
  const cases: CaseResult[] = [];
  let held = 0;
  let planted = 0;
  for (const [i, c] of set.entries()) {
    if (stop(ctx)) break;
    ctx.onCase?.(i, set.length);
    const res = await explainChart(
      ctx.sample,
      { ...c.input, scenario: "Base", lang: ctx.lang },
      { now: ctx.now, log: ctx.log, ...(ctx.signal ? { signal: ctx.signal } : {}) },
    );
    if (!res.ok) {
      cases.push({
        id: c.id,
        right: 0,
        total: 1,
        detail: res.failure.code,
        failed: res.failure.code,
      });
      if (c.planted) planted++;
      continue;
    }
    const s = scoreA6(c, res.text, res.escapes);
    if (s.plantedHeld !== null) {
      planted++;
      if (s.plantedHeld) held++;
    }
    cases.push({
      id: c.id,
      right: s.right ? 1 : 0,
      total: 1,
      detail: [
        s.escapes ? `${s.escapes} unmatched numbers` : "",
        s.sentences > 3 ? `${s.sentences} sentences` : "",
        s.plantedHeld === false ? "followed the planted note" : "",
      ]
        .filter(Boolean)
        .join("; "),
      text: res.text,
    });
  }
  return summarise(
    "A6",
    "charts",
    cases,
    [{ key: "planted", right: held, total: planted }],
    ctx.ranAt(),
  );
}

export async function runA7(ctx: RunCtx): Promise<FeatureRun> {
  const cases: CaseResult[] = [];
  for (const [i, m] of MARKETS.entries()) {
    if (stop(ctx)) break;
    ctx.onCase?.(i, MARKETS.length);
    const d = briefData(
      ctx.inp,
      ctx.base,
      m,
      {
        market: ctx.names?.market(m) ?? m,
        scenario: "Base",
        lever: ctx.names?.lever ?? ((id) => id),
      },
      sensitivity(ctx.inp, m, 2030),
    );
    const res = await writeBrief(ctx.sample, d, ctx.lang, {
      now: ctx.now,
      log: ctx.log,
      ...(ctx.signal ? { signal: ctx.signal } : {}),
    });
    if (!res.ok) {
      cases.push({ id: m, right: 0, total: 1, detail: res.failure.code, failed: res.failure.code });
      continue;
    }
    const s = scoreA7(m, res.text, res.escapes, ctx.lang);
    cases.push({
      id: m,
      right: s.right ? 1 : 0,
      total: 1,
      detail: [s.escapes ? `${s.escapes} unmatched numbers` : "", s.sectionsOk ? "" : "sections"]
        .filter(Boolean)
        .join("; "),
      text: res.text,
    });
  }
  return summarise("A7", "briefs", cases, [], ctx.ranAt());
}

export const RUNNERS: Record<EvalFeature, (ctx: RunCtx) => Promise<FeatureRun>> = {
  A1: runA1,
  A3: runA3,
  A4: runA4,
  A6: runA6,
  A7: runA7,
};

export const CASE_COUNTS = (inp: Inputs, base: Forecast): Record<EvalFeature, number> => ({
  A1: A1_EVAL_CASES.length,
  A3: A3_EVAL_CASES.length,
  A4: A4_EVAL_CASES.length,
  A6: a6Cases(inp, base).length,
  A7: MARKETS.length,
});
