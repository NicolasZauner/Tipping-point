// AI quality (plan, "Screens"; TP P17): every AI feature with what it does, its guardrail, its
// eval result with a 95% interval, the date of the last run and a button to rerun the set inside
// claude.ai. Results are stored per viewer (they come from that viewer's own runs). A reviewer can
// mark sampled A6 and A7 answers accurate, the part code can't score.
import { CheckCircle2, CircleDashed, Play, Square, XCircle } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  CASE_COUNTS,
  EVAL_FEATURES,
  RUNNERS,
  type EvalFeature,
  type FeatureRun,
} from "../../ai/evals/run";
import { traceLog } from "../../ai/trace";
import { loadInputs } from "../../data/inputs";
import { useLang, useT, type Key } from "../../i18n";
import { formatNumber } from "../../i18n";
import { forecast } from "../../model/forecast";
import { readStored, writeStored } from "../../platform/storage";
import { pageNow, useSampleFn } from "../ai/hooks";
import { PageHeader } from "../screens/shared";

const inp = loadInputs();
const RUNS_KEY = "tipping-point:evals:v1";
const REVIEW_KEY = "tipping-point:eval-review:v1";
const ALL = ["A1", "A2", "A3", "A4", "A5", "A6", "A7"] as const;
type AnyFeature = (typeof ALL)[number];
const BUILT = new Set<AnyFeature>(EVAL_FEATURES);

type Review = Record<string, "yes" | "no">;
const reviewKey = (f: string, id: string, text: string) =>
  `${f}:${id}:${text.length}:${text.slice(0, 40)}`;

let baseCache: ReturnType<typeof forecast> | null = null;
const base = () => (baseCache ??= forecast(inp, "base"));

