// Scenario studio (plan, "Screens"): start from a saved scenario, add lever changes, see what moves
// in each market, and how much of it each change brings (Shapley). "Use everywhere" makes the
// studio's scenario the one every screen shows. The copilot fills the same list after the planner
// confirms its draft.
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { loadInputs } from "../../data/inputs";
import {
  BUYER_TYPES,
  LEVER_GROUPS,
  MARKETS,
  POWERTRAINS,
  VEHICLE_CLASSES,
  type LeverChange,
  type LeverScope,
  type Market,
} from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import { FORECAST_SCENARIOS, scenarioDiff, type ForecastScenario } from "../../model/forecast";
import { LEVER_IDS, LEVERS, checkChange, type LeverKey } from "../../model/levers";
import { change } from "../../model/scenarios";
import { attribution, type Attribution } from "../../model/studio";
import { Loading } from "../charts/common";
import { points, pct } from "../lib/format";
import { MarketPicker, PageHeader, Segmented } from "../screens/shared";
import { useApp } from "../state/app";
import { useForecast } from "../state/forecast";
import { useStudio } from "../state/studio";
import { describeChange, formatValue, startValue, stepFor } from "./levers";

const inp = loadInputs();
const YEARS = [2028, 2030, 2034] as const;
type ReadYear = (typeof YEARS)[number];

const field =
  "min-h-9 w-full rounded-md border border-line bg-surface px-2 text-sm focus-visible:outline-2";

