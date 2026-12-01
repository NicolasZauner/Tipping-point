// Shared view state: what the planner is looking at. Results are never stored here; they come
// from the forecast cache (forecast.ts) and are derived per render.
import { create } from "zustand";
import type { BuyerType, Market, VehicleClass } from "../../domain/types";
import type { ForecastScenario } from "../../model/forecast";
import { readStored, writeStored } from "../../platform/storage";

export type Theme = "system" | "light" | "dark";
const THEME_KEY = "tipping-point:theme";

function initialTheme(): Theme {
  const t = readStored<unknown>(THEME_KEY, "system");
  return t === "light" || t === "dark" ? t : "system";
}

export function applyTheme(t: Theme) {
  if (typeof document === "undefined") return;
  if (t === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
}

type AppState = {
  scenario: ForecastScenario;
  market: Market;
  /** The year the overview and the TCO lab look at. */
  year: number;
  cls: VehicleClass;
  buyer: BuyerType;
  theme: Theme;
  setScenario: (s: ForecastScenario) => void;
  setMarket: (m: Market) => void;
  setYear: (y: number) => void;
  setCls: (c: VehicleClass) => void;
  setBuyer: (b: BuyerType) => void;
  setTheme: (t: Theme) => void;
};

export const useApp = create<AppState>((set) => ({
  scenario: "base",
  market: "DE",
  year: 2030,
  cls: "medium",
  buyer: "private-home",
  theme: initialTheme(),
  setScenario: (scenario) => set({ scenario }),
  setMarket: (market) => set({ market }),
  setYear: (year) => set({ year }),
  setCls: (cls) => set({ cls }),
  setBuyer: (buyer) => set({ buyer }),
  setTheme: (theme) => {
    writeStored(THEME_KEY, theme);
    applyTheme(theme);
    set({ theme });
  },
}));
