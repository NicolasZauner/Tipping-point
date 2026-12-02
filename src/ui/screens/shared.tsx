import type { ReactNode } from "react";
import {
  BUYER_TYPES,
  MARKETS,
  VEHICLE_CLASSES,
  type BuyerType,
  type Market,
  type VehicleClass,
} from "../../domain/types";
import { useT, type Key } from "../../i18n";
import { loadInputs } from "../../data/inputs";

const inp = loadInputs();
export const CO2_TARGET_2020 = inp.common.euCo2Target["2020"]?.value ?? 115.1;
export const CO2_TARGET_2025 = inp.common.euCo2Target["2025"]?.value ?? 93.6;
export const CO2_TARGET_2030 = inp.common.euCo2Target["2030"]?.value ?? 49.5;

/** A row of toggle buttons for one choice (market, class, buyer). Arrow keys move along it. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  render,
  testId,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  render: (v: T) => ReactNode;
  testId?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted" id={`${testId ?? label}-label`}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={`${testId ?? label}-label`}
        className="flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1"
        data-testid={testId}
      >
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={o === value}
            tabIndex={o === value ? 0 : -1}
            onClick={() => onChange(o)}
            onKeyDown={(e) => {
              const i = options.indexOf(o);
              const d =
                e.key === "ArrowRight" || e.key === "ArrowDown"
                  ? 1
                  : e.key === "ArrowLeft" || e.key === "ArrowUp"
                    ? -1
                    : 0;
              if (!d) return;
              e.preventDefault();
              const next = options[(i + d + options.length) % options.length] as T;
              onChange(next);
              const sib = e.currentTarget.parentElement?.children[options.indexOf(next)] as
                HTMLElement | undefined;
              sib?.focus();
            }}
            className={`min-h-9 rounded-md px-3 text-sm ${o === value ? "bg-surface-2 font-medium text-fg shadow-sm" : "text-muted hover:text-fg"}`}
          >
            {render(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function MarketPicker({
  value,
  onChange,
}: {
  value: Market;
  onChange: (m: Market) => void;
}) {
  const t = useT();
  return (
    <Segmented
      label={t("pick.market")}
      options={MARKETS}
      value={value}
      onChange={onChange}
      render={(m) => t(`market.${m}` as Key)}
      testId="market-picker"
    />
  );
}

export function ClassPicker({
  value,
  onChange,
}: {
  value: VehicleClass;
  onChange: (c: VehicleClass) => void;
}) {
  const t = useT();
  return (
    <Segmented
      label={t("pick.class")}
      options={VEHICLE_CLASSES}
      value={value}
      onChange={onChange}
      render={(c) => t(`mapper.class.${c}` as Key)}
      testId="class-picker"
    />
  );
}

export function BuyerPicker({
  value,
  onChange,
}: {
  value: BuyerType;
  onChange: (b: BuyerType) => void;
}) {
  const t = useT();
  return (
    <Segmented
      label={t("pick.buyer")}
      options={BUYER_TYPES}
      value={value}
      onChange={onChange}
      render={(b) => t(`buyer.${b}` as Key)}
      testId="buyer-picker"
    />
  );
}

export function Kpi({
  label,
  value,
  note,
  testId,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  testId?: string;
}) {
  return (
    <div
      className="flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-surface p-4"
      data-testid={testId}
    >
      <span className="text-xs text-muted">{label}</span>
      <span className="text-2xl font-semibold tracking-tight mono">{value}</span>
      {note ? <span className="text-xs text-muted">{note}</span> : null}
    </div>
  );
}

export function PageHeader({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-prose text-sm text-muted">{lead}</p>
      </div>
      {children ? <div className="flex flex-wrap items-end gap-4">{children}</div> : null}
    </div>
  );
}
