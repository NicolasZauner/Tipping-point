// Pre-projects Europe's country outlines into SVG paths for the overview map, so the app ships
// a few kilobytes of paths instead of the 750 kB atlas (the artifact frame has no network).
// Run: npx tsx scripts/build-map.ts  (writes src/data/generated/europe-map.json)
import { readFileSync, writeFileSync } from "node:fs";
import { geoConicConformal, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";

const topo = JSON.parse(
  readFileSync("node_modules/world-atlas/countries-50m.json", "utf8"),
) as Topology;
const raw = feature(topo, topo.objects.countries as GeometryCollection);
// Keep only polygons inside a European box (drops French Guiana, Réunion, the Canaries etc.).
const inEurope = (ring: number[][]) => {
  let lon = 0;
  let lat = 0;
  for (const p of ring) {
    lon += (p[0] ?? 0) / ring.length;
    lat += (p[1] ?? 0) / ring.length;
  }
  return lon > -12 && lon < 32 && lat > 34 && lat < 62;
};
const all = {
  ...raw,
  features: raw.features
    .map((f) => {
      const g = f.geometry;
      if (g?.type === "MultiPolygon") {
        const polys = g.coordinates.filter((poly) => inEurope(poly[0] as number[][]));
        return { ...f, geometry: { ...g, coordinates: polys } };
      }
      if (g?.type === "Polygon" && !inEurope(g.coordinates[0] as number[][]))
        return { ...f, geometry: { ...g, coordinates: [] } };
      return f;
    })
    .filter(
      (f) =>
        f.geometry &&
        (f.geometry.type !== "MultiPolygon" || f.geometry.coordinates.length > 0) &&
        (f.geometry.type !== "Polygon" || f.geometry.coordinates.length > 0),
    ),
};
const MARKETS: Record<string, string> = {
  "276": "DE",
  "250": "FR",
  "724": "ES",
  "380": "IT",
  "528": "NL",
  "056": "BE",
};
// Context countries drawn in grey around the six markets.
const CONTEXT = new Set([
  "620",
  "756",
  "040",
  "442",
  "208",
  "616",
  "203",
  "705",
  "191",
  "070",
  "348",
  "826",
  "372",
  "752",
  "578",
  "438",
  "674",
  "492",
  "703",
  "008",
  "499",
  "807",
  "688",
  "300",
  "112",
  "804",
  "440",
  "428",
  "233",
  "498",
  "642",
  "100",
  "012",
  "788",
  "504",
  "792",
]);
const W = 560;
const H = 520;
const proj = geoConicConformal().parallels([35, 65]).rotate([-10, 0]);
const focus = {
  type: "FeatureCollection" as const,
  features: all.features.filter((f) => MARKETS[String(f.id)]),
};
proj.fitExtent(
  [
    [16, 16],
    [W - 16, H - 16],
  ],
  focus,
);
// Mainland France only for fitting: drop overseas parts by clipping to a box around Europe.
proj.clipExtent([
  [0, 0],
  [W, H],
]);
const path = geoPath(proj).digits(0);
const out = all.features
  .filter((f) => MARKETS[String(f.id)] || CONTEXT.has(String(f.id)))
  .map((f) => {
    const m = MARKETS[String(f.id)];
    const d = path(f) ?? "";
    const c = m ? path.centroid(f) : null;
    return {
      id: String(f.id),
      market: m ?? null,
      d,
      label: c ? [Math.round(c[0]), Math.round(c[1])] : null,
    };
  })
  .filter((f) => f.d.length > 0);
writeFileSync(
  "src/data/generated/europe-map.json",
  JSON.stringify({
    width: W,
    height: H,
    source: "Natural Earth 1:50m via world-atlas 2.0.2 (public domain)",
    shapes: out,
  }) + "\n",
);
console.log("wrote", out.length, "shapes", JSON.stringify(out).length, "bytes");
