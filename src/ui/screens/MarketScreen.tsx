import * as Tabs from "@radix-ui/react-tabs";
import { useLang, useT, type Key } from "../../i18n";
import type { MarketForecast } from "../../model/forecast";
import { ChartFrame, Loading, PT_VAR, STACK, ptLegend, type TableData } from "../charts/common";
import { TimeChart, type TimeSeries } from "../charts/TimeChart";
import { compact, dec, int, pct } from "../lib/format";
import { useApp } from "../state/app";
import { useForecast } from "../state/forecast";
import { BriefButton } from "../ai/Brief";
import { OutsideView } from "./OutsideView";
import {
  CO2_TARGET_2020,
  CO2_TARGET_2025,
  CO2_TARGET_2030,
  Kpi,
  MarketPicker,
  PageHeader,
} from "./shared";

// Headline years stop before the 2035 rule; the step to 100% BEV is law, not demand.
const HEADLINE_TO = 2034;

export function MarketScreen() {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { scenario, market, setMarket } = useApp();
  const entry = useForecast(scenario);
  const base = useForecast("base");
  const name = t(`market.${market}` as Key);

  const header = (
    <PageHeader title={t("market.title", { market: name })} lead={t("market.lead")}>
      <MarketPicker value={market} onChange={setMarket} />
    </PageHeader>
  );
  if (entry.status !== "ready")
    return (
      <div className="flex flex-col gap-6">
        {header}
        {entry.status === "error" ? (
          <p role="alert">{t("state.error", { error: entry.error })}</p>
        ) : (
          <Loading label={t("state.computing")} />
        )}
      </div>
    );

  const mf: MarketForecast = entry.data.markets[market];
  const baseMf = scenario !== "base" && base.status === "ready" ? base.data.markets[market] : null;
  const rows = mf.years.filter((r) => r.year <= HEADLINE_TO);
  const years = rows.map((r) => r.year);
  const y = (yr: number) => mf.years.find((r) => r.year === yr);
  const ptLabel = (k: string) => t(`pt.${k}` as Key);

  const annotations = [
    ...(market === "DE" ? [{ year: 2023, label: t("market.note.bonusEnd") }] : []),
  ];

  const shareAreas: TimeSeries[] = STACK.map((k) => ({
    id: k,
    label: ptLabel(k),
    color: PT_VAR[k],
    values: rows.map((r) => r.shares[k]),
  }));
  // BEV is the top band, so its lower edge sits at 1 − BEV share. The base scenario's edge is
  // drawn there as a dashed line: the gap to the band is the scenario's effect on BEV.
  const baseLine: TimeSeries[] = baseMf
    ? [
        {
          id: "base-bev",
          label: t("market.baseBev"),
          color: "var(--fg)",
          kind: "dash",
          values: baseMf.years.filter((r) => r.year <= HEADLINE_TO).map((r) => 1 - r.shares.BEV),
        },
      ]
    : [];

  const shareTable: TableData = {
    caption: t("market.tab.shares"),
    columns: [t("table.year"), ...[...STACK].reverse().map(ptLabel)],
    rows: rows.map((r) => [
      `${r.year}${r.observed ? "" : " *"}`,
      ...[...STACK].reverse().map((k) => pct(lang, r.shares[k])),
    ]),
  };
  const volTable: TableData = {
    caption: t("market.tab.volumes"),
    columns: [t("table.year"), ...[...STACK].reverse().map(ptLabel), t("table.total")],
    rows: rows.map((r) => [
      `${r.year}${r.observed ? "" : " *"}`,
      ...[...STACK].reverse().map((k) => int(lang, r.volumes[k])),
      int(lang, r.total),
    ]),
  };
  const stock = mf.stock;
  const stockTable: TableData = {
    caption: t("market.tab.fleet"),
    columns: [
      t("table.year"),
      ...[...STACK].reverse().map(ptLabel),
      t("market.fleetTotal"),
      t("market.afir"),
    ],
    rows: stock.map((s) => [
      `${s.year}${s.year > 2026 ? " *" : ""}`,
      ...[...STACK].reverse().map((k) => pct(lang, s.shares[k])),
      compact(lang, s.total),
      `${dec(lang, s.afirKw / 1e6, 1)} GW`,
    ]),
  };
  const co2Table: TableData = {
    caption: t("market.tab.co2"),
    columns: [t("table.year"), t("market.co2"), ...(baseMf ? [t("market.co2Base")] : [])],
    rows: rows.map((r) => [
      `${r.year}${r.observed ? "" : " *"}`,
      int(lang, r.fleetCo2),
      ...(baseMf ? [int(lang, baseMf.years.find((b) => b.year === r.year)?.fleetCo2 ?? 0)] : []),
    ]),
  };

  const b26 = y(2026)?.shares.BEV ?? 0;
  const b30 = y(2030)?.shares.BEV ?? 0;
  const b34 = y(2034)?.shares.BEV ?? 0;
  const co230 = y(2030)?.fleetCo2 ?? 0;
  const baseB30 = baseMf?.years.find((r) => r.year === 2030)?.shares.BEV;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        {header}
        <div>
          <BriefButton
            forecast={entry.data}
            market={market}
            scenarioName={
              scenario === "base" ? t("scenario.base") : t(`scenario.${scenario}` as Key)
            }
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="market-kpis">
        <Kpi
          label={t("market.kpi.bev2026")}
          value={pct(lang, b26)}
          note={t("market.kpi.observed")}
        />
        <Kpi
          label={t("market.kpi.bev2030")}
          value={pct(lang, b30)}
          note={
            baseB30 !== undefined
              ? t("market.kpi.vsBase", { value: pct(lang, baseB30) })
              : t("market.kpi.forecast")
          }
          testId="kpi-bev2030"
        />
        <Kpi
          label={t("market.kpi.bev2034")}
          value={pct(lang, b34)}
          note={t("market.kpi.before2035")}
        />
        <Kpi
          label={t("market.kpi.co2")}
          value={`${int(lang, co230)} g/km`}
          note={t("market.kpi.co2note", { target: dec(lang, CO2_TARGET_2030, 1) })}
        />
      </div>

      <Tabs.Root defaultValue="shares" className="flex flex-col gap-4">
        <Tabs.List
          aria-label={t("market.tabs")}
          className="flex w-fit flex-wrap gap-1 rounded-lg border border-line bg-surface p-1"
        >
          {(["shares", "volumes", "fleet", "co2"] as const).map((k) => (
            <Tabs.Trigger
              key={k}
              value={k}
              className="min-h-9 rounded-md px-3 text-sm text-muted hover:text-fg data-[state=active]:bg-surface-2 data-[state=active]:font-medium data-[state=active]:text-fg"
            >
              {t(`market.tab.${k}` as Key)}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="shares" className="outline-none">
          <ChartFrame
            tour="market-chart"
            id="chart-shares"
            title={t("market.chart.shares", { market: name })}
            subtitle={t("market.chart.sharesSub")}
            legend={[
              ...ptLegend(t),
              ...(baseMf
                ? [
                    {
                      id: "base",
                      label: t("market.baseBev"),
                      color: "var(--fg)",
                      kind: "dash" as const,
                    },
                  ]
                : []),
            ]}
            table={shareTable}
          >
            <TimeChart
              years={years}
              areas={shareAreas}
              lines={baseLine}
              yMax={1}
              format={(v) => pct(lang, v)}
              axisFormat={(v) => pct(lang, v, 0)}
              lastObserved={2026}
              annotations={annotations}
              ariaLabel={t("market.chart.sharesAria", {
                market: name,
                b26: pct(lang, b26),
                b30: pct(lang, b30),
              })}
            />
          </ChartFrame>
          {baseLine[0] ? <p className="mt-2 text-xs text-muted">{t("market.baseNote")}</p> : null}
        </Tabs.Content>

        <Tabs.Content value="volumes" className="outline-none">
          <ChartFrame
            id="chart-volumes"
            title={t("market.chart.volumes", { market: name })}
            subtitle={t("market.chart.volumesSub")}
            legend={ptLegend(t)}
            table={volTable}
          >
            <TimeChart
              years={years}
              areas={STACK.map((k) => ({
                id: k,
                label: ptLabel(k),
                color: PT_VAR[k],
                values: rows.map((r) => r.volumes[k]),
              }))}
              format={(v) => compact(lang, v)}
              lastObserved={2026}
              annotations={annotations}
              ariaLabel={t("market.chart.volumesAria", { market: name })}
            />
          </ChartFrame>
        </Tabs.Content>

        <Tabs.Content value="fleet" className="flex flex-col gap-4 outline-none">
          <ChartFrame
            id="chart-fleet"
            title={t("market.chart.fleet", { market: name })}
            subtitle={t("market.chart.fleetSub")}
            legend={ptLegend(t)}
            table={stockTable}
          >
            <TimeChart
              years={stock.map((s) => s.year)}
              areas={STACK.map((k) => ({
                id: k,
                label: ptLabel(k),
                color: PT_VAR[k],
                values: stock.map((s) => s.shares[k]),
              }))}
              yMax={1}
              format={(v) => pct(lang, v)}
              axisFormat={(v) => pct(lang, v, 0)}
              lastObserved={2026}
              annotations={[{ year: 2035, label: t("market.note.zev") }]}
              ariaLabel={t("market.chart.fleetAria", { market: name })}
            />
          </ChartFrame>
          <ChartFrame
            id="chart-afir"
            title={t("market.chart.afir", { market: name })}
            subtitle={t("market.chart.afirSub")}
            table={stockTable}
          >
            <TimeChart
              years={stock.map((s) => s.year)}
              lines={[
                {
                  id: "afir",
                  label: t("market.afirShort"),
                  color: "var(--pt-bev)",
                  values: stock.map((s) => s.afirKw / 1e6),
                },
              ]}
              format={(v) => `${dec(lang, v, 1)} GW`}
              axisFormat={(v) => `${dec(lang, v, 0)} GW`}
              lastObserved={2026}
              height={220}
              ariaLabel={t("market.chart.afirAria", { market: name })}
            />
          </ChartFrame>
        </Tabs.Content>

        <Tabs.Content value="co2" className="outline-none">
          <ChartFrame
            id="chart-co2"
            title={t("market.chart.co2", { market: name })}
            subtitle={t("market.chart.co2Sub")}
            legend={[
              { id: "co2", label: t("market.co2"), color: "var(--accent)", kind: "line" },
              ...(baseMf
                ? [
                    {
                      id: "base",
                      label: t("market.co2Base"),
                      color: "var(--fg)",
                      kind: "dash" as const,
                    },
                  ]
                : []),
              { id: "target", label: t("market.target"), color: "var(--fg)", kind: "dash" },
            ]}
            table={co2Table}
          >
            <TimeChart
              years={years}
              lines={[
                {
                  id: "co2",
                  label: t("market.co2Short"),
                  color: "var(--accent)",
                  values: rows.map((r) => r.fleetCo2),
                },
                ...(baseMf
                  ? [
                      {
                        id: "co2-base",
                        label: t("market.baseShort"),
                        color: "var(--fg)",
                        kind: "dash" as const,
                        values: baseMf.years
                          .filter((r) => r.year <= HEADLINE_TO)
                          .map((r) => r.fleetCo2),
                      },
                    ]
                  : []),
              ]}
              steps={[
                {
                  from: 2020,
                  to: 2024.99,
                  value: CO2_TARGET_2020,
                  label: t("market.targetLabel", { value: dec(lang, CO2_TARGET_2020, 1) }),
                },
                {
                  from: 2025,
                  to: 2029.99,
                  value: CO2_TARGET_2025,
                  label: t("market.targetLabel", { value: dec(lang, CO2_TARGET_2025, 1) }),
                },
                {
                  from: 2030,
                  to: 2034.99,
                  value: CO2_TARGET_2030,
                  label: t("market.targetLabel", { value: dec(lang, CO2_TARGET_2030, 1) }),
                },
              ]}
              format={(v) => `${int(lang, v)} g/km`}
              axisFormat={(v) => int(lang, v)}
              lastObserved={2026}
              ariaLabel={t("market.chart.co2Aria", { market: name, value: int(lang, co230) })}
            />
          </ChartFrame>
          <p className="mt-2 max-w-prose text-xs text-muted">{t("market.co2Note")}</p>
        </Tabs.Content>
      </Tabs.Root>

      <OutsideView forecast={entry.data} market={market} />

      <section className="grid gap-3 text-sm md:grid-cols-3" aria-label={t("market.readingNotes")}>
        {(["read1", "read2", "read3"] as const).map((k) => (
          <p key={k} className="rounded-xl border border-line bg-surface p-4 text-muted">
            {t(`market.${k}` as Key)}
          </p>
        ))}
      </section>
      <p className="text-xs text-muted">{t("table.asterisk")}</p>
    </div>
  );
}