export function QualityScreen() {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const sample = useSampleFn();
  const [runs, setRuns] = useState<Partial<Record<EvalFeature, FeatureRun>>>(() =>
    readStored(RUNS_KEY, {}),
  );
  const [review, setReview] = useState<Review>(() => readStored(REVIEW_KEY, {}));
  const [running, setRunning] = useState<{ f: EvalFeature; done: number; total: number } | null>(
    null,
  );
  const abort = useRef<AbortController | null>(null);
  const counts = useMemo(() => CASE_COUNTS(inp, base()), []);
  const totalCalls = EVAL_FEATURES.reduce((s, f) => s + counts[f], 0);
  const pct = (x: number) => `${formatNumber(lang, x * 100, 0)}%`;

  const save = (next: Partial<Record<EvalFeature, FeatureRun>>) => {
    setRuns(next);
    writeStored(RUNS_KEY, next);
  };

  const run = async (features: readonly EvalFeature[]) => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    let acc = { ...runs };
    for (const f of features) {
      if (ctl.signal.aborted) break;
      setRunning({ f, done: 0, total: counts[f] });
      const res = await RUNNERS[f]({
        sample: sample ?? null,
        inp,
        base: base(),
        lang,
        now: pageNow,
        ranAt: () => new Date().toISOString(),
        log: traceLog,
        signal: ctl.signal,
        onCase: (done, total) => setRunning({ f, done, total }),
        names: {
          market: (m) => t(`market.${m}` as Key),
          lever: (id) => t(`sens.${id}` as Key),
        },
      });
      if (ctl.signal.aborted) break;
      acc = { ...acc, [f]: res };
      save(acc);
      if (res.failedCalls === res.cases.length && res.cases.length > 0) break;
    }
    setRunning(null);
  };

  const setVerdict = (k: string, v: "yes" | "no") => {
    const next = { ...review, [k]: v };
    setReview(next);
    writeStored(REVIEW_KEY, next);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("quality.title")} lead={t("quality.lead")} />

      <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void run(EVAL_FEATURES)}
            disabled={!sample || running !== null}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
            data-testid="quality-run-all"
          >
            <Play size={14} aria-hidden />
            {t("quality.runAll", { calls: totalCalls })}
          </button>
          {running ? (
            <>
              <span
                className="text-sm text-muted"
                aria-live="polite"
                data-testid="quality-progress"
              >
                {t("quality.running", {
                  feature: running.f,
                  done: running.done + 1,
                  total: running.total,
                })}
              </span>
              <button
                type="button"
                onClick={() => abort.current?.abort()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm"
              >
                <Square size={12} aria-hidden />
                {t("ai.stop")}
              </button>
            </>
          ) : null}
        </div>
        <p className="text-xs text-muted">{sample ? t("quality.howTo") : t("quality.noAi")}</p>
      </section>

      <ul className="grid gap-4 lg:grid-cols-2">
        {ALL.map((f) => {
          const built = BUILT.has(f);
          const r = built ? runs[f as EvalFeature] : undefined;
          const share = r && r.total ? r.right / r.total : null;
          return (
            <li
              key={f}
              className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
              data-testid={`quality-${f}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted mono">{f}</span>
                  <h2 className="text-sm font-semibold">{t(`quality.${f}.name` as Key)}</h2>
                </div>
                {!built ? (
                  <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
                    {t("quality.notBuilt")}
                  </span>
                ) : r ? (
                  r.passed ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ok)]">
                      <CheckCircle2 size={14} aria-hidden />
                      {t("quality.pass")}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--warn)]">
                      <XCircle size={14} aria-hidden />
                      {t("quality.fail")}
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-muted">
                    <CircleDashed size={14} aria-hidden />
                    {t("quality.notRun")}
                  </span>
                )}
              </div>
              <p className="text-sm text-muted">{t(`quality.${f}.what` as Key)}</p>
              <p className="text-xs">
                <span className="font-medium">{t("quality.guardrail")} </span>
                {t(`quality.${f}.guard` as Key)}
              </p>
              {built ? (
                <>
                  <p className="text-xs text-muted">
                    {t(`quality.${f}.set` as Key, { n: counts[f as EvalFeature] })}{" "}
                    {t("quality.target", { target: pct((r?.target ?? 0) || targetOf(f)) })}
                  </p>
                  {r && share !== null ? (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-baseline gap-2">
                        <span
                          className="text-3xl font-semibold tracking-tight mono"
                          data-testid={`quality-${f}-share`}
                        >
                          {pct(share)}
                        </span>
                        <span className="text-xs text-muted">
                          {t("quality.of", {
                            right: r.right,
                            total: r.total,
                            unit: t(`quality.unit.${r.unit}` as Key),
                          })}
                        </span>
                      </div>
                      <Interval
                        low={r.low}
                        high={r.high}
                        share={share}
                        target={r.target}
                        label={t("quality.ci", { low: pct(r.low), high: pct(r.high) })}
                      />
                      {r.extras.map((e) => (
                        <span key={e.key} className="text-xs">
                          {t(`quality.extra.${e.key}` as Key, { right: e.right, total: e.total })}
                        </span>
                      ))}
                      <span className="text-xs text-muted">
                        {t("quality.ranAt", {
                          date: new Date(r.ranAt).toLocaleString(lang === "de" ? "de-DE" : "en-GB"),
                        })}
                        {r.failedCalls
                          ? ` · ${t("quality.failedCalls", { n: r.failedCalls })}`
                          : ""}
                      </span>
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted hover:text-fg">
                          {t("quality.cases")}
                        </summary>
                        <table className="mt-2 w-full border-collapse">
                          <tbody>
                            {r.cases.map((c) => {
                              const k = c.text ? reviewKey(f, c.id, c.text) : null;
                              return (
                                <tr key={c.id} className="border-t border-line align-top">
                                  <th scope="row" className="py-1 pr-2 text-left font-normal mono">
                                    {c.id}
                                  </th>
                                  <td className="py-1 pr-2 mono">
                                    {c.right}/{c.total}
                                  </td>
                                  <td className="py-1">
                                    <span className="text-muted">
                                      {c.failed
                                        ? t("quality.callFailed", { code: c.failed })
                                        : c.detail || t("quality.allRight")}
                                    </span>
                                    {c.text && k ? (
                                      <div className="mt-1 flex flex-col gap-1">
                                        <p className="whitespace-pre-wrap rounded bg-surface-2 p-2">
                                          {c.text}
                                        </p>
                                        <div
                                          className="flex items-center gap-2"
                                          role="group"
                                          aria-label={t("quality.review", { id: c.id })}
                                        >
                                          <span className="text-muted">
                                            {t("quality.accurate")}
                                          </span>
                                          {(["yes", "no"] as const).map((v) => (
                                            <button
                                              key={v}
                                              type="button"
                                              onClick={() => setVerdict(k, v)}
                                              aria-pressed={review[k] === v}
                                              className={`h-7 rounded-md border px-2 ${review[k] === v ? "border-[var(--fg-muted)] bg-surface-2 font-medium" : "border-line"}`}
                                            >
                                              {t(`quality.verdict.${v}` as Key)}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    ) : null}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </details>
                      {f === "A6" || f === "A7" ? (
                        <ReviewSummary f={f} run={r} review={review} />
                      ) : null}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void run([f as EvalFeature])}
                    disabled={!sample || running !== null}
                    className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-line px-3 text-sm hover:bg-surface-2 disabled:opacity-50"
                    data-testid={`quality-run-${f}`}
                  >
                    <Play size={12} aria-hidden />
                    {t("quality.run", { calls: counts[f as EvalFeature] })}
                  </button>
                </>
              ) : (
                <p className="text-xs text-muted">{t(`quality.${f}.why` as Key)}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">{t("quality.method")}</p>
    </div>
  );
}

function targetOf(f: AnyFeature): number {
  return f === "A1" ? 0.8 : f === "A6" || f === "A7" ? 1 : 0.9;
}

function ReviewSummary({ f, run, review }: { f: string; run: FeatureRun; review: Review }) {
  const t = useT();
  const keys = run.cases.flatMap((c) => (c.text ? [reviewKey(f, c.id, c.text)] : []));
  const done = keys.filter((k) => review[k]);
  const yes = done.filter((k) => review[k] === "yes").length;
  return (
    <span className="text-xs" data-testid={`quality-${f}-review`}>
      {t("quality.reviewed", { done: done.length, total: keys.length, yes })}
    </span>
  );
}

/** Share with its 95% interval and the target on a 0 to 100% track. */
function Interval({
  low,
  high,
  share,
  target,
  label,
}: {
  low: number;
  high: number;
  share: number;
  target: number;
  label: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="relative h-3 rounded-full bg-surface-2" aria-hidden>
        <span
          className="absolute inset-y-0 rounded-full bg-accent-soft"
          style={{ left: `${low * 100}%`, width: `${Math.max(0.5, (high - low) * 100)}%` }}
        />
        <span
          className="absolute top-1/2 h-3 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-accent"
          style={{ left: `${share * 100}%` }}
        />
        <span
          className="absolute inset-y-[-3px] w-px bg-[var(--fg)]"
          style={{ left: `${target * 100}%` }}
        />
      </div>
      <span className="text-xs text-muted">{label}</span>
    </div>
  );
}
