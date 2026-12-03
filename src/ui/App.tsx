import { Compass, Monitor, Moon, Presentation, Sun } from "lucide-react";
import { useEffect } from "react";
import { Route, Router, Switch, useLocation } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { useLang, useT, type Key } from "../i18n";
import { FORECAST_SCENARIOS, type ScenarioKey } from "../model/forecast";
import { Copilot } from "./ai/Copilot";
import { TraceDrawer } from "./ai/TraceDrawer";
import { ChecksScreen } from "./ChecksScreen";
import { MapperScreen } from "./mapper/MapperScreen";
import { MarketScreen } from "./screens/MarketScreen";
import { OverviewScreen } from "./screens/OverviewScreen";
import { SegmentsScreen } from "./screens/SegmentsScreen";
import { TcoLabScreen } from "./screens/TcoLabScreen";
import { TippingScreen } from "./screens/TippingScreen";
import { StudioScreen } from "./studio/StudioScreen";
import { PolicyScreen } from "./policy/PolicyScreen";
import { QualityScreen } from "./quality/QualityScreen";
import { useStudio } from "./state/studio";
import { useTour } from "./state/tour";
import { Tour } from "./tour/Tour";
import { Palette } from "./shell/Palette";
import { AboutScreen } from "./screens/AboutScreen";
import { BacktestScreen } from "./screens/BacktestScreen";
import { applyTheme, useApp, type Theme } from "./state/app";

const NAV = [
  { path: "/overview", key: "nav.overview" },
  { path: "/market", key: "nav.market" },
  { path: "/tipping", key: "nav.tipping" },
  { path: "/studio", key: "nav.studio" },
  { path: "/policy", key: "nav.policy" },
  { path: "/tco", key: "nav.tco" },
  { path: "/segments", key: "nav.segments" },
  { path: "/backtest", key: "nav.backtest" },
  { path: "/mapper", key: "nav.mapper" },
  { path: "/checks", key: "nav.checks" },
  { path: "/quality", key: "nav.quality" },
  { path: "/about", key: "nav.about" },
] as const satisfies readonly { path: string; key: Key }[];

const THEMES: Theme[] = ["system", "light", "dark"];

function ScenarioSelect() {
  const t = useT();
  const { scenario, setScenario } = useApp();
  const changes = useStudio((s) => s.changes.length);
  return (
    <label className="flex min-w-0 items-center gap-2 text-sm">
      <span className="text-muted">{t("scenario.label")}</span>
      <select
        id="scenario-select"
        value={scenario}
        onChange={(e) => setScenario(e.target.value as ScenarioKey)}
        className="min-h-9 min-w-0 max-w-[260px] rounded-md border border-line bg-surface px-2 text-sm"
      >
        {FORECAST_SCENARIOS.map((s) => (
          <option key={s} value={s}>
            {s === "base" ? t("scenario.base") : `${s} · ${t(`scenario.${s}` as Key)}`}
          </option>
        ))}
        {changes > 0 || scenario === "custom" ? (
          <option value="custom">{t("scenario.custom.option", { count: changes })}</option>
        ) : null}
      </select>
    </label>
  );
}

function CustomDetail({ go }: { go: (p: string) => void }) {
  const t = useT();
  const { start, changes } = useStudio();
  const startName = start === "base" ? t("scenario.base") : t(`scenario.${start}` as Key);
  return (
    <>
      {t("scenario.custom.detail", { start: startName, count: changes.length })}{" "}
      <a
        href="#/studio"
        onClick={(e) => {
          e.preventDefault();
          go("/studio");
        }}
        className="underline underline-offset-2"
      >
        {t("scenario.custom.edit")}
      </a>
    </>
  );
}

function TourButtons() {
  const t = useT();
  const { start, presenter, setPresenter } = useTour();
  return (
    <>
      <button
        type="button"
        onClick={start}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-sm text-muted hover:text-fg"
        data-testid="tour-start"
      >
        <Compass size={14} aria-hidden />
        <span className="sr-only sm:not-sr-only">{t("tour.start")}</span>
      </button>
      <button
        type="button"
        onClick={() => setPresenter(!presenter)}
        aria-pressed={presenter}
        className={`hidden h-9 w-9 items-center justify-center rounded-md border text-muted hover:text-fg sm:inline-flex ${presenter ? "border-accent text-accent" : "border-line"}`}
        aria-label={t("tour.presenter")}
        title={t("tour.presenter")}
        data-testid="presenter"
      >
        <Presentation size={16} aria-hidden />
      </button>
    </>
  );
}

