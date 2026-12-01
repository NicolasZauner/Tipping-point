import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { gaussHermite, groupShares, type ChoiceParams, type Offer } from "../../src/model/choice";
import { normalCdf } from "../../src/model/normal";
import { POWERTRAINS } from "../../src/domain/types";

const crisp: ChoiceParams = {
  novelty: { ICE: 0, FHEV: 0.2, PHEV: 0.6, BEV: 1 },
  appeal: { ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 },
  tau: 0,
};
const soft: ChoiceParams = {
  ...crisp,
  tau: 0.03,
  appeal: { ICE: 0, FHEV: -0.08, PHEV: -0.06, BEV: -0.02 },
};
const sum = (s: Record<string, number>) => Object.values(s).reduce((a, b) => a + b, 0);

/** Midpoint sum over 20,000 points: the slow, obvious reference. */
function brute(offer: Offer, mu: number, sigma: number, p: ChoiceParams) {
  const out: Record<string, number> = { ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 };
  const n = 20_000;
  const lo = mu - 9 * sigma;
  const h = (18 * sigma) / n;
  for (let i = 0; i < n; i++) {
    const t = lo + (i + 0.5) * h;
    const dens = normalCdf((t + h / 2 - mu) / sigma) - normalCdf((t - h / 2 - mu) / sigma);
    const u = POWERTRAINS.map((k) => {
      const e = offer[k];
      if (e === null) return -Infinity;
      const a = k === "ICE" ? 0 : p.novelty[k];
      const c = k === "ICE" ? 0 : p.appeal[k];
      return k === "ICE" ? 0 : a * (t - 1) - (e - 1) + c;
    });
    if (p.tau === 0) {
      let bi = 0;
      u.forEach((v, j) => (v > (u[bi] as number) + 1e-15 ? (bi = j) : null));
      out[POWERTRAINS[bi] as string] = (out[POWERTRAINS[bi] as string] ?? 0) + dens;
    } else {
      const mx = Math.max(...u);
      const ex = u.map((v) => Math.exp((v - mx) / p.tau));
      const d = ex.reduce((a, b) => a + b, 0);
      POWERTRAINS.forEach((k, j) => (out[k] = (out[k] ?? 0) + (dens * (ex[j] as number)) / d));
    }
  }
  return out;
}

describe("choice rule", () => {
  it("with only BEV offered and c = 0 is exactly Φ((μ − e)/σ)", () => {
    const offer: Offer = { ICE: 1, FHEV: null, PHEV: null, BEV: 0.951 };
    const s = groupShares(offer, 0.92, 0.08, crisp);
    expect(s.BEV).toBeCloseTo(normalCdf((0.92 - 0.951) / 0.08), 12);
  });

  it("matches a 20,000-point sum for the crisp and the soft rule", () => {
    const offer: Offer = { ICE: 1, FHEV: 0.963, PHEV: 1.16, BEV: 0.951 };
    for (const p of [crisp, soft]) {
      const s = groupShares(offer, 0.95, 0.08, p);
      const b = brute(offer, 0.95, 0.08, p);
      for (const k of POWERTRAINS)
        // The crisp rule is exact; the brute sum is off by up to half a bin of density at each crossing.
        expect(Math.abs(s[k] - (b[k] as number))).toBeLessThan(p.tau ? 2e-5 : 3e-4);
    }
  });

  it("Gauss–Hermite weights integrate 1 and x² exactly", () => {
    const { x, w } = gaussHermite(48);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(Math.sqrt(Math.PI), 12);
    expect(x.reduce((a, xi, i) => a + (w[i] as number) * xi * xi, 0)).toBeCloseTo(
      Math.sqrt(Math.PI) / 2,
      12,
    );
  });

  it("not-offered powertrains get exactly 0", () => {
    const s = groupShares({ ICE: 1, FHEV: 0.97, PHEV: null, BEV: 0.9 }, 1, 0.1, soft);
    expect(s.PHEV).toBe(0);
  });

  const ratio = fc.double({ min: 0.5, max: 1.6, noNaN: true });
  const offerArb = fc.record({
    ICE: fc.constant(1),
    FHEV: ratio,
    PHEV: fc.option(ratio, { nil: null }),
    BEV: ratio,
  });
  const paramsArb = fc.boolean().map((s) => (s ? soft : crisp));

  it("shares are in [0, 1] and sum to 1 (invariants 1 and 2)", () => {
    fc.assert(
      fc.property(
        offerArb,
        fc.double({ min: 0.5, max: 1.5, noNaN: true }),
        fc.double({ min: 0.02, max: 0.3, noNaN: true }),
        paramsArb,
        (o, mu, sg, p) => {
          const s = groupShares(o, mu, sg, p);
          expect(sum(s)).toBeCloseTo(1, 9);
          for (const k of POWERTRAINS) expect(s[k] >= -1e-12 && s[k] <= 1 + 1e-12).toBe(true);
        },
      ),
    );
  });

  it("a cheaper BEV never loses share (invariant 5)", () => {
    fc.assert(
      fc.property(
        offerArb,
        fc.double({ min: 0.01, max: 0.3, noNaN: true }),
        paramsArb,
        (o, cut, p) => {
          const a = groupShares(o, 0.95, 0.1, p).BEV;
          const b = groupShares({ ...o, BEV: o.BEV * (1 - cut) }, 0.95, 0.1, p).BEV;
          expect(b).toBeGreaterThanOrEqual(a - 1e-9);
        },
      ),
    );
  });

  it("ties go to the conservative powertrain under the crisp rule", () => {
    const s = groupShares({ ICE: 1, FHEV: 1, PHEV: null, BEV: null }, 1, 0.1, {
      ...crisp,
      novelty: { ...crisp.novelty, FHEV: 0 },
    });
    expect(s.ICE).toBe(1);
  });
});
