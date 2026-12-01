// The six markets on a map, shaded by BEV share (one hue, light to dark) and labelled with the
// value, so colour never carries the number alone. Pre-projected paths (scripts/build-map.ts).
import map from "../../data/generated/europe-map.json";
import type { Market } from "../../domain/types";

/** BEV-hue sequential ramp, light to dark; the lightest step still clears 2:1 on white. */
export const BEV_RAMP = [
  "#bdeee2",
  "#84dfc9",
  "#3fcaa9",
  "#00a888",
  "#008a70",
  "#006b57",
  "#004d3f",
];
export const RAMP_STOPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6];

export function rampColor(v: number): string {
  let i = 0;
  while (i < RAMP_STOPS.length - 1 && v >= (RAMP_STOPS[i + 1] ?? 1)) i++;
  return BEV_RAMP[i] ?? BEV_RAMP[0] ?? "#000";
}

export function EuropeMap({
  values,
  format,
  label,
  selected,
  onSelect,
  names,
}: {
  values: Record<Market, number>;
  format: (v: number) => string;
  label: string;
  selected: Market;
  onSelect: (m: Market) => void;
  names: Record<Market, string>;
}) {
  return (
    <svg
      viewBox={`0 0 ${map.width} ${map.height}`}
      className="h-auto w-full max-w-[560px]"
      role="group"
      aria-label={label}
    >
      {map.shapes
        .filter((s) => !s.market)
        .map((s) => (
          <path
            key={s.id}
            d={s.d}
            fill="var(--surface-2)"
            stroke="var(--surface)"
            strokeWidth={0.8}
          />
        ))}
      {map.shapes
        .filter((s) => s.market)
        .map((s) => {
          const m = s.market as Market;
          const v = values[m];
          const on = m === selected;
          return (
            <g key={s.id}>
              <path
                d={s.d}
                fill={rampColor(v)}
                stroke={on ? "var(--fg)" : "var(--surface)"}
                strokeWidth={on ? 2 : 1}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                aria-label={`${names[m]}: ${format(v)}`}
                className="cursor-pointer transition-[fill] duration-300 focus:outline-none focus-visible:stroke-[var(--accent)] focus-visible:[stroke-width:3]"
                onClick={() => onSelect(m)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(m);
                  }
                }}
              />
            </g>
          );
        })}
      {map.shapes
        .filter((s) => s.market && s.label)
        .map((s) => {
          const m = s.market as Market;
          const [lx, ly] = (s.label ?? [0, 0]) as [number, number];
          // Small countries get their label nudged into the sea.
          const off: Partial<Record<Market, [number, number]>> = { NL: [-58, -34], BE: [-74, -4] };
          const [dx, dy] = off[m] ?? [0, 0];
          const dark = values[m] >= 0.4;
          const outside = dx !== 0 || dy !== 0;
          return (
            <g key={`l-${s.id}`} pointerEvents="none">
              {outside ? (
                <line
                  x1={lx}
                  y1={ly}
                  x2={lx + dx + 4}
                  y2={ly + dy + 2}
                  stroke="var(--chart-axis)"
                  strokeWidth={0.8}
                />
              ) : null}
              <text
                x={lx + dx}
                y={ly + dy}
                textAnchor={outside ? "end" : "middle"}
                className="text-[13px] font-semibold mono"
                fill={outside ? "var(--fg)" : dark ? "#ffffff" : "#09090b"}
              >
                {format(values[m])}
              </text>
              <text
                x={lx + dx}
                y={ly + dy + 13}
                textAnchor={outside ? "end" : "middle"}
                className="text-[10px]"
                fill={outside ? "var(--fg-muted)" : dark ? "#ffffff" : "#09090b"}
              >
                {m}
              </text>
            </g>
          );
        })}
    </svg>
  );
}

export function RampLegend({ format, label }: { format: (v: number) => string; label: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <div className="flex" aria-hidden>
        {BEV_RAMP.map((c, i) => (
          <div key={c} className="flex w-9 flex-col">
            <span className="h-2.5" style={{ background: c }} />
            <span className="mt-0.5 text-[10px] text-muted mono">{format(RAMP_STOPS[i] ?? 0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
