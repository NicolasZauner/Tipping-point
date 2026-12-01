// Forecast cache: one whole-scenario run per scenario, computed once (in the worker when the
// frame allows) and shared by every screen.
import { useEffect } from "react";
import { create } from "zustand";
import type { Forecast, ForecastScenario } from "../../model/forecast";
import { runForecast } from "../../worker/client";

type Entry =
  { status: "loading" } | { status: "ready"; data: Forecast } | { status: "error"; error: string };

type CacheState = {
  entries: Partial<Record<ForecastScenario, Entry>>;
  load: (s: ForecastScenario) => void;
};

export const useForecastCache = create<CacheState>((set, get) => ({
  entries: {},
  load: (s) => {
    const cur = get().entries[s];
    if (cur && cur.status !== "error") return;
    set((st) => ({ entries: { ...st.entries, [s]: { status: "loading" } } }));
    runForecast(s).then(
      (data) => set((st) => ({ entries: { ...st.entries, [s]: { status: "ready", data } } })),
      (e: unknown) =>
        set((st) => ({
          entries: {
            ...st.entries,
            [s]: { status: "error", error: e instanceof Error ? e.message : String(e) },
          },
        })),
    );
  },
}));

/** The forecast for a scenario; starts the run on first use. */
export function useForecast(s: ForecastScenario): Entry {
  const entry = useForecastCache((st) => st.entries[s]);
  const load = useForecastCache((st) => st.load);
  useEffect(() => {
    load(s);
  }, [s, load]);
  return entry ?? { status: "loading" };
}
