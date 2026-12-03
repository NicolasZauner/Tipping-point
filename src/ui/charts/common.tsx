// Shared chart pieces: powertrain identity, a measured width, the frame every chart sits in
// (title, legend, chart or table), and the tooltip card. Text always wears text tokens; the
// colour swatch beside it carries identity.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { POWERTRAINS, type Powertrain } from "../../domain/types";
import { useT, type Key } from "../../i18n";
import { useExplain, type ExplainData } from "../ai/Explain";

export const PT_VAR: Record<Powertrain, string> = {
  ICE: "var(--pt-ice)",
  FHEV: "var(--pt-fhev)",
  PHEV: "var(--pt-phev)",
  BEV: "var(--pt-bev)",
};

/** Stack order bottom to top: the incumbent at the bottom, BEV on top where the change shows. */
export const STACK: readonly Powertrain[] = POWERTRAINS;

export function useWidth<T extends HTMLElement>(min = 0) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setW(Math.max(min, Math.floor(width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return [ref, w] as const;
}

export function Swatch({
  color,
  kind = "rect",
}: {
  color: string;
  kind?: "rect" | "line" | "dash" | undefined;
}) {
  if (kind === "rect")
    return (
      <span
        aria-hidden
        className="pt-swatch inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]"
        style={{ background: color }}
      />
    );
  return (
    <svg aria-hidden width="16" height="8" className="shrink-0">
      <line
        x1="1"
        x2="15"
        y1="4"
        y2="4"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={kind === "dash" ? "3 3" : undefined}
      />
    </svg>
  );
}

export type LegendItem = {
  id: string;
  label: string;
  color: string;
  kind?: "rect" | "line" | "dash" | undefined;
};

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.id} className="flex items-center gap-1.5">
          <Swatch color={i.color} kind={i.kind} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export function ptLegend(t: (k: Key) => string): LegendItem[] {
  return [...STACK].reverse().map((k) => ({ id: k, label: t(`pt.${k}` as Key), color: PT_VAR[k] }));
}

export type TableData = { columns: string[]; rows: (string | number)[][]; caption: string };

export function DataTable({ data }: { data: TableData }) {
  return (
    <div className="chart-scroll max-h-[420px] overflow-y-auto rounded-md border border-line">
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{data.caption}</caption>
        <thead className="sticky top-0 bg-surface-2">
          <tr>
            {data.columns.map((c, i) => (
              <th
                key={c}
                scope="col"
                className={`px-3 py-2 text-xs font-medium text-muted ${i === 0 ? "text-left" : "text-right"}`}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r, ri) => (
            <tr key={ri} className="border-t border-line">
              {r.map((v, ci) =>
                ci === 0 ? (
                  <th key={ci} scope="row" className="px-3 py-1.5 text-left font-normal mono">
                    {v}
                  </th>
                ) : (
                  <td key={ci} className="px-3 py-1.5 text-right mono">
                    {v}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Title, subtitle, legend and a chart/table switch. The table is the accessible twin of the
 * chart and holds every value the chart shows. */
export function ChartFrame({
  title,
  subtitle,
  legend,
  table,
  actions,
  children,
  id,
  explain,
  tour,
}: {
  title: string;
  subtitle?: ReactNode;
  legend?: LegendItem[];
  table: TableData;
  actions?: ReactNode;
  children: ReactNode;
  id?: string;
  /** What A6 reads; by default the chart's own table. */
  explain?: ExplainData;
  /** Anchor for the guided tour. */
  tour?: string;
}) {
  const t = useT();
  const [view, setView] = useState<"chart" | "table">("chart");
  const hid = useId();
  const ex = useExplain(
    title,
    explain ?? {
      axes: table.columns.join(", "),
      rows: table.rows.map((r) => Object.fromEntries(table.columns.map((c, i) => [c, r[i]]))),
    },
  );
  return (
    <section
      aria-labelledby={hid}
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
      data-testid={id}
      data-tour={tour}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={hid} className="text-sm font-semibold">
            {title}
          </h3>
          {subtitle ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          {actions}
          {ex.button}
          <div
            role="group"
            aria-label={t("chart.view")}
            className="flex rounded-md border border-line p-0.5 text-xs"
          >
            {(["chart", "table"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`rounded px-2 py-0.5 ${view === v ? "bg-surface-2 font-medium text-fg" : "text-muted hover:text-fg"}`}
              >
                {t(`chart.${v}` as Key)}
              </button>
            ))}
          </div>
        </div>
      </div>
      {ex.panel}
      {legend && view === "chart" ? <Legend items={legend} /> : null}
      {view === "chart" ? children : <DataTable data={table} />}
    </section>
  );
}

export type TipRow = {
  id: string;
  label: string;
  value: string;
  color?: string;
  kind?: "line" | "dash" | "rect";
};

export function TooltipCard({
  x,
  y,
  width,
  title,
  rows,
}: {
  x: number;
  y: number;
  width: number;
  title: string;
  rows: TipRow[];
}) {
  const cardW = 196;
  const left = x + 14 + cardW > width ? x - 14 - cardW : x + 14;
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg"
      style={{ left: Math.max(0, left), top: Math.max(0, y), width: cardW }}
    >
      <div className="mb-1 font-medium mono">{title}</div>
      <ul className="flex flex-col gap-0.5">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2">
            {r.color ? (
              <Swatch color={r.color} kind={r.kind ?? "line"} />
            ) : (
              <span className="w-4" />
            )}
            <span className="font-semibold mono text-fg">{r.value}</span>
            <span className="truncate text-muted">{r.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex h-64 items-center justify-center rounded-xl border border-line bg-surface text-sm text-muted"
    >
      <span className="mr-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label}
    </div>
  );
}
