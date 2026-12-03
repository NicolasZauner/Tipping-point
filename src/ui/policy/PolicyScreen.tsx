// A3 Policy reader screen (TP P12): paste a programme or tax text, Claude extracts the programmes
// with a source passage for every field, code checks them, you confirm field by field, and a
// confirmed grant goes into the studio as lever changes. The passages light up in the text.
import { Check, FileSearch } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { readPolicy, toLevers, FIELDS, type Field, type Programme } from "../../ai/a3/reader";
import { A3_EVAL_CASES } from "../../ai/a3/evals";
import type { AiFailure } from "../../ai/errors";
import { loadInputs } from "../../data/inputs";
import { useLang, useT, type Key } from "../../i18n";
import { formatNumber } from "../../i18n";
import { pageNow, useAfter, useSampleFn } from "../ai/hooks";
import { PageHeader } from "../screens/shared";
import { useApp } from "../state/app";
import { useStudio } from "../state/studio";
import { describeChange } from "../studio/levers";

const inp = loadInputs();
const EXAMPLES = ["es-2026", "fr-2026", "de-company-car"] as const;

type Item = {
  programme: Programme;
  problems: Partial<Record<Field, string>>;
  confirmed: Partial<Record<Field, boolean>>;
  edited: Partial<Record<Field, boolean>>;
};
type Phase =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "done"; items: Item[]; text: string }
  | { kind: "failed"; failure: AiFailure };

/** Fields a planner must tick before a programme can go into the studio (when they hold a value). */
const REQUIRED: readonly Field[] = [
  "market",
  "kind",
  "start",
  "end",
  "powertrains",
  "buyerTypes",
  "amount",
  "priceCap",
];

function fieldValue(
  t: (k: Key, v?: Record<string, string | number>) => string,
  lang: "en" | "de",
  p: Programme,
  f: Field,
): string {
  const eur = (v: number) => `€${formatNumber(lang, v, 0)}`;
  switch (f) {
    case "market":
      return t(`market.${p.market}` as Key);
    case "name":
      return p.name;
    case "kind":
      return t(`policy.kind.${p.kind}` as Key);
    case "start":
    case "end":
      return p[f] ?? t("policy.none");
    case "powertrains":
      return p.powertrains.map((k) => t(`pt.${k}` as Key)).join(", ") || t("policy.none");
    case "buyerTypes":
      return p.buyerTypes.length === 0
        ? t("policy.allBuyers")
        : p.buyerTypes.map((b) => t(`buyer.${b}` as Key)).join(", ");
    case "amount": {
      const a = p.amount;
      if (a.type === "tiered")
        return (
          (a.tiers ?? [])
            .map(
              (x) =>
                `${x.condition}: ${p.kind === "grant" ? eur(x.value) : formatNumber(lang, x.value, 2)}`,
            )
            .join(" · ") || t("policy.none")
        );
      if (a.value === null) return t("policy.none");
      return a.type === "fixed"
        ? p.kind === "grant" || p.kind === "registration-tax"
          ? eur(a.value)
          : formatNumber(lang, a.value, 2)
        : `${formatNumber(lang, a.value, 2)}% ${t(`policy.amount.${a.type}` as Key)}`;
    }
    case "priceCap":
      return p.priceCap
        ? `${eur(p.priceCap.value)} ${t(`policy.basis.${p.priceCap.basis}` as Key)}`
        : t("policy.none");
    case "conditions":
      return p.conditions.join(" · ") || t("policy.none");
  }
}

/** The pasted text with every passage marked; the focused field's passage stands out. */
function SourceText({
  text,
  passages,
  focus,
}: {
  text: string;
  passages: string[];
  focus: string | null;
}) {
  const spans: { start: number; end: number; strong: boolean }[] = [];
  for (const p of passages) {
    const at = text.indexOf(p);
    if (at >= 0) spans.push({ start: at, end: at + p.length, strong: p === focus });
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const parts: { s: string; mark: 0 | 1 | 2 }[] = [];
  let pos = 0;
  for (const sp of spans) {
    if (sp.start < pos) continue;
    parts.push(
      { s: text.slice(pos, sp.start), mark: 0 },
      { s: text.slice(sp.start, sp.end), mark: sp.strong ? 2 : 1 },
    );
    pos = sp.end;
  }
  parts.push({ s: text.slice(pos), mark: 0 });
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed" data-testid="policy-source">
      {parts.map((p, i) =>
        p.mark === 0 ? (
          <span key={i}>{p.s}</span>
        ) : (
          <mark
            key={i}
            className={
              p.mark === 2
                ? "rounded bg-accent px-0.5 text-accent-fg"
                : "rounded bg-accent-soft px-0.5 text-fg"
            }
          >
            {p.s}
          </mark>
        ),
      )}
    </p>
  );
}

