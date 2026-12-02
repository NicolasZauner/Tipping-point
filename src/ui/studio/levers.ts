// How the studio and the copilot show lever changes: a starting value for a new change, the
// value in its own unit, and the scope in words. The catalogue itself lives in src/model/levers.
import { loadInputs } from "../../data/inputs";
import type { LeverChange, LeverScope } from "../../domain/types";
import { formatNumber, type Key, type Lang } from "../../i18n";
import { LEVERS, type LeverKey } from "../../model/levers";
import { CALIBRATED } from "../../model/scenarios";

const inp = loadInputs();

/** Where a new change starts: the neutral value, or the base value for "set" levers. */
export function startValue(id: LeverKey): number {
  const def = LEVERS[id];
  if (!Number.isNaN(def.neutral)) return def.neutral;
  switch (id) {
    case "ets2-price":
      return inp.common.ets2.pricePerTonne.value;
    case "no-home-hurdle":
      return Math.round(CALIBRATED.hurdle * 100) / 100;
    case "zero-emission-year":
      return 2035;
    case "market-growth":
      return 0;
    default:
      return def.min;
  }
}

/** Step for the value input, by unit. */
export function stepFor(id: LeverKey): number {
  switch (id) {
    case "grant-extra":
      return 500;
    case "ets2-price":
      return 5;
    case "zero-emission-year":
      return 1;
    case "residual-shift":
    case "market-growth":
      return 0.005;
    default:
      return 0.05;
  }
}

/** A lever value as a planner reads it: "× 0.85", "€3,000", "+5 pts", "2.0%", "2040". */
export function formatValue(lang: Lang, id: LeverKey, v: number): string {
  const def = LEVERS[id];
  switch (id) {
    case "grant-extra":
      return `€${formatNumber(lang, v, 0)}`;
    case "ets2-price":
      return `€${formatNumber(lang, v, 0)}/t`;
    case "zero-emission-year":
      return String(v);
    case "residual-shift":
      return `${v >= 0 ? "+" : "−"}${formatNumber(lang, Math.abs(v) * 100, 1)} pts`;
    case "market-growth":
      return `${formatNumber(lang, v * 100, 1)}%`;
    case "no-home-hurdle":
      return `+${formatNumber(lang, v, 2)}`;
    default:
      return def.kind === "factor" ? `× ${formatNumber(lang, v, 2)}` : formatNumber(lang, v, 2);
  }
}

/** The scope in words, e.g. "Germany · BEV · company". */
export function formatScope(t: (k: Key) => string, scope: LeverScope): string {
  const parts = [
    scope.market ? t(`market.${scope.market}` as Key) : t("studio.allMarkets"),
    scope.vehicleClass ? t(`mapper.class.${scope.vehicleClass}` as Key) : null,
    scope.powertrain ? t(`pt.${scope.powertrain}` as Key) : null,
    scope.buyerType ? t(`buyer.${scope.buyerType}` as Key) : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

export function describeChange(
  t: (k: Key, v?: Record<string, string | number>) => string,
  lang: Lang,
  c: LeverChange,
): string {
  const id = c.lever as LeverKey;
  return `${t(`lever.${id}` as Key)}: ${formatValue(lang, id, c.to)} · ${formatScope(t, c.scope)} · ${c.years[0]}–${c.years[1]}`;
}
