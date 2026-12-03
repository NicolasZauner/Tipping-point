import { Pause, Play } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { BUYER_TYPES, MARKETS, type Market } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import type { Forecast, MarketForecast } from "../../model/forecast";
import { EuropeMap, RampLegend } from "../charts/EuropeMap";
import { Loading } from "../charts/common";
import { pct } from "../lib/format";
import { useApp } from "../state/app";
import { useForecast } from "../state/forecast";
import { CO2_TARGET_2030 } from "./shared";

const FIRST = 2018;
const LAST = 2035;
const PLAY_MS = 10_000;

const at = (f: MarketForecast, y: number) => f.years.find((r) => r.year === y);

export function OverviewScreen({ go }: { go: (path: string) => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { scenario, year, setYear, market, setMarket } = useApp();
  const entry = useForecast(scenario);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const from = year >= LAST ? FIRST : year;
    const span = LAST - from;
    if (reduce) {
      // No animation: step one year a second instead of sweeping.
      const id = window.setInterval(() => {
        const s = useApp.getState();
        if (s.year >= LAST) {
          setPlaying(false);
          return;
        }
        s.setYear(s.year + 1);
      }, 1000);
      return () => window.clearInterval(id);
    }
    const tick = (now: number) => {
      const done = Math.min(1, (now - start) / ((PLAY_MS * span) / (LAST - FIRST)));
      setYear(Math.round(from + done * span));
      if (done < 1) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start a sweep only when play is pressed
  }, [playing]);

  const shown = Math.min(LAST, Math.max(FIRST, year));
  if (entry.status === "loading") return <Loading label={t("state.computing")} />;
  if (entry.status === "error")
    return <p role="alert">{t("state.error", { error: entry.error })}</p>;
  const f: Forecast = entry.data;
  const names = Object.fromEntries(MARKETS.map((m) => [m, t(`market.${m}` as Key)])) as Record<
    Market,
    string
  >;
  const values = Object.fromEntries(
    MARKETS.map((m) => [m, at(f.markets[m], shown)?.shares.BEV ?? 0]),
  ) as Record<Market, number>;
  const observed = shown <= 2026;
  const parityText = (y: number | null) =>
    y === null
      ? t("overview.noParity")
      : y <= 2018
        ? t("overview.parityBy", { year: y })
        : String(y);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("overview.title")}</h1>
        <p className="max-w-prose text-sm text-muted">{t("overview.lead")}</p>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface p-4">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90"
          aria-label={playing ? t("overview.pause") : t("overview.play")}
          data-testid="play"
        >
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {playing ? t("overview.pause") : t("overview.play")}
        </button>
        <label className="flex min-w-[220px] flex-1 items-center gap-3 text-sm">
          <span className="text-muted">{t("overview.year")}</span>
          <input
            type="range"
            min={FIRST}
            max={LAST}
            step={1}
            value={shown}
            onChange={(e) => {
              setPlaying(false);
              setYear(Number(e.target.value));
            }}
            className="flex-1 accent-[var(--accent)]"
            aria-valuetext={String(shown)}
          />
          <span className="w-12 text-right text-lg font-semibold mono" aria-live="polite">
            {shown}
          </span>
        </label>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${observed ? "bg-surface-2 text-muted" : "bg-accent-soft text-accent"}`}
        >
          {observed ? t("chart.observed") : t("chart.forecast")}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
          aria-labelledby="map-h"
          data-tour="map"
        >
          <h2 id="map-h" className="text-sm font-semibold">
            {t("overview.mapTitle", { year: shown })}
          </h2>
          <EuropeMap
            values={values}
            format={(v) => pct(lang, v, 0)}
            label={t("overview.mapLabel", { year: shown })}
            selected={market}
            onSelect={(m) => setMarket(m)}
            names={names}
          />
          <RampLegend format={(v) => pct(lang, v, 0)} label={t("overview.rampLabel")} />
          {shown >= 2035 ? <p className="text-xs text-muted">{t("note.zev2035")}</p> : null}
        </section>

        <ul className="grid content-start gap-3 sm:grid-cols-2" aria-label={t("overview.tiles")}>
          {MARKETS.map((m) => {
            const mf = f.markets[m];
            const now = at(mf, shown);
            const y30 = at(mf, 2030);
            const gap = (y30?.fleetCo2 ?? 0) - CO2_TARGET_2030;
            return (
              <li key={m} className="flex">
                <button
                  type="button"
                  onClick={() => {
                    setMarket(m);
                    go("/market");
                  }}
                  onFocus={() => setMarket(m)}
                  className={`group flex w-full flex-col gap-3 rounded-xl border bg-surface p-4 text-left transition-colors hover:border-[var(--fg-muted)] ${m === market ? "border-[var(--fg-muted)]" : "border-line"}`}
                  data-testid={`tile-${m}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{names[m]}</span>
                    <span className="text-xs text-muted group-hover:text-fg">
                      {t("overview.open")} →
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-semibold tracking-tight mono">
                      {pct(lang, now?.shares.BEV ?? 0, 0)}
                    </span>
                    <span className="text-xs text-muted">
                      {t("overview.bevIn", { year: shown })}
                    </span>
                  </div>
                  <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-xs">
                    {shown !== 2026 ? (
                      <>
                        <dt className="text-muted">{t("overview.bev2026")}</dt>
                        <dd className="text-right mono">
                          {pct(lang, at(mf, 2026)?.shares.BEV ?? 0, 0)}
                        </dd>
                      </>
                    ) : null}
                    {shown !== 2030 ? (
                      <>
                        <dt className="text-muted">{t("overview.bev2030")}</dt>
                        <dd className="text-right mono">{pct(lang, y30?.shares.BEV ?? 0, 0)}</dd>
                      </>
                    ) : null}
                    <dt className="col-span-2 mt-1 font-medium text-fg">{t("overview.parity")}</dt>
                    {BUYER_TYPES.map((b) => (
                      <Fragment key={b}>
                        <dt className="text-muted">{t(`buyer.${b}` as Key)}</dt>
                        <dd className="text-right mono">{parityText(mf.parityYear[b])}</dd>
                      </Fragment>
                    ))}
                    <dt className="col-span-2 mt-1 font-medium text-fg">{t("overview.co2gap")}</dt>
                    <dt className="text-muted">
                      {t("overview.co2vsTarget", { target: CO2_TARGET_2030 })}
                    </dt>
                    <dd className="text-right mono">
                      {t("overview.co2gapValue", {
                        value: Math.round(y30?.fleetCo2 ?? 0),
                        gap: `${gap > 0 ? "+" : "−"}${Math.abs(Math.round(gap))}`,
                      })}
                    </dd>
                  </dl>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="text-xs text-muted">{t("overview.footnote")}</p>
    </div>
  );
}
