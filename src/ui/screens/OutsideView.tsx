// Outside view (2 Dec 2026): other published 2030 forecasts next to ours, one row each. The track
// is decoration; every number is also in the row's text, so it reads without the picture.
import { loadInputs } from "../../data/inputs";
import { MARKETS, type Market } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import type { Forecast } from "../../model/forecast";
import { pct, points } from "../lib/format";

const BENCHMARKS = loadInputs().benchmarks;
const YEAR = 2030;
const TICKS = [0, 0.25, 0.5, 0.75, 1];

type Row = (typeof BENCHMARKS)[number];

/** Our comparable number: the market's share, or for EU rows the six markets by volume. */
function ours(f: Forecast, b: Row): number {
  const metric = (s: { BEV: number; PHEV: number }) =>
    b.metric === "bev" ? s.BEV : s.BEV + s.PHEV;
  if (b.scope !== "EU") {
    const y = f.markets[b.scope].years.find((r) => r.year === b.year);
    return y ? metric(y.shares) : 0;
  }
  let num = 0;
  let den = 0;
  for (const m of MARKETS) {
    const y = f.markets[m].years.find((r) => r.year === b.year);
    if (!y) continue;
    num += metric(y.volumes);
    den += y.total;
  }
  return den > 0 ? num / den : 0;
}

export function OutsideView({ forecast, market }: { forecast: Forecast; market: Market }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const name = t(`market.${market}` as Key);
  const rows = BENCHMARKS.filter((b) => b.year === YEAR && (b.scope === market || b.scope === "EU"))
    // Market rows first, then EU; within each, by id.
    .sort(
      (a, b) => Number(a.scope === "EU") - Number(b.scope === "EU") || a.id.localeCompare(b.id),
    );
  const hasMarket = rows.some((b) => b.scope === market);

  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
      aria-labelledby="outside-h"
      data-testid="outside-view"
      data-tour="outside-view"
    >
      <div className="flex flex-col gap-1">
        <h2 id="outside-h" className="text-sm font-semibold">
          {t("outside.title", { year: YEAR })}
        </h2>
        <p className="max-w-prose text-xs text-muted">{t("outside.lead")}</p>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted" aria-hidden>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--fg-muted)]" />
          {t("outside.legendTheirs")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[var(--accent)]" />
          {t("outside.legendOurs")}
        </span>
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {rows.map((b) => {
          const v = b.value;
          const range = v.low !== v.high;
          const mine = ours(forecast, b);
          const theirs = range
            ? t("outside.range", { low: pct(lang, v.low, 0), high: pct(lang, v.high, 0) })
            : pct(lang, v.value, 0);
          const gap = range
            ? mine < v.low
              ? points(lang, mine - v.low, 0)
              : mine > v.high
                ? points(lang, mine - v.high, 0)
                : null
            : points(lang, mine - v.value, 0);
          const scope = b.scope === "EU" ? t("outside.scopeEU") : name;
          return (
            <li
              key={b.id}
              className="grid gap-2 py-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,9rem)] sm:items-center sm:gap-4"
              data-testid={`outside-${b.id}`}
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium">
                  {t(`outside.metric.${b.metric}` as Key)} · {scope}
                </span>
                <span className="text-xs text-muted">
                  {t(`outside.note.${b.id}` as Key)}{" "}
                  <a
                    href={v.source.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="underline decoration-dotted underline-offset-2 hover:text-fg"
                  >
                    {v.source.publisher}
                  </a>
                </span>
              </div>
              <div className="relative h-4 w-full" aria-hidden>
                <svg
                  viewBox="0 0 100 16"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-4 w-full overflow-visible"
                >
                  {TICKS.map((x) => (
                    <line
                      key={x}
                      x1={x * 100}
                      x2={x * 100}
                      y1={3}
                      y2={13}
                      stroke="var(--chart-grid)"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                  <line
                    x1={0}
                    x2={100}
                    y1={8}
                    y2={8}
                    stroke="var(--chart-grid)"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <Markers
                  theirs={range ? null : v.value}
                  band={range ? [v.low, v.high] : null}
                  mine={mine}
                />
              </div>
              <p className="flex flex-wrap items-baseline gap-x-3 text-xs sm:justify-end">
                <span>
                  <span className="text-muted">{t("outside.theirs")} </span>
                  <span className="mono">{theirs}</span>
                </span>
                <span>
                  <span className="text-muted">{t("outside.ours")} </span>
                  <span className="mono font-semibold">{pct(lang, mine, 0)}</span>
                </span>
                <span className="text-muted">
                  {gap === null ? t("outside.inside") : t("outside.gap", { value: gap })}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
      {!hasMarket ? (
        <p className="text-xs text-muted">{t("outside.none", { market: name })}</p>
      ) : null}
    </section>
  );
}

/** The two markers, drawn as HTML so the dot and diamond keep their shape at any width. */
function Markers({
  theirs,
  band,
  mine,
}: {
  theirs: number | null;
  band: [number, number] | null;
  mine: number;
}) {
  const at = (x: number) => ({ left: `${Math.min(100, Math.max(0, x * 100))}%` });
  return (
    <div className="pointer-events-none absolute inset-0">
      {band ? (
        <span
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[var(--fg-muted)] opacity-60"
          style={{ left: `${band[0] * 100}%`, width: `${(band[1] - band[0]) * 100}%` }}
        />
      ) : null}
      {theirs !== null ? (
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--fg-muted)] ring-2 ring-[var(--surface)]"
          style={at(theirs)}
        />
      ) : null}
      <span
        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-[var(--accent)] ring-2 ring-[var(--surface)]"
        style={at(mine)}
      />
    </div>
  );
}
