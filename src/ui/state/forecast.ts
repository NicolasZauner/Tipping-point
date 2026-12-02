// Forecast cache: one whole-scenario run per scenario, computed once (in the worker when the
// frame allows) and shared by every screen.
import { useEffect } from "react";
import { create } from "zustand";
import type { LeverChange } from "../../domain/types";
import type { Forecast, ScenarioKey } from "../../model/forecast";
import { runForecast } from "../../worker/client";
import { diffFor, useStudio } from "./studio";

export type Entry =
  { status: "loading" } | { status: "ready"; data: Forecast } | { status: "error"; error: string };

type CacheState = {
  /** Keyed by scenario; the studio's runs by "custom:<version>". */
  entries: Partial<Record<string, Entry>>;
  load: (key: string, scenario: ScenarioKey, diff?: readonly LeverChange[]) => void;
};

export const useForecastCache = create<CacheState>((set, get) => ({
  entries: {},
  load: (key, scenario, diff) => {
    const cur = get().entries[key];
    if (cur && cur.status !== "error") return;
    set((st) => ({ entries: { ...st.entries, [key]: { status: "loading" } } }));
    runForecast(scenario, diff).then(
      (data) => set((st) => ({ entries: { ...st.entries, [key]: { status: "ready", data } } })),
      (e: unknown) =>
        set((st) => ({
          entries: {
            ...st.entries,
            [key]: { status: "error", error: e instanceof Error ? e.message : String(e) },
          },
        })),
    );
  },
}));

/** The forecast for a scenario (the studio's when "custom"); starts the run on first use. */
export function useForecast(s: ScenarioKey): Entry {
  const version = useStudio((st) => st.version);
  const key = s === "custom" ? `custom:${version}` : s;
  const entry = useForecastCache((st) => st.entries[key]);
  const load = useForecastCache((st) => st.load);
  useEffect(() => {
    load(key, s, s === "custom" ? diffFor("custom", useStudio.getState()) : undefined);
  }, [key, s, load]);
  return entry ?? { status: "loading" };
}
