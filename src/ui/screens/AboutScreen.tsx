// About: what the app is, how it works, where the data comes from, what it can't do, and who
// helped. The former employer is never named here (CLAUDE.md, hard limits).
import { useT, type Key } from "../../i18n";
import { APP_VERSION } from "../../version";
import { useTour } from "../state/tour";
import { PageHeader } from "./shared";

const SECTIONS = ["what", "how", "ai", "data", "limits", "credits"] as const;

export function AboutScreen() {
  const t = useT();
  const start = useTour((s) => s.start);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("about.title")} lead={t("about.lead")}>
        <button
          type="button"
          onClick={start}
          className="h-9 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:opacity-90"
          data-testid="about-tour"
        >
          {t("about.tour")}
        </button>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-2">
        {SECTIONS.map((s) => (
          <section
            key={s}
            className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4 sm:p-5"
            aria-labelledby={`about-${s}`}
          >
            <h2 id={`about-${s}`} className="text-sm font-semibold">
              {t(`about.${s}.title` as Key)}
            </h2>
            <p className="max-w-prose text-sm leading-relaxed whitespace-pre-line text-muted">
              {t(`about.${s}.body` as Key)}
            </p>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted mono">{t("about.version", { version: APP_VERSION })}</p>
    </div>
  );
}
