// The studio's own scenario ("custom"): a saved scenario to start from plus the planner's lever
// changes. The copilot writes here too, after the planner confirms its changes. Each edit bumps
// `version`, which keys the forecast cache, so a changed list is never served a stale run.
import { useMemo } from "react";
import { create } from "zustand";
import { loadInputs } from "../../data/inputs";
import type { LeverChange } from "../../domain/types";
import { scenarioDiff, type ForecastScenario, type ScenarioKey } from "../../model/forecast";

type StudioState = {
  start: ForecastScenario;
  changes: LeverChange[];
  version: number;
  setStart: (s: ForecastScenario) => void;
  add: (c: LeverChange) => void;
  remove: (index: number) => void;
  replace: (changes: LeverChange[], start?: ForecastScenario) => void;
};

export const useStudio = create<StudioState>((set) => ({
  start: "base",
  changes: [],
  version: 0,
  setStart: (start) => set((s) => ({ start, version: s.version + 1 })),
  add: (c) => set((s) => ({ changes: [...s.changes, c], version: s.version + 1 })),
  remove: (i) =>
    set((s) => ({ changes: s.changes.filter((_, j) => j !== i), version: s.version + 1 })),
  replace: (changes, start) =>
    set((s) => ({ changes, start: start ?? s.start, version: s.version + 1 })),
}));

const inp = loadInputs();

/** The lever list behind a scenario key: a saved scenario's, or the studio's. */
export function diffFor(
  key: ScenarioKey,
  studio: Pick<StudioState, "start" | "changes">,
): LeverChange[] {
  if (key !== "custom") return scenarioDiff(inp, key);
  return [...scenarioDiff(inp, studio.start), ...studio.changes];
}

/** The current scenario's lever list, following the studio when it is "custom". */
export function useScenarioDiff(key: ScenarioKey): LeverChange[] {
  const start = useStudio((s) => s.start);
  const changes = useStudio((s) => s.changes);
  return useMemo(() => diffFor(key, { start, changes }), [key, start, changes]);
}
