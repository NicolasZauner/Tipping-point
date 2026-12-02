// A6 on every chart: an Explain button in the chart's header. Hidden when the page has no AI
// (offline copy, signed out). The answer sits under the header, labelled AI, with the number
// guard's verdict and the trace one click away in "Show the work".
import { Sparkles, X } from "lucide-react";
import { useRef, useState } from "react";
import { explainChart, type ExplainResult } from "../../ai/a6/explain";
import type { AiFailure } from "../../ai/errors";
import { useLang, useT, type Key } from "../../i18n";
import { useApp } from "../state/app";
import { GuardBadge, GuardedText } from "./GuardedText";
import { pageNow, useAfter, useSampleFn } from "./hooks";

export type ExplainData = { axes: string; rows: unknown[] };

type State =
  | { kind: "idle" }
  | { kind: "running"; text: string }
  | { kind: "done"; result: Extract<ExplainResult, { ok: true }> }
  | { kind: "failed"; failure: AiFailure; partial: string };

export function useExplain(title: string, data: ExplainData) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const scenario = useApp((s) => s.scenario);
  const sample = useSampleFn();
  const [state, setState] = useState<State>({ kind: "idle" });
  const abort = useRef<AbortController | null>(null);
  const running = state.kind === "running";
  const showStop = useAfter(running, 2000);

  const run = async () => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setState({ kind: "running", text: "" });
    const res = await explainChart(
      sample ?? null,
      {
        title,
        axes: data.axes,
        rows: data.rows,
        scenario: scenario === "base" ? t("scenario.base") : t(`scenario.${scenario}` as Key),
        lang,
      },
      {
        now: pageNow,
        signal: ctl.signal,
        onText: (text) => setState((s) => (s.kind === "running" ? { kind: "running", text } : s)),
      },
    );
    if (ctl.signal.aborted && !res.ok) {
      setState({ kind: "idle" });
      return;
    }
    setState(
      res.ok
        ? { kind: "done", result: res }
        : { kind: "failed", failure: res.failure, partial: res.partial },
    );
  };

  const available = !!sample;
  const button = available ? (
    <button
      type="button"
      onClick={run}
      disabled={running}
      className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-xs text-muted hover:text-fg disabled:opacity-60"
      data-testid="explain"
    >
      <Sparkles size={12} aria-hidden />
      {t("explain.button")}
    </button>
  ) : null;

  const panel =
    state.kind === "idle" ? null : (
      <div
        className="flex flex-col gap-2 rounded-lg border border-line bg-surface-2 p-3 text-sm"
        aria-live="polite"
        data-testid="explain-panel"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs text-muted">
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
              {t("ai.badge.ai")}
            </span>
            {state.kind === "done" ? <GuardBadge escapes={state.result.escapes} /> : null}
          </span>
          <span className="flex items-center gap-1">
            {running && showStop ? (
              <button
                type="button"
                onClick={() => abort.current?.abort()}
                className="h-7 rounded-md border border-line px-2 text-xs"
              >
                {t("ai.stop")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                abort.current?.abort();
                setState({ kind: "idle" });
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted hover:text-fg"
              aria-label={t("explain.close")}
            >
              <X size={14} aria-hidden />
            </button>
          </span>
        </div>
        {state.kind === "running" ? (
          <p className="text-muted">{state.text || t("ai.thinking")}</p>
        ) : state.kind === "done" ? (
          <p>
            <GuardedText text={state.result.text} tokens={state.result.tokens} />
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {state.partial ? <p className="text-muted">{state.partial}</p> : null}
            <p role="alert" className="text-[var(--warn)]">
              {t(`ai.error.${state.failure.action}` as Key, { code: state.failure.code })}
            </p>
            {state.failure.action !== "hide" ? (
              <button
                type="button"
                onClick={run}
                className="h-8 self-start rounded-md border border-line px-3 text-xs"
              >
                {t("ai.tryAgain")}
              </button>
            ) : null}
          </div>
        )}
      </div>
    );
  return { button, panel };
}
