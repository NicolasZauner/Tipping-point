// Cost of ownership by component, one row per component and one bar per powertrain on a shared
// euro scale from a zero line: costs go right, credits (grant, resale value, tax shield) go left.
// Each bar is its own hover/focus target; the table view holds every value.
import { scaleLinear } from "d3-scale";
import { useState } from "react";
import { POWERTRAINS, type Powertrain } from "../../domain/types";
import { PT_VAR, TooltipCard, useWidth } from "./common";

export type TcoRow = {
  id: string;
  label: string;
  values: Record<Powertrain, number | null>;
  total?: boolean;
};

export function TcoBars({
  rows,
  format,
  ptLabel,
  ariaLabel,
}: {
  rows: TcoRow[];
  format: (v: number) => string;
  ptLabel: (k: Powertrain) => string;
  ariaLabel: string;
}) {
  const [wrap, width] = useWidth<HTMLDivElement>(560);
  const [tip, setTip] = useState<{ row: number; pt: Powertrain; x: number; y: number } | null>(
    null,
  );
  const labelW = 150;
  const valueW = 70;
  const barH = 8;
  const gap = 4;
  const rowH = POWERTRAINS.length * (barH + gap) + 14;
  const height = rows.length * rowH + 8;
  const all = rows.flatMap((r) => POWERTRAINS.map((k) => r.values[k] ?? 0));
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all);
  const x = scaleLinear()
    .domain([lo, hi])
    .range([labelW, width - valueW])
    .nice();
  const zero = x(0);

  return (
    <div
      ref={wrap}
      className="chart-scroll relative"
      tabIndex={0}
      role="region"
      aria-label={ariaLabel}
    >
      <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block">
        <line x1={zero} x2={zero} y1={0} y2={height} stroke="var(--chart-axis)" strokeWidth={1} />
        {rows.map((r, ri) => {
          const y0 = ri * rowH + 6;
          return (
            <g key={r.id}>
              {r.total ? (
                <rect
                  x={0}
                  y={y0 - 5}
                  width={width}
                  height={rowH - 2}
                  rx={6}
                  fill="var(--surface-2)"
                />
              ) : null}
              <text
                x={8}
                y={y0 + rowH / 2 - 6}
                dy="0.32em"
                className={`fill-[var(--fg)] text-[12px] ${r.total ? "font-semibold" : ""}`}
              >
                {r.label}
              </text>
              {POWERTRAINS.map((k, ki) => {
                const v = r.values[k];
                if (v === null) return null;
                const yb = y0 + ki * (barH + gap);
                const x0 = Math.min(zero, x(v));
                const w = Math.max(1, Math.abs(x(v) - zero));
                const on = tip?.row === ri && tip.pt === k;
                return (
                  <g key={k}>
                    <rect
                      x={x0}
                      y={yb}
                      width={w}
                      height={barH}
                      rx={2}
                      fill={PT_VAR[k]}
                      opacity={tip && !on ? 0.55 : 1}
                    />
                    {/* Hit target taller than the bar. */}
                    <rect
                      x={labelW}
                      y={yb - 1}
                      width={width - labelW}
                      height={barH + gap + 1}
                      fill="transparent"
                      tabIndex={-1}
                      onPointerEnter={() => setTip({ row: ri, pt: k, x: x(v), y: yb })}
                      onPointerLeave={() => setTip(null)}
                    />
                    {r.total || on ? (
                      <text
                        x={width - valueW + 6}
                        y={yb + barH / 2}
                        dy="0.32em"
                        className="fill-[var(--fg)] text-[10px] mono"
                      >
                        {format(v)}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      {tip ? (
        <TooltipCard
          x={tip.x}
          y={tip.y}
          width={width}
          title={rows[tip.row]?.label ?? ""}
          rows={POWERTRAINS.filter((k) => rows[tip.row]?.values[k] !== null).map((k) => ({
            id: k,
            label: ptLabel(k),
            value: format(rows[tip.row]?.values[k] ?? 0),
            color: PT_VAR[k],
            kind: "rect" as const,
          }))}
        />
      ) : null}
    </div>
  );
}