export function PolicyScreen({ go }: { go: (p: string) => void }) {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const sample = useSampleFn();
  const setScenario = useApp((s) => s.setScenario);
  const scenario = useApp((s) => s.scenario);
  const studio = useStudio();
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [focus, setFocus] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const reading = phase.kind === "reading";
  const showStop = useAfter(reading, 2000);

  const read = async () => {
    if (!text.trim()) return;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase({ kind: "reading" });
    const res = await readPolicy(sample ?? null, text, { now: pageNow, signal: ctl.signal });
    if (ctl.signal.aborted && !res.ok) {
      setPhase({ kind: "idle" });
      return;
    }
    setPhase(
      res.ok
        ? {
            kind: "done",
            text,
            items: res.programmes.map((p) => ({ ...p, confirmed: {}, edited: {} })),
          }
        : { kind: "failed", failure: res.failure },
    );
  };

  const update = (i: number, fn: (it: Item) => Item) =>
    setPhase((p) =>
      p.kind === "done" ? { ...p, items: p.items.map((it, j) => (j === i ? fn(it) : it)) } : p,
    );

  const passages = useMemo(
    () =>
      phase.kind === "done"
        ? phase.items.flatMap((it) => Object.values(it.programme.passages))
        : [],
    [phase],
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("policy.title")} lead={t("policy.lead")} />

      {!sample ? (
        <p
          className="rounded-xl border border-line bg-surface p-4 text-sm"
          data-testid="policy-no-ai"
        >
          {t("policy.noAi")}{" "}
          <a
            href="#/studio"
            onClick={(e) => {
              e.preventDefault();
              go("/studio");
            }}
            className="underline underline-offset-2"
          >
            {t("policy.toStudio")}
          </a>
        </p>
      ) : (
        <form
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void read();
          }}
        >
          <label htmlFor="policy-text" className="text-sm font-medium">
            {t("policy.paste")}
          </label>
          <textarea
            id="policy-text"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={reading}
            className="rounded-md border border-line bg-surface p-2 text-sm"
            data-testid="policy-text"
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">{t("policy.examples")}</span>
            {EXAMPLES.map((id) => {
              const c = A3_EVAL_CASES.find((x) => x.id === id);
              return c ? (
                <button
                  key={id}
                  type="button"
                  onClick={() => setText(c.text)}
                  disabled={reading}
                  className="rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:text-fg"
                >
                  {t(`policy.example.${id}` as Key)}
                </button>
              ) : null;
            })}
          </div>
          <p className="text-xs text-muted">{t("policy.exampleNote")}</p>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={reading || !text.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
              data-testid="policy-read"
            >
              <FileSearch size={14} aria-hidden />
              {t("policy.read")}
            </button>
            {reading && showStop ? (
              <button
                type="button"
                onClick={() => abort.current?.abort()}
                className="h-9 rounded-lg border border-line px-3 text-sm"
              >
                {t("ai.stop")}
              </button>
            ) : null}
            {reading ? <span className="text-sm text-muted">{t("policy.reading")}</span> : null}
          </div>
        </form>
      )}

      {phase.kind === "failed" ? (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--warn)] bg-surface p-4">
          <p role="alert" className="text-sm text-[var(--warn)]">
            {t(`ai.error.${phase.failure.action}` as Key, { code: phase.failure.code })}
          </p>
          {phase.failure.action !== "hide" ? (
            <button
              type="button"
              onClick={() => void read()}
              className="h-8 self-start rounded-md border border-line px-3 text-xs"
            >
              {t("ai.tryAgain")}
            </button>
          ) : null}
        </div>
      ) : null}

      {phase.kind === "done" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="flex flex-col gap-4">
            {phase.items.map((it, i) => {
              const p = it.programme;
              const needed = REQUIRED;
              const allConfirmed = needed.every((f) => it.confirmed[f]);
              const plan = toLevers(p, inp);
              return (
                <section
                  key={i}
                  className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5"
                  data-testid="policy-programme"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                      {t("ai.badge.ai")}
                    </span>
                    <h2 className="text-sm font-semibold">{p.name}</h2>
                  </div>
                  <ul className="flex flex-col divide-y divide-line">
                    {FIELDS.map((f) => {
                      const problem = it.problems[f];
                      const passage = p.passages[f];
                      const conf = p.confidence[f];
                      const canConfirm = !problem || it.edited[f];
                      return (
                        <li
                          key={f}
                          className="grid gap-1 py-2 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-start sm:gap-3"
                          onMouseEnter={() => setFocus(passage ?? null)}
                          onFocus={() => setFocus(passage ?? null)}
                          data-testid={`policy-field-${f}`}
                        >
                          <span className="text-xs text-muted">
                            {t(`policy.field.${f}` as Key)}
                          </span>
                          <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                            {f === "amount" && p.amount.type === "fixed" ? (
                              <input
                                type="number"
                                value={p.amount.value ?? ""}
                                onChange={(e) =>
                                  update(i, (x) => ({
                                    ...x,
                                    programme: {
                                      ...x.programme,
                                      amount: {
                                        ...x.programme.amount,
                                        value:
                                          e.target.value === "" ? null : Number(e.target.value),
                                      },
                                    },
                                    edited: { ...x.edited, amount: true },
                                    confirmed: { ...x.confirmed, amount: false },
                                  }))
                                }
                                className="h-8 w-40 rounded-md border border-line bg-surface px-2 mono"
                                aria-label={t("policy.field.amount")}
                                data-testid="policy-amount"
                              />
                            ) : (
                              <span
                                className={problem && !it.edited[f] ? "text-[var(--warn)]" : ""}
                              >
                                {fieldValue(t, lang, p, f)}
                              </span>
                            )}
                            {passage ? (
                              <span className="text-xs text-muted">“{passage}”</span>
                            ) : null}
                            {problem && !it.edited[f] ? (
                              <span className="text-xs text-[var(--warn)]">
                                {t("policy.problem", { reason: problem })}
                              </span>
                            ) : null}
                            {it.edited[f] ? (
                              <span className="text-xs text-muted">{t("policy.edited")}</span>
                            ) : null}
                            {conf && conf !== "high" ? (
                              <span className="text-xs text-muted">
                                {t(`policy.conf.${conf}` as Key)}
                              </span>
                            ) : null}
                          </div>
                          <label className="flex items-center gap-1.5 text-xs">
                            <input
                              type="checkbox"
                              checked={it.confirmed[f] ?? false}
                              disabled={!canConfirm}
                              onChange={(e) =>
                                update(i, (x) => ({
                                  ...x,
                                  confirmed: { ...x.confirmed, [f]: e.target.checked },
                                }))
                              }
                              data-testid={`policy-confirm-${f}`}
                            />
                            {t("policy.ok")}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-col gap-2 rounded-lg bg-surface-2 p-3 text-sm">
                    <span className="text-xs font-medium">
                      {t("policy.levers", { count: plan.changes.length })}
                    </span>
                    {plan.changes.slice(0, 6).map((c, j) => (
                      <span key={j} className="text-xs">
                        {describeChange(t, lang, c)}
                      </span>
                    ))}
                    {plan.changes.length > 6 ? (
                      <span className="text-xs text-muted">
                        {t("policy.more", { count: plan.changes.length - 6 })}
                      </span>
                    ) : null}
                    {plan.notes.map((n, j) => (
                      <span key={j} className="text-xs text-muted">
                        {t(n.key as Key, n.values)}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        update(i, (x) => ({
                          ...x,
                          confirmed: Object.fromEntries(
                            FIELDS.filter((f) => !x.problems[f] || x.edited[f]).map((f) => [
                              f,
                              true,
                            ]),
                          ),
                        }))
                      }
                      className="h-9 rounded-lg border border-line px-3 text-sm"
                      data-testid="policy-confirm-all"
                    >
                      {t("policy.confirmClean")}
                    </button>
                    <button
                      type="button"
                      disabled={!allConfirmed || plan.changes.length === 0}
                      onClick={() => {
                        const start = scenario === "custom" ? studio.start : scenario;
                        const kept = scenario === "custom" ? studio.changes : [];
                        studio.replace([...kept, ...plan.changes], start);
                        setScenario("custom");
                        go("/studio");
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
                      data-testid="policy-to-studio"
                    >
                      <Check size={14} aria-hidden />
                      {t("policy.add")}
                    </button>
                    {!allConfirmed ? (
                      <span className="text-xs text-muted">{t("policy.confirmFirst")}</span>
                    ) : null}
                  </div>
                </section>
              );
            })}
          </div>
          <aside className="flex flex-col gap-2 self-start rounded-xl border border-line bg-surface p-4 lg:sticky lg:top-4">
            <h2 className="text-sm font-semibold">{t("policy.source")}</h2>
            <SourceText text={phase.text} passages={passages} focus={focus} />
          </aside>
        </div>
      ) : null}
    </div>
  );
}
