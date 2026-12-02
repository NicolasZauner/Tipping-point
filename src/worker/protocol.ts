import type { LeverChange } from "../domain/types";
import type { Forecast, ScenarioKey } from "../model/forecast";

// Messages between the page and the model worker. Plain data only, so the same functions can
// also run on the main thread when a frame refuses workers.

export type SpikeRequest = { kind: "spike"; seed: number; draws: number };
export type SpikeResult = {
  kind: "spike";
  /** Share of seeded standard-normal draws at or below 1; should land near Φ(1) = 0.8413. */
  estimate: number;
  /** The exact value, for comparison. */
  exact: number;
  draws: number;
  millis: number;
  where: "worker" | "main thread";
};

/** A saved scenario by name, or "custom" with its lever list. */
export type ForecastRequest = {
  kind: "forecast";
  id: number;
  scenario: ScenarioKey;
  diff?: readonly LeverChange[];
};
export type ForecastReply =
  | { kind: "forecast"; id: number; ok: true; forecast: Forecast; millis: number }
  | { kind: "forecast"; id: number; ok: false; error: string };
