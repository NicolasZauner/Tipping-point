// The guided tour: nine steps, about three minutes. Each step opens a screen, sets what it needs
// (market, year, scenario) and rings the part of the page it talks about. The copilot step shows
// what to ask rather than calling Claude: a live call takes 30 to 90 seconds, too long for a demo.
import { ArrowLeft, ArrowRight, Presentation, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { BuyerType, Market, VehicleClass } from "../../domain/types";
import { useT, type Key } from "../../i18n";
import { useApp } from "../state/app";
import { useTour } from "../state/tour";

type Step = {
  id: string;
  path: string;
  /** data-tour value of the element to ring (optional). */
  target?: string;
  set?: { market?: Market; year?: number; cls?: VehicleClass; buyer?: BuyerType; base?: boolean };
};

export const STEPS: Step[] = [
  { id: "overview", path: "/overview", target: "map", set: { year: 2030, base: true } },
  { id: "market", path: "/market", target: "market-chart", set: { market: "DE" } },
  { id: "outside", path: "/market", target: "outside-view", set: { market: "DE" } },
  {
    id: "tipping",
    path: "/tipping",
    target: "tip-chart",
    set: { market: "DE", cls: "medium", buyer: "private-home", year: 2030 },
  },
  {
    id: "tco",
    path: "/tco",
    target: "tco-chart",
    set: { market: "DE", cls: "medium", buyer: "company" },
  },
  { id: "studio", path: "/studio", target: "studio-attribution" },
  { id: "copilot", path: "/studio", target: "copilot" },
  { id: "policy", path: "/policy" },
  { id: "trust", path: "/backtest", target: "bt-cliff" },
];

const RING = ["outline", "outline-2", "outline-offset-4", "outline-[var(--accent)]", "rounded-xl"];

export function Tour({ navigate }: { navigate: (p: string) => void }) {
  const t = useT();
  const { step, go, stop, presenter, setPresenter } = useTour();
  const card = useRef<HTMLDivElement>(null);
  const cur = step === null ? null : STEPS[step];

  // Open the step's screen and state, then ring and scroll to its target once it renders.
  useEffect(() => {
    if (!cur) return;
    const app = useApp.getState();
    if (cur.set?.base) app.setScenario("base");
    if (cur.set?.market) app.setMarket(cur.set.market);
    if (cur.set?.year) app.setYear(cur.set.year);
    if (cur.set?.cls) app.setCls(cur.set.cls);
    if (cur.set?.buyer) app.setBuyer(cur.set.buyer);
    navigate(cur.path);
    let ringed: Element | null = null;
    let tries = 0;
    const id = window.setInterval(() => {
      const el = cur.target ? document.querySelector(`[data-tour="${cur.target}"]`) : null;
      if (el || tries++ > 40 || !cur.target) {
        window.clearInterval(id);
        if (el) {
          el.classList.add(...RING);
          el.scrollIntoView({
            block: "center",
            behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
              ? "auto"
              : "smooth",
          });
          ringed = el;
        } else window.scrollTo({ top: 0 });
      }
    }, 100);
    card.current?.focus();
    return () => {
      window.clearInterval(id);
      ringed?.classList.remove(...RING);
    };
  }, [cur, navigate]);

  useEffect(() => {
    if (step === null) return;
    const onKey = (e: KeyboardEvent) => {
      // Leave keys to form fields, sliders and anything that already handled them.
      const own = (e.target as HTMLElement | null)?.closest(
        'input, textarea, select, [role="slider"], [role="combobox"]',
      );
      if (own || e.defaultPrevented) return;
      if (e.key === "Escape") stop();
      else if (e.key === "ArrowRight" && step < STEPS.length - 1) go(step + 1);
      else if (e.key === "ArrowLeft" && step > 0) go(step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, go, stop]);

  if (step === null || !cur) return null;
  const last = step === STEPS.length - 1;
  return (
    <div
      ref={card}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      className="fixed inset-x-3 bottom-3 z-40 flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-xl outline-none sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[400px]"
      data-testid="tour"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted mono">
            {t("tour.step", { n: step + 1, total: STEPS.length })}
          </span>
          <h2 id="tour-title" className="text-base font-semibold">
            {t(`tour.${cur.id}.title` as Key)}
          </h2>
        </div>
        <button
          type="button"
          onClick={stop}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:text-fg"
          aria-label={t("tour.close")}
        >
          <X size={16} aria-hidden />
        </button>
      </div>
      <p id="tour-body" className="text-sm leading-relaxed">
        {t(`tour.${cur.id}.body` as Key)}
      </p>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setPresenter(!presenter)}
          aria-pressed={presenter}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs text-muted hover:text-fg"
        >
          <Presentation size={14} aria-hidden />
          {t("tour.presenter")}
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => go(step - 1)}
            disabled={step === 0}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3 text-sm disabled:opacity-40"
            data-testid="tour-back"
          >
            <ArrowLeft size={14} aria-hidden />
            {t("tour.back")}
          </button>
          <button
            type="button"
            onClick={() => (last ? stop() : go(step + 1))}
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90"
            data-testid="tour-next"
          >
            {last ? t("tour.done") : t("tour.next")}
            {last ? null : <ArrowRight size={14} aria-hidden />}
          </button>
        </div>
      </div>
      <ol className="flex gap-1" aria-hidden>
        {STEPS.map((s, i) => (
          <li
            key={s.id}
            className={`h-1 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-surface-2"}`}
          />
        ))}
      </ol>
    </div>
  );
}
