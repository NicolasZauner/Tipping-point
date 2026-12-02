// A7 Market brief: "Write brief" on the market screen. Claude writes four fixed sections from the
// scenario's numbers; the number guard marks anything it can't match and blocks Download until
// the planner edits or regenerates. Without AI, the same sections come filled by code.
import * as Dialog from "@radix-ui/react-dialog";
import { Download, FileText, Pencil, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  briefData,
  recheckBrief,
  templateBrief,
  writeBrief,
  type BriefData,
} from "../../ai/a7/brief";
import type { AiFailure } from "../../ai/errors";
import type { NumberToken } from "../../ai/numberGuard";
import { loadInputs } from "../../data/inputs";
import type { Market } from "../../domain/types";
import { useLang, useT, type Key } from "../../i18n";
import type { Forecast } from "../../model/forecast";
import { sensitivity } from "../../model/scenarios";
import { getDownloads } from "../../platform/claude";
import { dec, pct } from "../lib/format";
import { GuardBadge, GuardedText } from "./GuardedText";
import { pageNow, useAfter, useSampleFn } from "./hooks";

const inp = loadInputs();

type Body = { text: string; tokens: NumberToken[]; escapes: number; source: "ai" | "template" };
type Phase =
  | { kind: "start" }
  | { kind: "writing"; text: string }
  | { kind: "ready"; body: Body }
  | { kind: "editing"; body: Body; draft: string }
  | { kind: "failed"; failure: AiFailure; partial: string };

/** Markdown with guard marks: headings, list items and paragraphs, offsets kept. */
function GuardedMarkdown({ text, tokens }: { text: string; tokens: readonly NumberToken[] }) {
  const raw = text.split("\n");
  const starts = raw.reduce<number[]>(
    (acc, _line, i) => [...acc, i === 0 ? 0 : (acc[i - 1] ?? 0) + (raw[i - 1]?.length ?? 0) + 1],
    [],
  );
  const lines = raw.map((line, i) => ({ line, start: starts[i] ?? 0 }));
  const slice = (start: number, from: number, s: string) =>
    tokens
      .filter((t) => t.start >= start + from && t.end <= start + from + s.length)
      .map((t) => ({ ...t, start: t.start - start - from, end: t.end - start - from }));
  return (
    <div className="flex flex-col gap-2 text-sm leading-relaxed" data-testid="brief-body">
      {lines.map(({ line, start }, i) => {
        if (!line.trim()) return null;
        const h = /^#{1,3}\s+/.exec(line);
        if (h) {
          const s = line.slice(h[0].length);
          return (
            <h3 key={i} className="mt-2 text-sm font-semibold">
              <GuardedText text={s} tokens={slice(start, h[0].length, s)} />
            </h3>
          );
        }
        const li = /^\s*[-*]\s+/.exec(line);
        if (li) {
          const s = line.slice(li[0].length);
          return (
            <p key={i} className="pl-4 -indent-3">
              • <GuardedText text={s} tokens={slice(start, li[0].length, s)} />
            </p>
          );
        }
        return (
          <p key={i}>
            <GuardedText text={line} tokens={slice(start, 0, line)} />
          </p>
        );
      })}
    </div>
  );
}

