// An AI answer with every number the guard couldn't match marked, so a reader sees at once which
// figures didn't come from the data (docs/ai-contracts.md, number guard).
import type { NumberToken } from "../../ai/numberGuard";
import { useT } from "../../i18n";

export function GuardedText({ text, tokens }: { text: string; tokens: readonly NumberToken[] }) {
  const t = useT();
  const out: (string | NumberToken)[] = [];
  let at = 0;
  for (const tok of [...tokens].sort((a, b) => a.start - b.start)) {
    if (tok.matched || tok.start < at) continue;
    out.push(text.slice(at, tok.start), tok);
    at = tok.end;
  }
  out.push(text.slice(at));
  return (
    <>
      {out.map((p, i) =>
        typeof p === "string" ? (
          <span key={i}>{p}</span>
        ) : (
          <mark
            key={i}
            className="rounded bg-[var(--warn)]/15 px-0.5 text-[var(--warn)] underline decoration-dotted"
            title={t("guard.unmatched")}
            data-testid="guard-escape"
          >
            {p.text}
          </mark>
        ),
      )}
    </>
  );
}

export function GuardBadge({ escapes }: { escapes: number }) {
  const t = useT();
  return escapes === 0 ? (
    <span
      className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted"
      data-testid="guard-ok"
    >
      {t("guard.ok")}
    </span>
  ) : (
    <span
      className="rounded-full border border-[var(--warn)] px-2 py-0.5 text-[11px] text-[var(--warn)]"
      data-testid="guard-check"
    >
      {t("guard.check", { count: escapes })}
    </span>
  );
}
