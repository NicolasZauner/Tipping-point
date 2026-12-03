// A1 Scenario copilot drawer (Ctrl or Cmd + J). Ask; Claude drafts lever changes; code checks
// each row; you tick what to keep and confirm; Claude runs the model through page tools and
// answers; the number guard checks every figure. "Open in studio" copies the confirmed changes
// into the studio and makes it the scenario every screen shows.
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { answer, draftPlan, type AnswerResult, type PlanRow } from "../../ai/a1/copilot";
import type { AiFailure } from "../../ai/errors";
import { loadInputs } from "../../data/inputs";
import type { LeverChange } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import { describeChange } from "../studio/levers";
import { useApp } from "../state/app";
import { useScenarioDiff, useStudio } from "../state/studio";
import { GuardBadge, GuardedText } from "./GuardedText";
import { pageNow, useAfter, useSampleFn } from "./hooks";

const inp = loadInputs();

type Phase =
  | { kind: "ask" }
  | { kind: "planning" }
  | { kind: "review"; reading: string; rows: PlanRow[]; keep: boolean[] }
  | { kind: "answering"; text: string; confirmed: LeverChange[]; tools: number }
  | { kind: "done"; result: Extract<AnswerResult, { ok: true }>; confirmed: LeverChange[] }
  | { kind: "failed"; failure: AiFailure; partial: string; back: "ask" | "review" };

const EXAMPLES: Key[] = ["copilot.example1", "copilot.example2", "copilot.example3"];

