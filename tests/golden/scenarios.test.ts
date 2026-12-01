// Golden numbers for the six scenarios. The snapshot file changes only after Nico has reviewed
// the diff (CLAUDE.md). Shares are rounded to 0.1 point so harmless float noise doesn't fail it.
import { expect, it } from "vitest";
import { loadInputs } from "../../src/data/inputs";
import type { Market } from "../../src/domain/types";
import {
  SCENARIOS,
  bonusCliff,
  runScenario,
  seekSpainBonus,
  sensitivity,
} from "../../src/model/scenarios";

const inp = loadInputs();
const pt = (x: number) => Math.round(x * 1000) / 10;

it("scenario outputs match the reviewed snapshot", async () => {
  const out: Record<string, unknown> = {};
  for (const s of SCENARIOS) {
    if (s.kind === "hindcast") {
      out[s.id] = bonusCliff(inp).map((r) => ({
        year: r.year,
        actual: pt(r.actual),
        predicted: pt(r.predicted),
      }));
      continue;
    }
    const r = runScenario(inp, s.id);
    out[s.id] = Object.fromEntries(
      (Object.keys(r) as Market[]).map((m) => [
        m,
        Object.fromEntries(
          [2026, 2030, 2034].map((y) => {
            const sh = r[m]?.find((x) => x.year === y)?.shares;
            return [y, sh ? { BEV: pt(sh.BEV), PHEV: pt(sh.PHEV), FHEV: pt(sh.FHEV) } : null];
          }),
        ),
      ]),
    );
  }
  const seek = seekSpainBonus(inp, 0.2);
  out.S2_goalSeek_20pct =
    seek.status === "ok" ? { status: "ok", euros: Math.round(seek.value / 10) * 10 } : seek;
  out.tornado_DE_2030 = sensitivity(inp, "DE", 2030).map((s) => ({
    id: s.id,
    low: pt(s.atLow),
    high: pt(s.atHigh),
  }));
  await expect(JSON.stringify(out, null, 1) + "\n").toMatchFileSnapshot(
    "./__snapshots__/scenarios.json",
  );
});
