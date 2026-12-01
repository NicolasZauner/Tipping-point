import { useMemo } from "react";
import { loadInputs } from "../../data/inputs";
import { POWERTRAINS, type Powertrain } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import { scenarioDiff } from "../../model/forecast";
import { cellTco, effectiveRatios } from "../../model/resolve";
import type { TcoBreakdown } from "../../model/tco";
import { ChartFrame, PT_VAR, type TableData } from "../charts/common";
import { TcoBars, type TcoRow } from "../charts/TcoBars";
import { TimeChart } from "../charts/TimeChart";
import { dec, eur } from "../lib/format";
import { useApp } from "../state/app";
import { BuyerPicker, ClassPicker, Kpi, MarketPicker, PageHeader } from "./shared";

const inp = loadInputs();
const YEARS = Array.from({ length: 2040 - 2018 + 1 }, (_, i) => 2018 + i);
const COMPONENTS = [
  "price",
  "registrationTax",
  "grant",
  "energy",
  "maintenance",
  "insurance",
  "tax",
  "bik",
  "shield",
  "residual",
] as const satisfies readonly (keyof TcoBreakdown)[];

export function TcoLabScreen() {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { scenario, market, setMarket, cls, setCls, buyer, setBuyer, year, setYear } = useApp();
  const diff = useMemo(() => scenarioDiff(inp, scenario), [scenario]);
  const shownYear = Math.min(2040, Math.max(2018, year));

  const path = useMemo(
    () =>
      YEARS.map((y) => {
        const tco = cellTco(inp, diff, { market, year: y, cls, buyer });
        return { year: y, tco, ratios: effectiveRatios(tco, buyer, 0) };
      }),
    [diff, market, cls, buyer],
  );
  const now = path.find((p) => p.year === shownYear) ?? path[0];
  if (!now) return null;
  const ptLabel = (k: Powertrain) => t(`pt.${k}` as Key);
  const company = buyer === "company";
  const holding = inp.common.holdingYears[company ? "company" : "private"].value;

  const rows: TcoRow[] = [
    ...COMPONENTS.map((c) => ({
      id: c,
      label: t(`tco.c.${c}` as Key),
      values: Object.fromEntries(POWERTRAINS.map((k) => [k, now.tco[k]?.[c] ?? null])) as Record<
        Powertrain,
        number | null
      >,
    })).filter((r) => POWERTRAINS.some((k) => Math.abs(r.values[k] ?? 0) > 0.5)),
    {
      id: "total",
      label: t("tco.c.total"),
      total: true,
      values: Object.fromEntries(POWERTRAINS.map((k) => [k, now.tco[k]?.total ?? null])) as Record<
        Powertrain,
        number | null
      >,
    },
  ];
  const table: TableData = {
    caption: t("tco.chart.components"),
    columns: [t("tco.component"), ...POWERTRAINS.map(ptLabel)],
    rows: rows.map((r) => [
      r.label,
      ...POWERTRAINS.map((k) => (r.values[k] === null ? "–" : eur(lang, r.values[k] ?? 0))),
    ]),
  };
  const ratioTable: TableData = {
    caption: t("tco.chart.ratio"),
    columns: [t("table.year"), ...(["FHEV", "PHEV", "BEV"] as const).map(ptLabel)],
    rows: path.map((p) => [
      p.year,
      ...(["FHEV", "PHEV", "BEV"] as const).map((k) =>
        p.ratios[k] === null ? "–" : dec(lang, p.ratios[k] ?? 0),
      ),
    ]),
  };

  const bevRatio = now.ratios.BEV;
  let parity: number | null = null;
  for (const p of path)
    parity = p.ratios.BEV !== null && (p.ratios.BEV ?? 2) <= 1 ? (parity ?? p.year) : null;
  const ice = now.tco.ICE?.total ?? 0;
  const bev = now.tco.BEV?.total ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("tco.title")} lead={t("tco.lead")}>
        <MarketPicker value={market} onChange={setMarket} />
        <ClassPicker value={cls} onChange={setCls} />
        <BuyerPicker value={buyer} onChange={setBuyer} />
        <label className="flex min-w-[220px] flex-col gap-1 text-sm">
          <span className="text-xs text-muted">{t("tco.yearLabel")}</span>
          <span className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-1.5">
            <input
              type="range"
              min={2018}
              max={2040}
              value={shownYear}
              onChange={(e) => setYear(Number(e.target.value))}
              className="flex-1 accent-[var(--accent)]"
              aria-label={t("tco.yearLabel")}
            />
            <span className="w-11 text-right font-semibold mono">{shownYear}</span>
          </span>
        </label>
      </PageHeader>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="tco-kpis">
        <Kpi
          label={t("tco.kpi.ratio")}
          value={bevRatio === null ? "–" : dec(lang, bevRatio)}
          note={
            bevRatio === null
              ? t("tco.notOffered")
              : bevRatio <= 1
                ? t("tco.kpi.cheaper")
                : t("tco.kpi.dearer")
          }
          testId="kpi-ratio"
        />
        <Kpi
          label={t("tco.kpi.diff", { years: holding })}
          value={now.tco.BEV ? eur(lang, bev - ice) : "–"}
          note={t("tco.kpi.diffNote")}
        />
        <Kpi
          label={t("tco.kpi.parity")}
          value={parity ?? t("overview.noParity")}
          note={t("tco.kpi.parityNote")}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartFrame
          id="chart-tco"
          title={t("tco.chart.components")}
          subtitle={t("tco.chart.componentsSub", { years: holding, year: shownYear })}
          legend={POWERTRAINS.map((k) => ({ id: k, label: ptLabel(k), color: PT_VAR[k] }))}
          table={table}
        >
          <TcoBars
            rows={rows}
            format={(v) => eur(lang, v)}
            ptLabel={ptLabel}
            ariaLabel={t("tco.chart.componentsAria", { ice: eur(lang, ice), bev: eur(lang, bev) })}
          />
        </ChartFrame>
        <ChartFrame
          id="chart-ratio"
          title={t("tco.chart.ratio")}
          subtitle={t("tco.chart.ratioSub")}
          legend={(["BEV", "PHEV", "FHEV"] as const).map((k) => ({
            id: k,
            label: ptLabel(k),
            color: PT_VAR[k],
            kind: "line" as const,
          }))}
          table={ratioTable}
        >
          <TimeChart
            years={YEARS}
            lines={(["FHEV", "PHEV", "BEV"] as const).map((k) => ({
              id: k,
              label: ptLabel(k),
              color: PT_VAR[k],
              values: path.map((p) => p.ratios[k]),
            }))}
            yMin={Math.min(0.6, ...path.flatMap((p) => [p.ratios.BEV ?? 1, p.ratios.PHEV ?? 1]))}
            refValue={{ value: 1, label: t("tco.iceLine") }}
            format={(v) => dec(lang, v)}
            lastObserved={2025}
            annotations={
              parity ? [{ year: parity, label: t("tco.parityMark", { year: parity }) }] : []
            }
            focusYear={shownYear}
            ariaLabel={t("tco.chart.ratioAria", {
              ratio: bevRatio === null ? "–" : dec(lang, bevRatio),
              year: shownYear,
            })}
          />
        </ChartFrame>
      </div>
      <section
        className="rounded-xl border border-line bg-surface p-4 text-sm sm:p-5"
        aria-labelledby="tco-how"
      >
        <h2 id="tco-how" className="mb-2 text-sm font-semibold">
          {t("tco.howTitle")}
        </h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-muted">
          <li>{t(company ? "tco.how.company" : "tco.how.private", { years: holding })}</li>
          <li>{t("tco.how.real")}</li>
          <li>{t(buyer === "private-no-home" ? "tco.how.noHome" : "tco.how.energy")}</li>
          <li>{t("tco.how.sources")}</li>
        </ul>
      </section>
    </div>
  );
}