export function Copilot({ go }: { go: (path: string) => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const sample = useSampleFn();
  const scenario = useApp((s) => s.scenario);
  const setScenario = useApp((s) => s.setScenario);
  const current = useScenarioDiff(scenario);
  const studioReplace = useStudio((s) => s.replace);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "ask" });
  const [lastReview, setLastReview] = useState<Extract<Phase, { kind: "review" }> | null>(null);
  const abort = useRef<AbortController | null>(null);
  const busy = phase.kind === "planning" || phase.kind === "answering";
  const showStop = useAfter(busy, 2000);
  const scenarioName = scenario === "base" ? t("scenario.base") : t(`scenario.${scenario}` as Key);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (sample === null || sample === undefined) return null;

  const plan = async () => {
    if (!question.trim()) return;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase({ kind: "planning" });
    const res = await draftPlan(sample, question, current, scenarioName, {
      now: pageNow,
      signal: ctl.signal,
    });
    if (!res.ok) {
      setPhase({ kind: "failed", failure: res.failure, partial: "", back: "ask" });
      return;
    }
    const review = {
      kind: "review" as const,
      reading: res.plan.reading,
      rows: res.rows,
      keep: res.rows.map((r) => r.problems.length === 0),
    };
    setLastReview(review);
    setPhase(review);
  };

  const run = async (confirmed: LeverChange[]) => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase({ kind: "answering", text: "", confirmed, tools: 0 });
    const res = await answer(
      sample,
      { inp, current, confirmed, question, scenarioName, lang },
      {
        now: pageNow,
        signal: ctl.signal,
        onText: (text) => setPhase((p) => (p.kind === "answering" ? { ...p, text } : p)),
      },
    );
    if (!res.ok) {
      setPhase({ kind: "failed", failure: res.failure, partial: res.partial, back: "review" });
      return;
    }
    setPhase({ kind: "done", result: res, confirmed });
  };

  const reset = () => {
    abort.current?.abort();
    setPhase({ kind: "ask" });
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-sm text-fg hover:bg-surface-2"
          data-testid="copilot-open"
          data-tour="copilot"
        >
          <Sparkles size={14} aria-hidden className="text-accent" />
          {t("copilot.open")}
          <kbd className="hidden rounded border border-line px-1 text-[10px] text-muted mono sm:inline">
            {t("copilot.kbd")}
          </kbd>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/30" />
        <Dialog.Content
          className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[520px] flex-col gap-4 overflow-y-auto border-l border-line bg-surface p-5 shadow-xl"
          data-testid="copilot"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <Dialog.Title className="text-base font-semibold">{t("copilot.title")}</Dialog.Title>
              <Dialog.Description className="text-xs text-muted">
                {t("copilot.lead", { scenario: scenarioName })}
              </Dialog.Description>
            </div>
            <Dialog.Close
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:text-fg"
              aria-label={t("trace.close")}
            >
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>

          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void plan();
            }}
          >
            <label htmlFor="copilot-q" className="text-xs text-muted">
              {t("copilot.ask")}
            </label>
            <textarea
              id="copilot-q"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void plan();
                }
              }}
              disabled={busy}
              className="rounded-md border border-line bg-surface p-2 text-sm"
              data-testid="copilot-question"
            />
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setQuestion(t(k))}
                  disabled={busy}
                  className="rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:text-fg"
                >
                  {t(k)}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy || !question.trim()}
                className="h-9 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
                data-testid="copilot-plan"
              >
                {t("copilot.draft")}
              </button>
              {busy && showStop ? (
                <button
                  type="button"
                  onClick={() => {
                    abort.current?.abort();
                    setPhase(
                      lastReview && phase.kind === "answering" ? lastReview : { kind: "ask" },
                    );
                  }}
                  className="h-9 rounded-lg border border-line px-3 text-sm"
                >
                  {t("ai.stop")}
                </button>
              ) : null}
            </div>
          </form>

          <div aria-live="polite" className="flex flex-col gap-3">
            {phase.kind === "planning" ? (
              <p className="text-sm text-muted">{t("copilot.planning")}</p>
            ) : null}

            {phase.kind === "review" ? (
              <section className="flex flex-col gap-3" data-testid="copilot-review">
                <p className="text-sm">
                  <span className="mr-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                    {t("ai.badge.ai")}
                  </span>
                  {phase.reading}
                </p>
                {phase.rows.length === 0 ? (
                  <p className="text-sm text-muted">{t("copilot.noChanges")}</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {phase.rows.map((r, i) => {
                      const ok = r.problems.length === 0 && r.change !== null;
                      return (
                        <li
                          key={i}
                          className={`flex gap-2 rounded-lg border p-2 text-sm ${ok ? "border-line" : "border-[var(--warn)]"}`}
                          data-testid="copilot-row"
                        >
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={phase.keep[i] ?? false}
                            disabled={!ok}
                            onChange={(e) =>
                              setPhase({
                                ...phase,
                                keep: phase.keep.map((k, j) => (j === i ? e.target.checked : k)),
                              })
                            }
                            aria-label={t("copilot.keep", { n: i + 1 })}
                          />
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className={ok ? "" : "line-through text-muted"}>
                              {r.change ? describeChange(t, lang, r.change) : `${r.lever}: ${r.to}`}
                            </span>
                            <span className="text-xs text-muted">{r.why}</span>
                            {!ok ? (
                              <span className="text-xs text-[var(--warn)]">
                                {t("copilot.rejected", { reason: r.problems.join("; ") })}
                              </span>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void run(
                        phase.rows.flatMap((r, i) => (phase.keep[i] && r.change ? [r.change] : [])),
                      )
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90"
                    data-testid="copilot-confirm"
                  >
                    <Check size={14} aria-hidden />
                    {t("copilot.confirm", { count: phase.keep.filter(Boolean).length })}
                  </button>
                  <button
                    type="button"
                    onClick={reset}
                    className="h-9 rounded-lg border border-line px-3 text-sm"
                  >
                    {t("copilot.discard")}
                  </button>
                </div>
              </section>
            ) : null}

            {phase.kind === "answering" ? (
              <section className="flex flex-col gap-2">
                <p className="text-xs text-muted">{t("copilot.running")}</p>
                <p className="text-sm text-muted">{phase.text || t("ai.thinking")}</p>
              </section>
            ) : null}

            {phase.kind === "done" ? (
              <section className="flex flex-col gap-3" data-testid="copilot-answer">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                    {t("ai.badge.ai")}
                  </span>
                  <GuardBadge escapes={phase.result.escapes} />
                  <span>{t("copilot.tools", { count: phase.result.toolCalls })}</span>
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-wrap">
                  <GuardedText text={phase.result.text} tokens={phase.result.tokens} />
                </p>
                <div className="flex flex-wrap gap-2">
                  {phase.confirmed.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const start = scenario === "custom" ? useStudio.getState().start : scenario;
                        const kept = scenario === "custom" ? useStudio.getState().changes : [];
                        studioReplace([...kept, ...phase.confirmed], start);
                        setScenario("custom");
                        setOpen(false);
                        go("/studio");
                      }}
                      className="h-9 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2"
                      data-testid="copilot-studio"
                    >
                      {t("copilot.toStudio")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={reset}
                    className="h-9 rounded-lg border border-line px-3 text-sm"
                  >
                    {t("copilot.again")}
                  </button>
                </div>
              </section>
            ) : null}

            {phase.kind === "failed" ? (
              <section className="flex flex-col gap-2">
                {phase.partial ? <p className="text-sm text-muted">{phase.partial}</p> : null}
                <p role="alert" className="text-sm text-[var(--warn)]">
                  {t(`ai.error.${phase.failure.action}` as Key, { code: phase.failure.code })}
                </p>
                {phase.failure.action !== "hide" ? (
                  <button
                    type="button"
                    onClick={() =>
                      phase.back === "review" && lastReview ? setPhase(lastReview) : void plan()
                    }
                    className="h-8 self-start rounded-md border border-line px-3 text-xs"
                  >
                    {t("ai.tryAgain")}
                  </button>
                ) : null}
              </section>
            ) : null}
          </div>
          <p className="mt-auto text-xs text-muted">{t("copilot.footer")}</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