function AddChange({ onAdd }: { onAdd: (c: LeverChange) => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const [lever, setLever] = useState<LeverKey>("grant-extra");
  const def = LEVERS[lever];
  const [value, setValue] = useState(() => (lever === "grant-extra" ? 3000 : startValue(lever)));
  const [scope, setScope] = useState<LeverScope>({ market: "DE", powertrain: "BEV" });
  const [from, setFrom] = useState(2027);
  const [to, setTo] = useState(2030);

  const pickLever = (id: LeverKey) => {
    setLever(id);
    setValue(startValue(id));
    // Keep only the scope keys the new lever allows.
    setScope((s) =>
      Object.fromEntries(
        Object.entries(s).filter(([k]) => LEVERS[id].scopable.includes(k as keyof LeverScope)),
      ),
    );
  };
  const draft = change(lever, value, scope, [from, to]);
  const problems = checkChange(draft);
  const scopeSelect = <K extends keyof LeverScope>(
    k: K,
    options: readonly NonNullable<LeverScope[K]>[],
    labelKey: Key,
    render: (o: NonNullable<LeverScope[K]>) => string,
  ) =>
    def.scopable.includes(k) ? (
      <label className="flex flex-col gap-1 text-xs text-muted">
        {t(labelKey)}
        <select
          className={field}
          value={(scope[k] as string | undefined) ?? ""}
          onChange={(e) =>
            setScope((s) => {
              const rest = Object.fromEntries(
                Object.entries(s).filter(([key]) => key !== k),
              ) as LeverScope;
              return e.target.value ? { ...rest, [k]: e.target.value } : rest;
            })
          }
          data-testid={`add-${k}`}
        >
          <option value="">{t("studio.all")}</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {render(o)}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-dashed border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (problems.length === 0) onAdd(draft);
      }}
      data-testid="add-change"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-muted sm:col-span-2">
          {t("studio.lever")}
          <select
            className={field}
            value={lever}
            onChange={(e) => pickLever(e.target.value as LeverKey)}
            data-testid="add-lever"
          >
            {LEVER_GROUPS.map((g) => (
              <optgroup key={g} label={t(`leverGroup.${g}` as Key)}>
                {LEVER_IDS.filter((id) => LEVERS[id].group === g).map((id) => (
                  <option key={id} value={id}>
                    {t(`lever.${id}` as Key)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted sm:col-span-2">
          {t("studio.value", { unit: t(`leverUnit.${lever}` as Key) })}
          <input
            type="number"
            className={`${field} mono`}
            min={def.min}
            max={def.max}
            step={stepFor(lever)}
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
            data-testid="add-value"
          />
          <span>
            {t("studio.range", {
              min: formatValue(lang, lever, def.min),
              max: formatValue(lang, lever, def.max),
            })}
          </span>
        </label>
        {scopeSelect("market", MARKETS, "pick.market", (m) => t(`market.${m}` as Key))}
        {scopeSelect("powertrain", POWERTRAINS, "studio.powertrain", (p) => t(`pt.${p}` as Key))}
        {scopeSelect("vehicleClass", VEHICLE_CLASSES, "pick.class", (c) =>
          t(`mapper.class.${c}` as Key),
        )}
        {scopeSelect("buyerType", BUYER_TYPES, "pick.buyer", (b) => t(`buyer.${b}` as Key))}
        <label className="flex flex-col gap-1 text-xs text-muted">
          {t("studio.from")}
          <input
            type="number"
            className={`${field} mono`}
            min={2026}
            max={2040}
            value={from}
            onChange={(e) => setFrom(Number(e.target.value))}
            data-testid="add-from"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          {t("studio.to")}
          <input
            type="number"
            className={`${field} mono`}
            min={2026}
            max={2040}
            value={to}
            onChange={(e) => setTo(Number(e.target.value))}
            data-testid="add-to"
          />
        </label>
      </div>
      {problems.length > 0 ? (
        <p role="alert" className="text-xs text-[var(--warn)]">
          {t("studio.invalid", {
            min: formatValue(lang, lever, def.min),
            max: formatValue(lang, lever, def.max),
          })}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={problems.length > 0}
        className="inline-flex h-9 items-center gap-2 self-start rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
        data-testid="add-submit"
      >
        <Plus size={14} aria-hidden />
        {t("studio.add")}
      </button>
    </form>
  );
}

// Attribution runs one market a few dozen times; keep the result per list version.
const attrCache = new Map<string, Attribution>();

function useAttribution(
  version: number,
  m: Market,
  year: number,
  start: readonly LeverChange[],
  changes: readonly LeverChange[],
): Attribution | null {
  const id = `${version}|${m}|${year}`;
  const [res, setRes] = useState<Attribution | null>(() => attrCache.get(id) ?? null);
  const [shown, setShown] = useState(id);
  if (shown !== id) {
    setShown(id);
    setRes(attrCache.get(id) ?? null);
  }
  useEffect(() => {
    if (attrCache.has(id)) return;
    let live = true;
    const timer = setTimeout(() => {
      const a = attribution(inp, m, year, start, changes);
      attrCache.set(id, a);
      if (live) setRes(a);
    }, 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, m, year, start, changes]);
  return res;
}

export function StudioScreen({ go }: { go: (path: string) => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { start, changes, version, setStart, add, remove } = useStudio();
  const { market, setMarket, scenario, setScenario } = useApp();
  const [year, setYear] = useState<ReadYear>(2030);
  const startDiff = useMemo(() => scenarioDiff(inp, start), [start]);
  const before = useForecast(start);
  const after = useForecast("custom");
  const attr = useAttribution(version, market, year, startDiff, changes);
  const label = (s: ForecastScenario) =>
    s === "base" ? t("scenario.base") : `${s} · ${t(`scenario.${s}` as Key)}`;

  const share = (e: typeof before, m: Market) =>
    e.status === "ready"
      ? (e.data.markets[m].years.find((y) => y.year === year)?.shares.BEV ?? 0)
      : null;
  const maxAbs = Math.max(
    0.005,
    ...(attr?.parts.map((p) => Math.abs(p.points)) ?? []),
    Math.abs((attr?.after ?? 0) - (attr?.before ?? 0)),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("studio.title")} lead={t("studio.lead")} />

      <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <label className="flex max-w-md flex-col gap-1 text-xs text-muted">
          {t("studio.start")}
          <select
            className={field}
            value={start}
            onChange={(e) => setStart(e.target.value as ForecastScenario)}
            data-testid="studio-start"
          >
            {FORECAST_SCENARIOS.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">
            {t("studio.changes", { count: changes.length })}
          </h2>
          {changes.length === 0 ? (
            <p className="text-sm text-muted">{t("studio.empty")}</p>
          ) : (
            <ol className="flex flex-col gap-1" data-testid="studio-changes">
              {changes.map((c, i) => (
                <li
                  key={`${i}-${c.lever}`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="mr-2 text-xs text-muted mono">{i + 1}</span>
                    {describeChange(t, lang, c)}
                  </span>
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:text-fg"
                    aria-label={t("studio.remove", { n: i + 1 })}
                  >
                    <Trash2 size={14} aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
        <AddChange onAdd={add} />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setScenario("custom");
              go("/market");
            }}
            disabled={changes.length === 0}
            className="h-9 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2 disabled:opacity-50"
            data-testid="studio-use"
          >
            {t("studio.use")}
          </button>
          {scenario === "custom" ? (
            <span className="text-xs text-muted">{t("studio.inUse")}</span>
          ) : null}
        </div>
      </section>

      <section
        className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
        aria-labelledby="studio-result-h"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="studio-result-h" className="text-sm font-semibold">
            {t("studio.result", { year })}
          </h2>
          <Segmented
            label={t("studio.readYear")}
            options={YEARS.map(String) as unknown as readonly string[]}
            value={String(year)}
            onChange={(v) => setYear(Number(v) as ReadYear)}
            render={(v) => v}
            testId="studio-year"
          />
        </div>
        {before.status !== "ready" || after.status !== "ready" ? (
          <Loading label={t("state.computing")} />
        ) : (
          <div
            className="chart-scroll"
            tabIndex={0}
            role="region"
            aria-label={t("studio.result", { year })}
          >
            <table
              className="w-full min-w-[480px] border-collapse text-sm"
              data-testid="studio-table"
            >
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="py-2 text-left font-medium">
                    {t("pick.market")}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    {label(start)}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    {t("studio.yours")}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    {t("studio.delta")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {MARKETS.map((m) => {
                  const a = share(before, m) ?? 0;
                  const b = share(after, m) ?? 0;
                  return (
                    <tr key={m} className="border-t border-line">
                      <th scope="row" className="py-1.5 text-left font-normal">
                        {t(`market.${m}` as Key)}
                      </th>
                      <td className="py-1.5 text-right mono">{pct(lang, a, 1)}</td>
                      <td className="py-1.5 text-right mono font-semibold">{pct(lang, b, 1)}</td>
                      <td className="py-1.5 text-right mono">{points(lang, b - a, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 sm:p-5"
        aria-labelledby="studio-attr-h"
        data-testid="studio-attribution"
        data-tour="studio-attribution"
      >
        <div className="flex flex-col gap-1">
          <h2 id="studio-attr-h" className="text-sm font-semibold">
            {t("studio.attr.title", { market: t(`market.${market}` as Key), year })}
          </h2>
          <p className="text-xs text-muted">{t("studio.attr.lead")}</p>
        </div>
        <MarketPicker value={market} onChange={setMarket} />
        {changes.length === 0 ? (
          <p className="text-sm text-muted">{t("studio.attr.empty")}</p>
        ) : !attr ? (
          <Loading label={t("state.computing")} />
        ) : (
          <>
            <p className="text-sm" data-testid="studio-attr-summary">
              {t("studio.attr.summary", {
                total: points(lang, attr.after - attr.before, 1),
                before: pct(lang, attr.before, 1),
                after: pct(lang, attr.after, 1),
              })}
            </p>
            <ul className="flex flex-col gap-2">
              {attr.parts.map((p) => {
                const c = changes[p.index];
                if (!c) return null;
                const w = (Math.abs(p.points) / maxAbs) * 50;
                return (
                  <li
                    key={p.index}
                    className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem] sm:items-center sm:gap-3"
                  >
                    <span className="text-sm">
                      <span className="mr-2 text-xs text-muted mono">{p.index + 1}</span>
                      {t(`lever.${c.lever}` as Key)}
                    </span>
                    <span className="relative h-3 rounded bg-surface-2" aria-hidden>
                      <span className="absolute inset-y-0 left-1/2 w-px bg-[var(--chart-axis)]" />
                      <span
                        className="absolute inset-y-0 rounded"
                        style={{
                          background: p.points >= 0 ? "var(--pt-bev)" : "var(--pt-ice)",
                          left: p.points >= 0 ? "50%" : `${50 - w}%`,
                          width: `${w}%`,
                        }}
                      />
                    </span>
                    <span className="text-right text-sm mono">{points(lang, p.points, 1)}</span>
                  </li>
                );
              })}
            </ul>
            <p className="text-xs text-muted">
              {t(attr.method === "shapley" ? "studio.attr.shapley" : "studio.attr.loo")}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
