// Year-axis chart: stacked areas and/or lines, history solid and forecast on a light tint, a
// crosshair that snaps to the nearest year (pointer and arrow keys), one tooltip listing every
// series, direct labels at the right edge where a band is tall enough. Hand-drawn SVG.
import { scaleLinear } from "d3-scale";
import { area, curveMonotoneX, line } from "d3-shape";
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useT } from "../../i18n";
import { TooltipCard, useWidth, type TipRow } from "./common";

export type TimeSeries = {
  id: string;
  label: string;
  color: string;
  values: (number | null)[];
  kind?: "line" | "dash";
};

export type Step = { from: number; to: number; value: number; label: string };

export function TimeChart({
  years,
  areas = [],
  lines = [],
  yMax,
  yMin = 0,
  format,
  axisFormat,
  lastObserved,
  annotations = [],
  steps = [],
  refValue,
  height = 300,
  ariaLabel,
  focusYear,
}: {
  years: number[];
  areas?: TimeSeries[];
  lines?: TimeSeries[];
  yMax?: number;
  yMin?: number;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  lastObserved?: number;
  annotations?: { year: number; label: string }[];
  steps?: Step[];
  refValue?: { value: number; label: string };
  height?: number;
  ariaLabel: string;
  focusYear?: number;
}) {
  const t = useT();
  const [wrap, width] = useWidth<HTMLDivElement>(560);
  const [hover, setHover] = useState<number | null>(null);
  const m = { top: 22, right: 92, bottom: 26, left: 48 };
  const iw = width - m.left - m.right;
  const ih = height - m.top - m.bottom;
  const first = years[0] ?? 0;
  const last = years[years.length - 1] ?? 1;

  const stacked = useMemo(() => {
    const acc = years.map(() => 0);
    return areas.map((s) => {
      const lo = [...acc];
      s.values.forEach((v, i) => (acc[i] = (acc[i] ?? 0) + (v ?? 0)));
      return { s, lo, hi: [...acc] };
    });
  }, [areas, years]);

  const top =
    yMax ??
    Math.max(
      ...stacked.flatMap((x) => x.hi),
      ...lines.flatMap((l) => l.values.filter((v): v is number => v !== null)),
      ...steps.map((s) => s.value),
      refValue?.value ?? 0,
    ) * 1.08;
  const x = scaleLinear().domain([first, last]).range([0, iw]);
  const y = scaleLinear()
    .domain([yMin, top || 1])
    .range([ih, 0])
    .nice(5);
  const ticks = y.ticks(5);
  const xTicks = years.filter((yr) => (last - first > 12 ? yr % 5 === 0 : yr % 2 === 0));

  const areaGen = area<number>()
    .x((_, i) => x(years[i] ?? 0))
    .curve(curveMonotoneX);
  const lineGen = line<number | null>()
    .defined((v) => v !== null)
    .x((_, i) => x(years[i] ?? 0))
    .y((v) => y(v ?? 0))
    .curve(curveMonotoneX);

  const idx = hover ?? (focusYear !== undefined ? years.indexOf(focusYear) : -1);
  const pick = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const px = clientX - r.left - m.left;
    const yr = Math.round(x.invert(px));
    const i = years.indexOf(Math.min(last, Math.max(first, yr)));
    setHover(i >= 0 ? i : null);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      setHover((h) => Math.min(years.length - 1, Math.max(0, (h ?? years.length - 1) + d)));
    } else if (e.key === "Escape") setHover(null);
  };

  const tipRows: TipRow[] =
    hover === null
      ? []
      : [
          ...[...stacked].reverse().map(({ s }) => ({
            id: s.id,
            label: s.label,
            value: format(s.values[hover] ?? 0),
            color: s.color,
            kind: "rect" as const,
          })),
          ...lines
            .filter((l) => l.values[hover] !== null)
            .map((l) => ({
              id: l.id,
              label: l.label,
              value: format(l.values[hover] ?? 0),
              color: l.color,
              kind: l.kind === "dash" ? ("dash" as const) : ("line" as const),
            })),
        ];

  const lastIdx = years.length - 1;
  return (
    <div ref={wrap} className="chart-scroll relative">
      <div
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
        className="relative rounded-md outline-offset-4"
        style={{ width, height }}
      >
        <svg
          width={width}
          height={height}
          aria-hidden
          className="block touch-pan-y"
          onPointerMove={(e: PointerEvent<SVGSVGElement>) => pick(e.clientX, e.currentTarget)}
          onPointerLeave={() => setHover(null)}
        >
          <g transform={`translate(${m.left},${m.top})`}>
            {lastObserved !== undefined && lastObserved < last ? (
              <g>
                <rect
                  x={x(lastObserved)}
                  y={0}
                  width={iw - x(lastObserved)}
                  height={ih}
                  fill="var(--forecast-tint)"
                />
                <text
                  x={x(lastObserved) + 6}
                  y={-8}
                  className="fill-[var(--chart-axis)] text-[10px] uppercase tracking-wide"
                >
                  {t("chart.forecast")}
                </text>
                <text
                  x={x(lastObserved) - 6}
                  y={-8}
                  textAnchor="end"
                  className="fill-[var(--chart-axis)] text-[10px] uppercase tracking-wide"
                >
                  {t("chart.observed")}
                </text>
              </g>
            ) : null}
            {ticks.map((v) => (
              <g key={v}>
                <line
                  x1={0}
                  x2={iw}
                  y1={y(v)}
                  y2={y(v)}
                  stroke="var(--chart-grid)"
                  strokeWidth={1}
                />
                <text
                  x={-8}
                  y={y(v)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-[var(--chart-axis)] text-[11px] mono"
                >
                  {(axisFormat ?? format)(v)}
                </text>
              </g>
            ))}
            {xTicks.map((yr) => (
              <text
                key={yr}
                x={x(yr)}
                y={ih + 18}
                textAnchor="middle"
                className="fill-[var(--chart-axis)] text-[11px] mono"
              >
                {yr}
              </text>
            ))}
            {stacked.map(({ s, lo, hi }) => (
              <path
                key={s.id}
                d={
                  areaGen.y0((_, i) => y(lo[i] ?? 0)).y1((_, i) => y(hi[i] ?? 0))(
                    years.map(() => 0),
                  ) ?? ""
                }
                fill={s.color}
                stroke="var(--surface)"
                strokeWidth={1.5}
              />
            ))}
            {steps.map((st) => (
              <g key={`${st.from}-${st.label}`}>
                <line
                  x1={x(Math.max(first, st.from))}
                  x2={x(Math.min(last, st.to))}
                  y1={y(st.value)}
                  y2={y(st.value)}
                  stroke="var(--fg)"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
                <text
                  x={x(Math.max(first, st.from)) + 4}
                  y={y(st.value) - 6}
                  className="fill-[var(--fg)] text-[10px]"
                >
                  {st.label}
                </text>
              </g>
            ))}
            {refValue ? (
              <g>
                <line
                  x1={0}
                  x2={iw}
                  y1={y(refValue.value)}
                  y2={y(refValue.value)}
                  stroke="var(--fg)"
                  strokeWidth={1}
                  strokeDasharray="5 4"
                />
                <text
                  x={iw - 4}
                  y={y(refValue.value) - 6}
                  textAnchor="end"
                  className="fill-[var(--fg)] text-[10px]"
                >
                  {refValue.label}
                </text>
              </g>
            ) : null}
            {lines.map((l) => (
              <path
                key={l.id}
                d={lineGen(l.values) ?? ""}
                fill="none"
                stroke={l.color}
                strokeWidth={2}
                strokeDasharray={l.kind === "dash" ? "6 4" : undefined}
                strokeLinecap="round"
              />
            ))}
            {annotations.map((a) => (
              <g key={`${a.year}-${a.label}`}>
                <line
                  x1={x(a.year)}
                  x2={x(a.year)}
                  y1={0}
                  y2={ih}
                  stroke="var(--chart-axis)"
                  strokeWidth={1}
                  strokeDasharray="2 3"
                />
                <text
                  x={x(a.year) < 90 ? x(a.year) + 4 : x(a.year) - 4}
                  y={10}
                  textAnchor={x(a.year) < 90 ? "start" : "end"}
                  className="fill-[var(--fg)] text-[10px]"
                >
                  {a.label}
                </text>
              </g>
            ))}
            {/* Direct labels at the right edge, where a band or line has room. */}
            {stacked.map(({ s, lo, hi }) => {
              const h = y(lo[lastIdx] ?? 0) - y(hi[lastIdx] ?? 0);
              if (h < 13) return null;
              return (
                <text
                  key={s.id}
                  x={iw + 6}
                  y={(y(lo[lastIdx] ?? 0) + y(hi[lastIdx] ?? 0)) / 2}
                  dy="0.32em"
                  className="fill-[var(--fg)] text-[11px]"
                >
                  {s.label}
                </text>
              );
            })}
            {spread(
              lines
                .filter((l) => l.values[lastIdx] !== null && l.values[lastIdx] !== undefined)
                .map((l) => ({ id: l.id, label: l.label, y: y(l.values[lastIdx] ?? 0) })),
              13,
              ih,
            ).map((l) => (
              <text
                key={l.id}
                x={iw + 6}
                y={l.y}
                dy="0.32em"
                className="fill-[var(--fg)] text-[11px]"
              >
                {l.label}
              </text>
            ))}
            {idx >= 0 ? (
              <line
                x1={x(years[idx] ?? 0)}
                x2={x(years[idx] ?? 0)}
                y1={0}
                y2={ih}
                stroke="var(--fg)"
                strokeWidth={1}
                opacity={hover === null ? 0.35 : 0.8}
              />
            ) : null}
          </g>
        </svg>
        {hover !== null ? (
          <TooltipCard
            x={m.left + x(years[hover] ?? 0)}
            y={m.top}
            width={width}
            title={`${years[hover]}${lastObserved !== undefined && (years[hover] ?? 0) > lastObserved ? ` · ${t("chart.forecast").toLowerCase()}` : ""}`}
            rows={tipRows}
          />
        ) : null}
      </div>
    </div>
  );
}

/** Pushes direct labels apart so none sit closer than `gap` px, keeping them inside [0, max]. */
export function spread<T extends { y: number }>(items: T[], gap: number, max: number): T[] {
  const out = [...items].sort((a, b) => a.y - b.y).map((i) => ({ ...i }));
  for (let pass = 0; pass < 20; pass++) {
    let moved = false;
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1] as T;
      const b = out[i] as T;
      const overlap = gap - (b.y - a.y);
      if (overlap > 0.01) {
        a.y -= overlap / 2;
        b.y += overlap / 2;
        moved = true;
      }
    }
    for (const o of out) o.y = Math.min(max, Math.max(0, o.y));
    if (!moved) break;
  }
  return out;
}
