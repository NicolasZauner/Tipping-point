/// <reference lib="webworker" />
import { loadInputs } from "../data/inputs";
import { forecast, forecastFromDiff } from "../model/forecast";
import type { ForecastReply, ForecastRequest, SpikeRequest } from "./protocol";
import { runSpike } from "./spike";

// Entry point for heavy model runs: the P1 spike and whole-scenario forecasts.
self.onmessage = (event: MessageEvent<SpikeRequest | ForecastRequest>) => {
  const req = event.data;
  if (req?.kind === "spike") {
    self.postMessage(runSpike(req, "worker", () => performance.now()));
  } else if (req?.kind === "forecast") {
    const t0 = performance.now();
    let reply: ForecastReply;
    try {
      reply = {
        kind: "forecast",
        id: req.id,
        ok: true,
        forecast:
          req.scenario === "custom"
            ? forecastFromDiff(loadInputs(), req.diff ?? [], "custom")
            : forecast(loadInputs(), req.scenario),
        millis: performance.now() - t0,
      };
    } catch (e) {
      reply = {
        kind: "forecast",
        id: req.id,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
    self.postMessage(reply);
  }
};
