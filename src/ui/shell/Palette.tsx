// Command palette (Ctrl or Cmd + K): jump to a screen, a market or a scenario, switch language or
// theme, start the tour or presenter mode. Type to filter, arrows to move, Enter to run.
import * as Dialog from "@radix-ui/react-dialog";
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MARKETS } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import { FORECAST_SCENARIOS } from "../../model/forecast";
import { useApp } from "../state/app";
import { useTour } from "../state/tour";

type Command = { id: string; group: Key; label: string; run: () => void };

export function Palette({
  nav,
  navigate,
}: {
  nav: readonly { path: string; key: Key }[];
  navigate: (p: string) => void;
}) {
  const t = useT();
  const { lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const commands = useMemo<Command[]>(() => {
    const app = useApp.getState;
    return [
      ...nav.map((n) => ({
        id: `nav${n.path}`,
        group: "palette.screens" as Key,
        label: t(n.key),
        run: () => navigate(n.path),
      })),
      ...MARKETS.map((m) => ({
        id: `market-${m}`,
        group: "palette.markets" as Key,
        label: t(`market.${m}` as Key),
        run: () => {
          app().setMarket(m);
          navigate("/market");
        },
      })),
      ...FORECAST_SCENARIOS.map((s) => ({
        id: `scenario-${s}`,
        group: "palette.scenarios" as Key,
        label: s === "base" ? t("scenario.base") : `${s} · ${t(`scenario.${s}` as Key)}`,
        run: () => app().setScenario(s),
      })),
      {
        id: "tour",
        group: "palette.actions",
        label: t("palette.tour"),
        run: () => useTour.getState().start(),
      },
      {
        id: "presenter",
        group: "palette.actions",
        label: t("palette.presenter"),
        run: () => useTour.getState().setPresenter(!useTour.getState().presenter),
      },
      {
        id: "lang",
        group: "palette.actions",
        label: t("palette.lang"),
        run: () => setLang(lang === "en" ? "de" : "en"),
      },
      ...(["light", "dark", "system"] as const).map((th) => ({
        id: `theme-${th}`,
        group: "palette.actions" as Key,
        label: t("palette.theme", { theme: t(`theme.${th}` as Key) }),
        run: () => app().setTheme(th),
      })),
    ];
  }, [nav, navigate, t, lang, setLang]);

  const shown = commands.filter((c) => c.label.toLowerCase().includes(q.trim().toLowerCase()));
  const pick = (c: Command | undefined) => {
    if (!c) return;
    setOpen(false);
    setQ("");
    c.run();
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setQ("");
        setActive(0);
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-sm text-muted hover:text-fg"
          data-testid="palette-open"
          data-chrome
        >
          <Search size={14} aria-hidden />
          <span className="sr-only sm:not-sr-only">{t("palette.open")}</span>
          <kbd className="hidden rounded border border-line px-1 text-[10px] mono sm:inline">
            {t("palette.kbd")}
          </kbd>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
        <Dialog.Content
          className="fixed left-1/2 top-[12vh] z-50 flex w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xl"
          data-testid="palette"
        >
          <Dialog.Title className="sr-only">{t("palette.title")}</Dialog.Title>
          <Dialog.Description className="sr-only">{t("palette.help")}</Dialog.Description>
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(shown.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                pick(shown[active]);
              }
            }}
            placeholder={t("palette.placeholder")}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={shown[active] ? `cmd-${shown[active].id}` : undefined}
            aria-label={t("palette.title")}
            className="h-12 border-b border-line bg-surface px-4 text-sm outline-none"
            data-testid="palette-input"
          />
          <ul
            id="palette-list"
            role="listbox"
            aria-label={t("palette.title")}
            className="max-h-[50vh] overflow-y-auto p-1"
          >
            {shown.length === 0 ? (
              <li className="px-3 py-2 text-sm text-muted">{t("palette.none")}</li>
            ) : null}
            {shown.map((c, i) => (
              <li
                key={c.id}
                id={`cmd-${c.id}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(c)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm ${i === active ? "bg-surface-2" : ""}`}
              >
                <span>{c.label}</span>
                <span className="text-xs text-muted">{t(c.group)}</span>
              </li>
            ))}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
