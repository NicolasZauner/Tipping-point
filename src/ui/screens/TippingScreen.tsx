// The tipping-point view (plan, "The tipping point"): five bell curves, one per adopter group, on
// the axis of how much more (or less) a BEV may cost than its petrol twin before a buyer takes
// it. The vertical line is what the BEV costs this year, after its appeal. The shaded part of each
// curve is the people for whom the BEV is now the better deal against petrol. Drag the line to ask
// "what if the BEV cost this much?"; the year slider moves it along the forecast.
import { scaleLinear } from "d3-scale";
import { area, line as d3line } from "d3-shape";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import { loadInputs } from "../../data/inputs";
import { ADOPTER_GROUPS, type BuyerType, type Market, type VehicleClass } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import type { LeverChange } from "../../domain/types";
import { normalCdf } from "../../model/normal";
import { tippingPath, type TippingPath } from "../../model/studio";
import { ChartFrame, Loading, useWidth } from "../charts/common";
import { dec, pct } from "../lib/format";
import { useApp } from "../state/app";
import { useScenarioDiff, useStudio } from "../state/studio";
import { BuyerPicker, ClassPicker, Kpi, MarketPicker, PageHeader } from "./shared";

const inp = loadInputs();
const FIRST = 2018;
const LAST = 2040;
const X: [number, number] = [0.4, 1.9];
const H = 300;
const M = { top: 16, right: 16, bottom: 40, left: 16 };

// One run per scenario, market, class and buyer: about a third of a second, so cache it.
const cache = new Map<string, TippingPath>();
function usePath(
  key: string,
  m: Market,
  cls: VehicleClass,
  buyer: BuyerType,
  diff: readonly LeverChange[],
): TippingPath | null {
  const id = `${key}|${m}|${cls}|${buyer}`;
  const [path, setPath] = useState<TippingPath | null>(() => cache.get(id) ?? null);
  const [shown, setShown] = useState(id);
  if (shown !== id) {
    setShown(id);
    setPath(cache.get(id) ?? null);
  }
  useEffect(() => {
    if (cache.has(id)) return;
    let live = true;
    // Yield first so the loading state paints before the synchronous run.
    const timer = setTimeout(() => {
      const p = tippingPath(inp, m, cls, buyer, diff);
      cache.set(id, p);
      if (live) setPath(p);
    }, 0);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, m, cls, buyer, diff]);
  return path;
}

