import ModelWorker from "./model.worker?worker&inline";
import { loadInputs } from "../data/inputs";
import type { LeverChange } from "../domain/types";
import { forecast, forecastFromDiff, type Forecast, type ScenarioKey } from "../model/forecast";
import type { ForecastReply, ForecastRequest, SpikeRequest, SpikeResult } from "./protocol";
import { runSpike } from "./spike";

const WORKER_TIMEOUT_MS = 8000;

/**
 * Runs the spike in a web worker started from a blob: URL. If the frame refuses the worker, or
 * it doesn't answer in time, the same function runs on the main thread, so the page always gets
 * a result and says where it came from.
 */
export function runSpikeAnywhere(req: SpikeRequest): Promise<SpikeResult & { fallback?: string }> {
  return new Promise((resolve) => {
    let worker: Worker | null = null;
    let settled = false;
    const fallback = (why: string) => {
      if (settled) return;
      settled = true;
      worker?.terminate();
      resolve({ ...runSpike(req, "main thread", () => performance.now()), fallback: why });
    };
    try {
      worker = new ModelWorker();
    } catch (e) {
      fallback(e instanceof Error ? e.message : String(e));
      return;
    }
    const timer = setTimeout(() => fallback("no answer from the worker"), WORKER_TIMEOUT_MS);
    worker.onmessage = (ev: MessageEvent<SpikeResult>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker?.terminate();
      resolve(ev.data);
    };
    worker.onerror = (ev) => {
      clearTimeout(timer);
      ev.preventDefault();
      fallback(ev.message || "worker error");
    };
    worker.postMessage(req);
  });
}

// ---- forecasts -------------------------------------------------------------------------------

let forecastWorker: Worker | null | undefined; // undefined = not tried yet, null = refused
let nextId = 1;
const pending = new Map<number, (r: Forecast) => void>();
const FORECAST_TIMEOUT_MS = 20_000;

function mainThreadForecast(
  scenario: ScenarioKey,
  diff: readonly LeverChange[] = [],
): Promise<Forecast> {
  // Yield first so the page can paint its loading state before the synchronous run.
  return new Promise((resolve, reject) =>
    setTimeout(() => {
      try {
        resolve(
          scenario === "custom"
            ? forecastFromDiff(loadInputs(), diff, "custom")
            : forecast(loadInputs(), scenario),
        );
      } catch (e) {
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    }, 0),
  );
}

function getForecastWorker(): Worker | null {
  if (forecastWorker !== undefined) return forecastWorker;
  try {
    const w = new ModelWorker();
    w.onmessage = (ev: MessageEvent<ForecastReply>) => {
      const r = ev.data;
      if (r?.kind !== "forecast") return;
      const done = pending.get(r.id);
      if (!done) return;
      pending.delete(r.id);
      if (r.ok) done(r.forecast);
    };
    w.onerror = (ev) => {
      ev.preventDefault();
      forecastWorker = null;
      w.terminate();
    };
    forecastWorker = w;
  } catch {
    forecastWorker = null;
  }
  return forecastWorker;
}

/** A whole-scenario forecast, in the worker when the frame allows it, else on the main thread
 * (the offline copy on file://). A worker that errors or stays silent falls back too. */
export function runForecast(
  scenario: ScenarioKey,
  diff: readonly LeverChange[] = [],
): Promise<Forecast> {
  const w = getForecastWorker();
  if (!w) return mainThreadForecast(scenario, diff);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    let settled = false;
    const fallback = () => {
      if (settled) return;
      settled = true;
      pending.delete(id);
      forecastWorker = null;
      w.terminate();
      mainThreadForecast(scenario, diff).then(resolve, reject);
    };
    const timer = setTimeout(fallback, FORECAST_TIMEOUT_MS);
    pending.set(id, (f) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(f);
    });
    w.addEventListener("error", fallback, { once: true });
    const req: ForecastRequest = { kind: "forecast", id, scenario, diff: [...diff] };
    w.postMessage(req);
  });
}