async function save(filename: string, text: string) {
  const downloads = await getDownloads();
  if (downloads) {
    await downloads.save({ filename, data: text });
    return;
  }
  // The offline copy has no runtime: an ordinary download link works there.
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BriefButton({
  forecast,
  market,
  scenarioName,
}: {
  forecast: Forecast;
  market: Market;
  scenarioName: string;
}) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const sample = useSampleFn();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "start" });
  const [data, setData] = useState<BriefData | null>(null);
  const [saved, setSaved] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const writing = phase.kind === "writing";
  const showStop = useAfter(writing, 2000);
  const marketName = t(`market.${market}` as Key);
  const fmt = useMemo(
    () => ({ pct: (x: number) => pct(lang, x, 1), dec: (x: number) => dec(lang, x, 1) }),
    [lang],
  );

  const ensureData = () => {
    if (data && data.market === market && data.scenario === scenarioName) return data;
    const d = briefData(
      inp,
      forecast,
      market,
      {
        market: marketName,
        scenario: scenarioName,
        lever: (id) => t(`sens.${id}` as Key),
      },
      sensitivity(inp, market, 2030),
    );
    setData(d);
    return d;
  };

  const template = () => {
    const d = ensureData();
    const text = templateBrief(d, lang, fmt);
    const g = recheckBrief(text, d, lang);
    setPhase({ kind: "ready", body: { text, ...g, source: "template" } });
  };

  const write = async () => {
    const d = ensureData();
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setSaved(false);
    setPhase({ kind: "writing", text: "" });
    const res = await writeBrief(sample ?? null, d, lang, {
      now: pageNow,
      signal: ctl.signal,
      onText: (text) => setPhase((p) => (p.kind === "writing" ? { kind: "writing", text } : p)),
    });
    if (ctl.signal.aborted && !res.ok) {
      setPhase({ kind: "start" });
      return;
    }
    setPhase(
      res.ok
        ? {
            kind: "ready",
            body: { text: res.text, tokens: res.tokens, escapes: res.escapes, source: "ai" },
          }
        : { kind: "failed", failure: res.failure, partial: res.partial },
    );
  };

  const body = phase.kind === "ready" || phase.kind === "editing" ? phase.body : null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setSaved(false);
          // Compute after the dialog paints: the drivers take a moment.
          setTimeout(() => (sample ? setPhase({ kind: "start" }) : template()), 0);
        } else abort.current?.abort();
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium hover:bg-surface-2"
          data-testid="brief-open"
        >
          <FileText size={14} aria-hidden />
          {t("brief.open")}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/30" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-40 flex max-h-[90vh] w-[min(720px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-xl"
          data-testid="brief"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <Dialog.Title className="text-base font-semibold">
                {t("brief.title", { market: marketName })}
              </Dialog.Title>
              <Dialog.Description className="text-xs text-muted">
                {t("brief.lead", { scenario: scenarioName })}
              </Dialog.Description>
            </div>
            <Dialog.Close
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:text-fg"
              aria-label={t("trace.close")}
            >
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>

          {phase.kind === "start" ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void write()}
                className="h-9 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90"
                data-testid="brief-write"
              >
                {t("brief.write")}
              </button>
              <button
                type="button"
                onClick={template}
                className="h-9 rounded-lg border border-line px-3 text-sm"
              >
                {t("brief.template")}
              </button>
            </div>
          ) : null}

          {phase.kind === "writing" ? (
            <div className="flex flex-col gap-2" aria-live="polite">
              <p className="text-sm text-muted whitespace-pre-wrap">
                {phase.text || t("ai.thinking")}
              </p>
              {showStop ? (
                <button
                  type="button"
                  onClick={() => abort.current?.abort()}
                  className="h-8 self-start rounded-md border border-line px-3 text-xs"
                >
                  {t("ai.stop")}
                </button>
              ) : null}
            </div>
          ) : null}

          {phase.kind === "failed" ? (
            <div className="flex flex-col gap-2">
              {phase.partial ? <p className="text-sm text-muted">{phase.partial}</p> : null}
              <p role="alert" className="text-sm text-[var(--warn)]">
                {t(`ai.error.${phase.failure.action}` as Key, { code: phase.failure.code })}
              </p>
              <div className="flex gap-2">
                {phase.failure.action !== "hide" ? (
                  <button
                    type="button"
                    onClick={() => void write()}
                    className="h-8 rounded-md border border-line px-3 text-xs"
                  >
                    {t("ai.tryAgain")}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={template}
                  className="h-8 rounded-md border border-line px-3 text-xs"
                >
                  {t("brief.template")}
                </button>
              </div>
            </div>
          ) : null}

          {body ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                  {body.source === "ai" ? t("brief.draftAi") : t("brief.draftTemplate")}
                </span>
                <GuardBadge escapes={body.escapes} />
              </div>
              {phase.kind === "editing" ? (
                <textarea
                  value={phase.draft}
                  onChange={(e) => setPhase({ ...phase, draft: e.target.value })}
                  rows={16}
                  className="mono rounded-md border border-line bg-surface p-2 text-xs"
                  aria-label={t("brief.edit")}
                  data-testid="brief-editor"
                />
              ) : (
                <GuardedMarkdown text={body.text} tokens={body.tokens} />
              )}
              {body.escapes > 0 ? (
                <p className="text-xs text-[var(--warn)]" data-testid="brief-blocked">
                  {t("brief.blocked")}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {phase.kind === "editing" ? (
                  <button
                    type="button"
                    onClick={() => {
                      const d = ensureData();
                      const g = recheckBrief(phase.draft, d, lang);
                      setPhase({ kind: "ready", body: { ...phase.body, text: phase.draft, ...g } });
                    }}
                    className="h-9 rounded-lg border border-line px-3 text-sm font-medium"
                    data-testid="brief-recheck"
                  >
                    {t("brief.recheck")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPhase({ kind: "editing", body: body, draft: body.text })}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm"
                  >
                    <Pencil size={14} aria-hidden />
                    {t("brief.edit")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={body.escapes > 0 || phase.kind === "editing"}
                  onClick={() => {
                    void save(`tipping-point-brief-${market}.md`, body.text).then(() =>
                      setSaved(true),
                    );
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
                  data-testid="brief-download"
                >
                  <Download size={14} aria-hidden />
                  {t("brief.download")}
                </button>
                {sample && body.source === "ai" ? (
                  <button
                    type="button"
                    onClick={() => void write()}
                    className="h-9 rounded-lg border border-line px-3 text-sm"
                  >
                    {t("brief.regenerate")}
                  </button>
                ) : null}
              </div>
              {saved ? <p className="text-xs text-muted">{t("brief.saved")}</p> : null}
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
