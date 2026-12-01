// The choice rule (model spec section 3). A buyer with tolerance t scores each offered powertrain
// u_k(t) = a_k (t − 1) − (e_k − 1) + c_k, with u_ICE = 0. With taste spread τ = 0 each buyer takes
// the best score (ties to the more conservative powertrain); with τ > 0 choice is a softmax.
// Tolerance is Normal(μ, σ) within an adopter group.

import { POWERTRAINS, DomainError, type Powertrain } from "../domain/types";
import { normalCdf } from "./normal";

export type Offer = Record<Powertrain, number | null>; // effective ratio e_k, null = not offered
export type ChoiceParams = {
  /** Novelty weight a_k: how strongly tolerance favours k. ICE is fixed at 0. */
  novelty: Record<Powertrain, number>;
  /** Appeal constant c_k. ICE is fixed at 0. */
  appeal: Record<Powertrain, number>;
  /** Taste spread τ ≥ 0. */
  tau: number;
};
export type Shares = Record<Powertrain, number>;

const zero = (): Shares => ({ ICE: 0, FHEV: 0, PHEV: 0, BEV: 0 });

type Line = { k: Powertrain; slope: number; icept: number }; // u = slope·t + icept

function lines(offer: Offer, p: ChoiceParams): Line[] {
  if (offer.ICE === null) throw new DomainError("ICE is the reference and must be offered");
  const out: Line[] = [];
  for (const k of POWERTRAINS) {
    const e = offer[k];
    if (e === null) continue;
    if (!(e > 0)) throw new DomainError(`effective ratio for ${k} must be positive, got ${e}`);
    const a = k === "ICE" ? 0 : p.novelty[k];
    const c = k === "ICE" ? 0 : p.appeal[k];
    const b = k === "ICE" ? 0 : -(e - 1) + c - a;
    out.push({ k, slope: a, icept: b });
  }
  return out;
}

/** Index of the best line at t; ties go to the earlier (more conservative) powertrain. */
function best(ls: Line[], t: number): number {
  let bi = 0;
  let bv = -Infinity;
  ls.forEach((l, i) => {
    const v = l.slope * t + l.icept;
    if (v > bv + 1e-15) {
      bv = v;
      bi = i;
    }
  });
  return bi;
}

/** τ = 0: exact. The winner changes only where two lines cross, so the shares are normal
 * probabilities of the intervals between crossings. */
function crisp(ls: Line[], mu: number, sigma: number): Shares {
  const cuts: number[] = [];
  for (let i = 0; i < ls.length; i++)
    for (let j = i + 1; j < ls.length; j++) {
      const li = ls[i] as Line;
      const lj = ls[j] as Line;
      const ds = li.slope - lj.slope;
      if (Math.abs(ds) > 1e-15) cuts.push((lj.icept - li.icept) / ds);
    }
  cuts.sort((x, y) => x - y);
  const pts = [-Infinity, ...cuts, Infinity];
  const s = zero();
  for (let i = 0; i + 1 < pts.length; i++) {
    const lo = pts[i] as number;
    const hi = pts[i + 1] as number;
    if (hi <= lo) continue;
    const mid =
      Number.isFinite(lo) && Number.isFinite(hi)
        ? (lo + hi) / 2
        : Number.isFinite(lo)
          ? lo + 1
          : Number.isFinite(hi)
            ? hi - 1
            : 0;
    const w = ls[best(ls, mid)] as Line;
    const p = normalCdf((hi - mu) / sigma) - normalCdf((lo - mu) / sigma);
    s[w.k] += p;
  }
  return s;
}

// Gauss–Hermite nodes and weights for ∫ e^(−x²) f(x) dx (Golub–Welsch free: Newton on H_n).
const GH = new Map<number, { x: number[]; w: number[] }>();
export function gaussHermite(n: number): { x: number[]; w: number[] } {
  const hit = GH.get(n);
  if (hit) return hit;
  const x = new Array<number>(n).fill(0);
  const w = new Array<number>(n).fill(0);
  const m = Math.floor((n + 1) / 2);
  const pim4 = Math.PI ** -0.25;
  let z = 0;
  for (let i = 0; i < m; i++) {
    if (i === 0) z = Math.sqrt(2 * n + 1) - 1.85575 * (2 * n + 1) ** -0.16667;
    else if (i === 1) z -= (1.14 * n ** 0.426) / z;
    else if (i === 2) z = 1.86 * z - 0.86 * (x[0] as number);
    else if (i === 3) z = 1.91 * z - 0.91 * (x[1] as number);
    else z = 2 * z - (x[i - 2] as number);
    let pp = 0;
    for (let it = 0; it < 100; it++) {
      let p1 = pim4;
      let p2 = 0;
      for (let j = 1; j <= n; j++) {
        const p3 = p2;
        p2 = p1;
        p1 = z * Math.sqrt(2 / j) * p2 - Math.sqrt((j - 1) / j) * p3;
      }
      pp = Math.sqrt(2 * n) * p2;
      const z1 = z;
      z = z1 - p1 / pp;
      if (Math.abs(z - z1) <= 1e-15) break;
    }
    x[i] = z;
    x[n - 1 - i] = -z;
    w[i] = 2 / (pp * pp);
    w[n - 1 - i] = w[i] as number;
  }
  const out = { x, w };
  GH.set(n, out);
  return out;
}

const GH_NODES = 48;

function soft(ls: Line[], mu: number, sigma: number, tau: number): Shares {
  const { x, w } = gaussHermite(GH_NODES);
  const n = ls.length;
  const slope = new Float64Array(n);
  const icept = new Float64Array(n);
  const acc = new Float64Array(n);
  const u = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    slope[j] = (ls[j] as Line).slope / tau;
    icept[j] = (ls[j] as Line).icept / tau;
  }
  const scale = Math.SQRT2 * sigma;
  const norm = 1 / Math.sqrt(Math.PI);
  for (let i = 0; i < GH_NODES; i++) {
    const t = mu + scale * (x[i] as number);
    let mx = -Infinity;
    for (let j = 0; j < n; j++) {
      const v = (slope[j] as number) * t + (icept[j] as number);
      u[j] = v;
      if (v > mx) mx = v;
    }
    let den = 0;
    for (let j = 0; j < n; j++) {
      const e = Math.exp((u[j] as number) - mx);
      u[j] = e;
      den += e;
    }
    const wi = ((w[i] as number) * norm) / den;
    for (let j = 0; j < n; j++) acc[j] = (acc[j] as number) + wi * (u[j] as number);
  }
  const s = zero();
  for (let j = 0; j < n; j++) s[(ls[j] as Line).k] = acc[j] as number;
  return s;
}

/** Expected shares for one adopter group with tolerance Normal(mu, sigma). */
export function groupShares(offer: Offer, mu: number, sigma: number, p: ChoiceParams): Shares {
  if (!(sigma > 0)) throw new DomainError(`sigma must be positive, got ${sigma}`);
  if (!(p.tau >= 0)) throw new DomainError(`tau must be non-negative, got ${p.tau}`);
  const ls = lines(offer, p);
  const s = p.tau === 0 ? crisp(ls, mu, sigma) : soft(ls, mu, sigma, p.tau);
  // Normalise away rounding (≤ 1e-12) so every cell sums to 1 exactly enough for invariant 1.
  const tot = POWERTRAINS.reduce((a, k) => a + s[k], 0);
  for (const k of POWERTRAINS) s[k] = offer[k] === null ? 0 : s[k] / tot;
  return s;
}
