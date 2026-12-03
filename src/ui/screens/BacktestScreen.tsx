// Backtest (plan, "Screens"): how the model did on years it hadn't seen. The model is refitted on
// data up to each origin year (2021 to 2025) and forecasts one and two years ahead, fed the
// prices, grants and taxes that actually happened; two simple rules are the yardstick. Numbers
// come from src/data/generated/calibration.json, the same file docs/calibration-results.md is
// written from, and the bonus cliff is rerun live from the fit to 2023.
import { useMemo } from "react";
import calibration from "../../data/generated/calibration.json";
import { loadInputs } from "../../data/inputs";
import { MARKETS, type Market } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import { bonusCliff } from "../../model/scenarios";
import { ChartFrame } from "../charts/common";
import { TimeChart } from "../charts/TimeChart";
import { pct, points } from "../lib/format";
import { useApp } from "../state/app";
import { Kpi, MarketPicker, PageHeader } from "./shared";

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
type Mae = { model: number; naiveLast: number; naiveTrend?: number };
const cal = calibration as unknown as {
  backtest: {
    rows: Row[];
    summary: Mae & {
      recent: Mae;
      byMarket: Record<string, Mae>;
      recentByMarket: Record<string, Mae>;
    };
  };
};
const inp = loadInputs();
const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

