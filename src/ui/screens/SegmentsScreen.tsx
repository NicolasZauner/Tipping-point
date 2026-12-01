import { Info } from "lucide-react";
import groups from "../../data/generated/groups.json";
import { ADOPTER_GROUPS, MARKETS, type AdopterGroup, type Market } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import { thresholds } from "../../model/market";
import { CALIBRATED } from "../../model/scenarios";
import { ChartFrame, type TableData } from "../charts/common";
import { dec, int, pct } from "../lib/format";
import { useApp } from "../state/app";
import { PageHeader } from "./shared";

type GroupPassport = { value: number; low: number; high: number };
const sizes = (m: Market) =>
  groups.markets[m].byMapping.ladder as Record<AdopterGroup, GroupPassport>;

/** Five groups × six markets as a grid of bars with their 95% intervals. One hue (the share is
 * the only thing encoded), value printed beside every bar. */
function GroupGrid({ selected }: { selected: Market }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const max = 0.4;
  return (
    <div className="chart-scroll" tabIndex={0} role="region" aria-label={t("seg.chart.title")}>
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <caption className="sr-only">{t("seg.chart.title")}</caption>
        <thead>
          <tr>
            <th scope="col" className="w-40 pb-2 text-left text-xs font-medium text-muted">
              {t("seg.group")}
            </th>
            {MARKETS.map((m) => (
              <th
                key={m}
                scope="col"
                className={`pb-2 text-left text-xs font-medium ${m === selected ? "text-fg" : "text-muted"}`}
              >
                {t(`market.${m}` as Key)}
                <span className="ml-1 font-normal text-muted mono">
                  n={int(lang, groups.markets[m].n)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ADOPTER_GROUPS.map((g) => (
            <tr key={g} className="border-t border-line">
              <th scope="row" className="py-3 pr-3 text-left align-top font-normal">
                <span className="font-medium">{t(`group.${g}` as Key)}</span>
                <span className="block text-xs text-muted">{t(`group.${g}.answers` as Key)}</span>
              </th>
              {MARKETS.map((m) => {
                const p = sizes(m)[g];
                return (
                  <td key={m} className="py-3 pr-3 align-top">
                    <div className="flex items-center gap-2">
                      <svg width="90" height="14" aria-hidden className="shrink-0">
                        <rect x={0} y={3} width={90} height={8} rx={2} fill="var(--surface-2)" />
                        <rect
                          x={0}
                          y={3}
                          width={(p.value / max) * 90}
                          height={8}
                          rx={2}
                          fill={m === selected ? "var(--accent)" : "var(--fg-muted)"}
                        />
                        <line
                          x1={(p.low / max) * 90}
                          x2={(Math.min(max, p.high) / max) * 90}
                          y1={7}
                          y2={7}
                          stroke="var(--fg)"
                          strokeWidth={1}
                        />
                        <line
                          x1={(p.low / max) * 90}
                          x2={(p.low / max) * 90}
                          y1={4}
                          y2={10}
                          stroke="var(--fg)"
                          strokeWidth={1}
                        />
                        <line
                          x1={(Math.min(max, p.high) / max) * 90}
                          x2={(Math.min(max, p.high) / max) * 90}
                          y1={4}
                          y2={10}
                          stroke="var(--fg)"
                          strokeWidth={1}
                        />
                      </svg>
                      <span className="mono text-xs">{pct(lang, p.value, 0)}</span>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SegmentsScreen() {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { market } = useApp();
  const th = thresholds(CALIBRATED);
  const table: TableData = {
    caption: t("seg.chart.title"),
    columns: [t("seg.group"), ...MARKETS.map((m) => t(`market.${m}` as Key))],
    rows: ADOPTER_GROUPS.map((g) => [
      t(`group.${g}` as Key),
      ...MARKETS.map((m) => {
        const p = sizes(m)[g];
        return `${pct(lang, p.value)} (${pct(lang, p.low)}–${pct(lang, p.high)})`;
      }),
    ]),
  };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("seg.title")} lead={t("seg.lead")} />
      <div
        role="note"
        className="flex gap-3 rounded-xl border border-[var(--warn)] bg-surface p-4 text-sm"
        data-testid="survey-vintage"
      >
        <Info size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--warn)]" />
        <div className="flex flex-col gap-1">
          <strong className="font-semibold">{t("seg.vintage.title")}</strong>
          <span className="text-muted">
            {t("seg.vintage.body", { survey: groups.survey, fieldwork: "10/2023" })}
          </span>
        </div>
      </div>
      <ChartFrame
        id="chart-groups"
        title={t("seg.chart.title")}
        subtitle={t("seg.chart.sub")}
        table={table}
      >
        <GroupGrid selected={market} />
      </ChartFrame>
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          className="rounded-xl border border-line bg-surface p-4 text-sm sm:p-5"
          aria-labelledby="seg-q"
        >
          <h2 id="seg-q" className="mb-2 text-sm font-semibold">
            {t("seg.question.title")}
          </h2>
          <p className="text-muted">{t("seg.question.body")}</p>
          <p className="mt-2 text-muted">{t("seg.question.mapping")}</p>
        </section>
        <section
          className="rounded-xl border border-line bg-surface p-4 text-sm sm:p-5"
          aria-labelledby="seg-th"
        >
          <h2 id="seg-th" className="mb-2 text-sm font-semibold">
            {t("seg.thresholds.title")}
          </h2>
          <p className="mb-3 text-muted">{t("seg.thresholds.body")}</p>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            {ADOPTER_GROUPS.map((g) => (
              <div key={g} className="contents">
                <dt>{t(`group.${g}` as Key)}</dt>
                <dd className="text-right mono">{dec(lang, th[g])}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">{t("seg.thresholds.note")}</p>
        </section>
      </div>
      <p className="text-xs text-muted">{t("seg.credit")}</p>
    </div>
  );
}
