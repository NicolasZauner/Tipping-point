// Number formatting by language. Shares are fractions in [0, 1]; money is real 2025 euros.
import type { Lang } from "../../i18n";

const loc = (lang: Lang) => (lang === "de" ? "de-DE" : "en-GB");

export function pct(lang: Lang, x: number, digits = 1): string {
  return new Intl.NumberFormat(loc(lang), {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(x);
}

export function eur(lang: Lang, x: number): string {
  return new Intl.NumberFormat(loc(lang), {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(x);
}

export function int(lang: Lang, x: number): string {
  return new Intl.NumberFormat(loc(lang), { maximumFractionDigits: 0 }).format(x);
}

/** 1.2 m, 845 k: compact counts for axes and tiles. */
export function compact(lang: Lang, x: number): string {
  return new Intl.NumberFormat(loc(lang), {
    notation: "compact",
    maximumFractionDigits: x >= 1e6 ? 1 : 0,
  }).format(x);
}

export function dec(lang: Lang, x: number, digits = 2): string {
  return new Intl.NumberFormat(loc(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(x);
}

/** Signed points: +3.1 pts / −0.4 pts. */
export function points(lang: Lang, x: number, digits = 1): string {
  const v = new Intl.NumberFormat(loc(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: "exceptZero",
  }).format(x * 100);
  return v.replace("-", "−");
}