function ThemeToggle() {
  const t = useT();
  const { theme, setTheme } = useApp();
  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] ?? "system";
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <button
      type="button"
      id="theme-toggle"
      onClick={() => setTheme(next)}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line text-muted hover:text-fg"
      aria-label={t("theme.label", { theme: t(`theme.${theme}` as Key) })}
      title={t("theme.label", { theme: t(`theme.${theme}` as Key) })}
    >
      <Icon size={16} aria-hidden />
    </button>
  );
}

function Shell() {
  const t = useT();
  const { lang, setLang } = useLang();
  const [location, navigate] = useLocation();
  const scenario = useApp((s) => s.scenario);
  const theme = useApp((s) => s.theme);
  useEffect(() => applyTheme(theme), [theme]);
  const current = location === "/" ? "/overview" : location;

  return (
    <div className="mx-auto flex min-h-screen max-w-[1280px] flex-col gap-6 py-6">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:rounded focus:bg-surface focus:p-2"
      >
        {t("nav.skip")}
      </a>
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <span className="text-lg font-semibold tracking-tight">{t("app.title")}</span>
            <span className="hidden text-xs text-muted mono sm:inline">{t("app.eyebrow")}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ScenarioSelect />
            <Copilot go={(p) => navigate(p)} />
            <Palette nav={NAV} navigate={(p) => navigate(p)} />
            <TourButtons />
            <span data-chrome className="contents">
              <TraceDrawer />
              <ThemeToggle />
            </span>
            <button
              type="button"
              id="lang-toggle"
              onClick={() => setLang(lang === "en" ? "de" : "en")}
              className="h-9 rounded-md border border-line px-2 text-xs text-muted hover:text-fg"
            >
              <span className="sr-only">{t("lang.label")}: </span>
              {t("lang.toggle")}
            </button>
          </div>
        </div>
        <nav aria-label={t("nav.label")} className="chart-scroll -mx-1 px-1">
          <ul className="flex w-max gap-1 border-b border-line">
            {NAV.map((n) => {
              const on = current === n.path;
              return (
                <li key={n.path}>
                  <a
                    href={`#${n.path}`}
                    id={`nav-${n.path.slice(1)}`}
                    aria-current={on ? "page" : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(n.path);
                      window.scrollTo({ top: 0 });
                    }}
                    className={`-mb-px inline-flex min-h-10 items-center border-b-2 px-3 text-sm ${on ? "border-accent font-medium text-fg" : "border-transparent text-muted hover:text-fg"}`}
                  >
                    {t(n.key)}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
        {scenario !== "base" ? (
          <p
            className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-fg"
            data-testid="scenario-banner"
          >
            <strong className="font-semibold">{t(`scenario.${scenario}` as Key)}:</strong>{" "}
            {scenario === "custom" ? (
              <CustomDetail go={(p) => navigate(p)} />
            ) : (
              t(`scenario.${scenario}.detail` as Key)
            )}
          </p>
        ) : null}
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Switch>
          <Route path="/market" component={MarketScreen} />
          <Route path="/tipping" component={TippingScreen} />
          <Route path="/studio">
            <StudioScreen go={(p) => navigate(p)} />
          </Route>
          <Route path="/policy">
            <PolicyScreen go={(p) => navigate(p)} />
          </Route>
          <Route path="/quality" component={QualityScreen} />
          <Route path="/tco" component={TcoLabScreen} />
          <Route path="/segments" component={SegmentsScreen} />
          <Route path="/mapper" component={MapperScreen} />
          <Route path="/checks" component={ChecksScreen} />
          <Route path="/about" component={AboutScreen} />
          <Route path="/backtest" component={BacktestScreen} />
          <Route>
            <OverviewScreen go={(p) => navigate(p)} />
          </Route>
        </Switch>
      </main>
      <footer className="border-t border-line pt-4 text-xs text-muted" data-chrome>
        {t("app.footer")}
      </footer>
      <Tour navigate={navigate} />
    </div>
  );
}

export function App() {
  return (
    <Router hook={useHashLocation}>
      <Shell />
    </Router>
  );
}