const density = (x: number, mu: number, s: number) =>
  Math.exp(-0.5 * ((x - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

export function TippingScreen() {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const { scenario, market, setMarket, cls, setCls, buyer, setBuyer, year, setYear } = useApp();
  const version = useStudio((s) => s.version);
  const diff = useScenarioDiff(scenario);
  const key = scenario === "custom" ? `custom:${version}` : scenario;
  const path = usePath(key, market, cls, buyer, diff);
  const [dragged, setDragged] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>(300);
  const svgRef = useRef<SVGSVGElement>(null);

  // A new place or year drops the what-if line.
  const place = `${key}|${market}|${cls}|${buyer}|${year}`;
  const [lastPlace, setLastPlace] = useState(place);
  if (lastPlace !== place) {
    setLastPlace(place);
    setDragged(null);
  }

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const s = useApp.getState();
      if (s.year >= LAST) {
        setPlaying(false);
        return;
      }
      s.setYear(s.year + 1);
    }, 700);
    return () => window.clearInterval(id);
  }, [playing]);

  const shownYear = Math.min(LAST, Math.max(FIRST, year));
  const row = path?.years.find((y) => y.year === shownYear) ?? null;
  const x = useMemo(
    () =>
      scaleLinear()
        .domain(X)
        .range([M.left, width - M.right]),
    [width],
  );

  const curves = useMemo(() => {
    if (!path || !row) return null;
    const xs = Array.from({ length: 121 }, (_, i) => X[0] + ((X[1] - X[0]) * i) / 120);
    const peak = Math.max(
      ...row.groups.map((g) => g.size * density(g.centre, g.centre, path.sigma)),
    );
    const y = scaleLinear()
      .domain([0, peak * 1.12])
      .range([H - M.bottom, M.top]);
    return { xs, y, peak };
  }, [path, row]);

  if (!path || !row || !curves) return <Loading label={t("state.computing")} />;

  const line = dragged ?? row.line;
  const accepts = (centre: number) => 1 - normalCdf((line - centre) / path.sigma);
  const ratioAtLine = line + path.bevAppeal;
  const y = curves.y;
  const shape = (centre: number, size: number) =>
    d3line<number>()
      .x((v) => x(v))
      .y((v) => y(size * density(v, centre, path.sigma)))(curves.xs) ?? "";
  const shade = (centre: number, size: number) =>
    area<number>()
      .x((v) => x(v))
      .y0(y(0))
      .y1((v) => y(size * density(v, centre, path.sigma)))(curves.xs.filter((v) => v >= line)) ??
    "";

  const setFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const v = x.invert(((e.clientX - box.left) / box.width) * width);
    setDragged(Math.min(X[1], Math.max(X[0], v)));
  };
  const onKey = (e: KeyboardEvent<SVGGElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") setDragged(Math.max(X[0], line - step));
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") setDragged(Math.min(X[1], line + step));
    else if (e.key === "Escape" || e.key === "Home") setDragged(null);
    else return;
    e.preventDefault();
  };

  const groupRows = row.groups.map((g) => ({ ...g, accepts: accepts(g.centre) }));
  const switching = groupRows.reduce((s, g) => s + g.size * g.accepts, 0);
  const label = (g: (typeof groupRows)[number]) => t(`group.${g.group}` as Key);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("tip.title")} lead={t("tip.lead")}>
        <MarketPicker value={market} onChange={setMarket} />
        <ClassPicker value={cls} onChange={setCls} />
        <BuyerPicker value={buyer} onChange={setBuyer} />
      </PageHeader>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface p-4">
        <button
          type="button"
          onClick={() => {
            if (!playing && year >= LAST) setYear(FIRST);
            setPlaying((p) => !p);
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90"
          data-testid="tip-play"
        >
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {playing ? t("overview.pause") : t("overview.play")}
        </button>
        <label className="flex min-w-[220px] flex-1 items-center gap-3 text-sm">
          <span className="text-muted">{t("overview.year")}</span>
          <input
            type="range"
            min={FIRST}
            max={LAST}
            step={1}
            value={shownYear}
            onChange={(e) => {
              setPlaying(false);
              setYear(Number(e.target.value));
            }}
            className="flex-1 accent-[var(--accent)]"
            aria-valuetext={String(shownYear)}
            data-testid="tip-year"
          />
          <span className="w-12 text-right text-lg font-semibold mono" aria-live="polite">
            {shownYear}
          </span>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi
          label={t("tip.kpi.ratio", { year: shownYear })}
          value={dec(lang, row.ratios.BEV ?? 0, 2)}
          note={t("tip.kpi.ratioNote")}
          testId="tip-ratio"
        />
        <Kpi
          label={t("tip.kpi.switch")}
          value={pct(lang, switching, 0)}
          note={
            dragged === null
              ? t("tip.kpi.switchNote")
              : t("tip.kpi.whatIf", { ratio: dec(lang, ratioAtLine, 2) })
          }
          testId="tip-switch"
        />
        <Kpi
          label={t("tip.kpi.sales", { year: shownYear })}
          value={pct(lang, row.sales.BEV, 0)}
          note={t("tip.kpi.salesNote", { eq: pct(lang, row.equilibrium.BEV, 0) })}
          testId="tip-sales"
        />
      </div>

      <ChartFrame
        id="tip-chart"
        tour="tip-chart"
        title={t("tip.chart.title", { year: shownYear })}
        subtitle={t("tip.chart.sub")}
        table={{
          caption: t("tip.chart.title", { year: shownYear }),
          columns: [
            t("tip.col.group"),
            t("tip.col.size"),
            t("tip.col.centre"),
            t("tip.col.accepts"),
            t("tip.col.buys"),
          ],
          rows: groupRows.map((g) => [
            label(g),
            pct(lang, g.size, 0),
            dec(lang, g.centre, 2),
            pct(lang, g.accepts, 0),
            pct(lang, g.shares.BEV, 0),
          ]),
        }}
        explain={{
          axes: t("tip.chart.axes"),
          rows: [
            {
              line: Number(line.toFixed(3)),
              ratio: Number(ratioAtLine.toFixed(3)),
              sigma: path.sigma,
            },
            ...groupRows.map((g) => ({
              group: g.group,
              size: Number(g.size.toFixed(3)),
              centre: Number(g.centre.toFixed(3)),
              acceptsShare: Number(g.accepts.toFixed(3)),
              buysBevShare: Number(g.shares.BEV.toFixed(3)),
            })),
          ],
        }}
        actions={
          dragged !== null ? (
            <button
              type="button"
              onClick={() => setDragged(null)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2 text-xs text-muted hover:text-fg"
              data-testid="tip-reset"
            >
              <RotateCcw size={12} aria-hidden />
              {t("tip.reset")}
            </button>
          ) : null
        }
      >
        <div ref={ref} className="relative w-full">
          <svg
            ref={svgRef}
            width={width}
            height={H}
            viewBox={`0 0 ${width} ${H}`}
            className="block w-full touch-none select-none"
            role="group"
            aria-label={t("tip.chart.aria", {
              year: shownYear,
              ratio: dec(lang, ratioAtLine, 2),
              share: pct(lang, switching, 0),
            })}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) setFromPointer(e);
            }}
          >
            {x.ticks(8).map((v) => (
              <g key={v}>
                <line
                  x1={x(v)}
                  x2={x(v)}
                  y1={M.top}
                  y2={H - M.bottom}
                  stroke="var(--chart-grid)"
                  strokeWidth={1}
                />
                <text
                  x={x(v)}
                  y={H - M.bottom + 16}
                  textAnchor="middle"
                  className="fill-[var(--chart-axis)] text-[11px] mono"
                >
                  {dec(lang, v, 1)}
                </text>
              </g>
            ))}
            <text
              x={width - M.right}
              y={H - 4}
              textAnchor="end"
              className="fill-[var(--chart-axis)] text-[11px]"
            >
              {t("tip.axis")}
            </text>
            {groupRows.map((g) => (
              <g key={g.group}>
                <path d={shade(g.centre, g.size)} fill="var(--pt-bev)" opacity={0.3} />
                <path
                  d={shape(g.centre, g.size)}
                  fill="none"
                  stroke="var(--fg-muted)"
                  strokeWidth={1.5}
                />
              </g>
            ))}
            {groupRows.map((g, i) => (
              <text
                key={g.group}
                x={x(Math.min(X[1] - 0.05, g.centre))}
                y={y(g.size * density(g.centre, g.centre, path.sigma)) - 6 - (i % 2) * 12}
                textAnchor="middle"
                className="fill-[var(--fg)] text-[11px]"
              >
                {label(g)}
              </text>
            ))}
            <line
              x1={x(line)}
              x2={x(line)}
              y1={M.top - 6}
              y2={H - M.bottom}
              stroke="var(--accent)"
              strokeWidth={2}
              strokeDasharray={dragged === null ? undefined : "5 4"}
            />
            <text
              x={x(line) + (x(line) > width - 140 ? -12 : 12)}
              y={M.top + 4}
              textAnchor={x(line) > width - 140 ? "end" : "start"}
              className="fill-[var(--accent)] text-[11px] font-medium"
            >
              {t(dragged === null ? "tip.lineLabel" : "tip.lineWhatIf", {
                value: dec(lang, line, 2),
              })}
            </text>
            <g
              role="slider"
              tabIndex={0}
              aria-label={t("tip.handle")}
              aria-valuemin={X[0]}
              aria-valuemax={X[1]}
              aria-valuenow={Number(line.toFixed(2))}
              aria-valuetext={t("tip.handleValue", { ratio: dec(lang, ratioAtLine, 2) })}
              onKeyDown={onKey}
              className="cursor-ew-resize outline-none focus-visible:[&>circle]:stroke-[var(--fg)]"
              data-testid="tip-handle"
            >
              <rect
                x={x(line) - 14}
                y={M.top - 6}
                width={28}
                height={H - M.bottom - M.top + 6}
                fill="transparent"
              />
              <circle
                cx={x(line)}
                cy={M.top}
                r={7}
                fill="var(--accent)"
                stroke="var(--surface)"
                strokeWidth={2}
              />
            </g>
          </svg>
        </div>
        <p className="text-xs text-muted">{t("tip.howTo")}</p>
      </ChartFrame>

      <section
        className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
        aria-labelledby="tip-groups-h"
      >
        <h2 id="tip-groups-h" className="text-sm font-semibold">
          {t("tip.groups.title")}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-5">
          {ADOPTER_GROUPS.map((gid) => {
            const g = groupRows.find((r) => r.group === gid);
            if (!g) return null;
            return (
              <li
                key={gid}
                className="flex flex-col gap-1 rounded-lg border border-line p-3"
                data-testid={`tip-group-${gid}`}
              >
                <span className="text-xs font-medium">{label(g)}</span>
                <span className="text-xl font-semibold mono">{pct(lang, g.accepts, 0)}</span>
                <span className="text-xs text-muted">
                  {t("tip.groups.detail", {
                    size: pct(lang, g.size, 0),
                    buys: pct(lang, g.shares.BEV, 0),
                  })}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted">{t("tip.groups.note")}</p>
      </section>
    </div>
  );
}