export function BacktestScreen() {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { market, setMarket } = useApp();
  const s = cal.backtest.summary;
  const bev = cal.backtest.rows.filter((r) => r.key === "BEV");
  const cliff = useMemo(() => bonusCliff(inp), []);
  const name = (m: string) => t(`market.${m}` as Key);
  const pts = (x: number) =>
    `${new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(x * 100)}`;

  const oneAhead = (m: Market, pick: (r: Row) => number) =>
    YEARS.map((y) => {
      const r = bev.find((x) => x.market === m && x.year === y && x.origin === y - 1);
      return r ? pick(r) : null;
    });
  const actual = YEARS.map((y) => {
    const r = bev.find((x) => x.market === market && x.year === y);
    return r ? r.actual : null;
  });
  const modelLine = oneAhead(market, (r) => r.model);
  const lastLine = oneAhead(market, (r) => r.naiveLast);
  const oos = bev.filter((r) => r.origin === 2025 && r.year === 2026);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("bt.title")} lead={t("bt.lead")} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi
          label={t("bt.kpi.model")}
          value={t("bt.pts", { value: pts(s.model) })}
          note={t("bt.kpi.modelNote")}
          testId="bt-model"
        />
        <Kpi
          label={t("bt.kpi.last")}
          value={t("bt.pts", { value: pts(s.naiveLast) })}
          note={t("bt.kpi.lastNote")}
        />
        <Kpi
          label={t("bt.kpi.recent")}
          value={t("bt.pts", { value: pts(s.recent.model) })}
          note={t("bt.kpi.recentNote", { last: pts(s.recent.naiveLast) })}
        />
      </div>

      <MarketPicker value={market} onChange={setMarket} />

      <ChartFrame
        title={t("bt.chart.title", { market: name(market) })}
        subtitle={t("bt.chart.sub")}
        legend={[
          { id: "actual", label: t("bt.series.actual"), color: "var(--pt-bev)", kind: "line" },
          { id: "model", label: t("bt.series.model"), color: "var(--accent)", kind: "dash" },
          { id: "last", label: t("bt.series.last"), color: "var(--pt-ice)", kind: "dash" },
        ]}
        table={{
          caption: t("bt.chart.title", { market: name(market) }),
          columns: [
            t("bt.col.year"),
            t("bt.series.actual"),
            t("bt.series.model"),
            t("bt.series.last"),
          ],
          rows: YEARS.map((y, i) => [
            String(y),
            actual[i] === null ? "–" : pct(lang, actual[i] ?? 0, 1),
            modelLine[i] === null ? "–" : pct(lang, modelLine[i] ?? 0, 1),
            lastLine[i] === null ? "–" : pct(lang, lastLine[i] ?? 0, 1),
          ]),
        }}
      >
        <TimeChart
          years={YEARS}
          lines={[
            { id: "actual", label: t("bt.series.actual"), color: "var(--pt-bev)", values: actual },
            {
              id: "model",
              label: t("bt.series.model"),
              color: "var(--accent)",
              values: modelLine,
              kind: "dash",
            },
            {
              id: "last",
              label: t("bt.series.last"),
              color: "var(--pt-ice)",
              values: lastLine,
              kind: "dash",
            },
          ]}
          format={(v) => pct(lang, v, 1)}
          axisFormat={(v) => pct(lang, v, 0)}
          ariaLabel={t("bt.chart.aria", { market: name(market) })}
          height={280}
        />
      </ChartFrame>

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
          aria-labelledby="bt-cliff"
          data-testid="bt-cliff"
          data-tour="bt-cliff"
        >
          <h2 id="bt-cliff" className="text-sm font-semibold">
            {t("bt.cliff.title")}
          </h2>
          <p className="text-sm text-muted">{t("bt.cliff.lead")}</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="py-1 text-left font-medium">
                  {t("bt.col.year")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.series.actual")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.cliff.model")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.series.last")}
                </th>
              </tr>
            </thead>
            <tbody>
              {cliff.map((r) => (
                <tr key={r.year} className="border-t border-line">
                  <th scope="row" className="py-1 text-left font-normal mono">
                    {r.year}
                  </th>
                  <td className="py-1 text-right mono">{pct(lang, r.actual, 1)}</td>
                  <td className="py-1 text-right mono font-semibold">
                    {pct(lang, r.predicted, 1)}
                  </td>
                  <td className="py-1 text-right mono">{pct(lang, r.naiveLast, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
          aria-labelledby="bt-oos"
        >
          <h2 id="bt-oos" className="text-sm font-semibold">
            {t("bt.oos.title")}
          </h2>
          <p className="text-sm text-muted">{t("bt.oos.lead")}</p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="py-1 text-left font-medium">
                  {t("pick.market")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.series.actual")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.series.model")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.col.miss")}
                </th>
              </tr>
            </thead>
            <tbody>
              {MARKETS.map((m) => {
                const r = oos.find((x) => x.market === m);
                return r ? (
                  <tr key={m} className="border-t border-line">
                    <th scope="row" className="py-1 text-left font-normal">
                      {name(m)}
                    </th>
                    <td className="py-1 text-right mono">{pct(lang, r.actual, 1)}</td>
                    <td className="py-1 text-right mono">{pct(lang, r.model, 1)}</td>
                    <td className="py-1 text-right mono">{points(lang, r.model - r.actual, 1)}</td>
                  </tr>
                ) : null;
              })}
            </tbody>
          </table>
        </section>
      </div>

      <section
        className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
        aria-labelledby="bt-markets"
      >
        <h2 id="bt-markets" className="text-sm font-semibold">
          {t("bt.markets.title")}
        </h2>
        <div className="chart-scroll" tabIndex={0} role="region" aria-labelledby="bt-markets">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="py-1 text-left font-medium">
                  {t("pick.market")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.col.model")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.col.last")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.col.recentModel")}
                </th>
                <th scope="col" className="py-1 text-right font-medium">
                  {t("bt.col.recentLast")}
                </th>
              </tr>
            </thead>
            <tbody>
              {MARKETS.map((m) => {
                const a = s.byMarket[m];
                const r = s.recentByMarket[m];
                return a && r ? (
                  <tr key={m} className="border-t border-line">
                    <th scope="row" className="py-1 text-left font-normal">
                      {name(m)}
                    </th>
                    <td className="py-1 text-right mono">{pts(a.model)}</td>
                    <td className="py-1 text-right mono">{pts(a.naiveLast)}</td>
                    <td className="py-1 text-right mono font-semibold">{pts(r.model)}</td>
                    <td className="py-1 text-right mono">{pts(r.naiveLast)}</td>
                  </tr>
                ) : null;
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">{t("bt.markets.note")}</p>
      </section>
    </div>
  );
}
