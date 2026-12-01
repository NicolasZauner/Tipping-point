# Model assumptions and flags (days 2 and 3: TP P8 to P10)

What the model code assumes beyond the passports in `inputs.json`, and what to watch. Each item
says where it lives in the code. Numbers in this file come from the uncalibrated prior run;
calibration (day 3) replaces the priors.

## Decisions taken on 1 Dec 2026

1. **Hybrids.** The model's FHEV is a full hybrid. ACEA's "HEV" also counts mild hybrids, whose
   running costs are close to a petrol car's, so a share of ACEA HEV moves to ICE before the model
   is compared with history (`observedShares` in `src/model/market.ts`). The mild share is an
   assumption per market: Germany 65% (German 48 V systems everywhere), Italy 55% (Fiat and
   Stellantis mild hybrids), France, Spain and Belgium 45%, the Netherlands 35% (Toyota and Renault
   full hybrids dominate). Range ±15 points; the calibration will show whether the FHEV appeal
   constant needs a per-market term (model spec section 6).
2. **Fuel.** 2025 is the reference. After 2025, fuel stays at its 2025 level in real terms
   (`fuelPricePath` = 0). The 2026 spike (Middle East conflict, Strait of Hormuz closure) is stored
   as the year-to-date average and becomes a "fuel shock" scenario on day 3, not the base. ETS2
   adds its carbon cost from 2028 (€45/t, about €0.12/L petrol with VAT).
3. **Buyer and class mix.** Germany now comes from data: KBA 2025 says 33.6% private holders, and
   the KBA segment shares run through the app's own KBA mapping, then the premium rule (premium
   brands assumed at 29% of registrations). Germany's class mix: small 18%, medium 17%, large 36%,
   premium 29%. The other five markets stay estimates (low confidence) until a planner pastes
   their national segment tables into the segment mapper; the workbook says so on each row.

## Assumptions in the code

| #   | Assumption                                                                                                                                                                                                                                                   | Where                   | Why it's acceptable for now                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Vehicle price trends run backwards into 2018-2024 (a 2018 BEV was about 19% dearer in real terms than 2025).                                                                                                                                                 | `netPrice`              | Matches the direction of real price history; calibration years start at 2018.                                                                           |
| M2  | Tax tables: 2025 rules apply to 2018-2025 except the dated changes coded explicitly (Dutch BEV BPM and MRB exemptions to 2024, German BEV Kfz exemption, Italian bollo). Belgian company-car deductibility uses today's 50% for fossil cars in all years.    | `taxTable`, `annualTax` | Biggest gaps: Belgium before 2023 (deductibility was CO2-based) and France before 2025 (malus started at higher g/km). Watch Belgium's fit on day 3.    |
| M3  | Before 2025, public charging prices move with home electricity.                                                                                                                                                                                              | `electricity`           | No public price history; affects only BEVs without a home charger in history.                                                                           |
| M4  | Company buyers use the same adopter groups and thresholds as private buyers; their different economics enter through the TCO (net prices, tax shield, benefit in kind).                                                                                      | `runMarket`             | The spec allows separate company thresholds if the backtest shows a bias.                                                                               |
| M5  | Dutch bijtelling is fixed for 60 months at the registration year's rate (Dutch rule); other markets use one rate for the holding period.                                                                                                                     | `bikPerYear`            | Matches each market's law closely enough for a market model.                                                                                            |
| M6  | Italian benefit in kind uses the 2025 rule (10% BEV, 20% PHEV, 50% others of the ACI cost) for all years.                                                                                                                                                    | `bikPerYear`            | Before 2025 the rule was CO2-based and less favourable to ICE; history TCO for Italian company ICE is slightly too high.                                |
| M7  | German BEVs registered by 2030 are exempt from Kfz-Steuer until 2035, then pay about €100 a year; registered from 2031, they pay from day one.                                                                                                               | `annualTax`             | The post-exemption amount is an estimate (weight-based tax for a 2 t car).                                                                              |
| M8  | Grants are nominal at the time and deflated with the registration year's HICP; 2026 grants are taken as 2025 euros.                                                                                                                                          | `grant`                 | Inflation in 2026 is about 2%; the error is a few euros.                                                                                                |
| M9  | A price exactly at a programme's cap is eligible; the cap is checked on the gross list price before discount.                                                                                                                                                | `grant`                 | Programmes say "up to"; some check the negotiated price, which would make a few more cars eligible.                                                     |
| M10 | Tactical registrations follow the market's average mix.                                                                                                                                                                                                      | `runMarket`             | Scope decision; dealers self-register what sells.                                                                                                       |
| M11 | Stock: Weibull survival (k 2.5, η 18 years) times net export of young used cars (Germany 5%, Belgium 6%, Netherlands 4%, France 2%, Italy and Spain 1% a year); the pre-2018 fleet is one ICE cohort leaving at 5% a year, sized to match ACEA's 2023 fleet. | `runStock`              | Checked: the 2023 BEV fleet share lands within one point of ACEA in all six markets (Germany 3.1% vs 2.9%, Netherlands 4.0% vs 4.9%).                   |
| M12 | The AFIR target is shown as public kW needed; installed public power isn't loaded yet.                                                                                                                                                                       | `runStock`              | Needs EAFO's installed-power series; day 4 shows the target line only, with a note.                                                                     |
| M13 | Gauss-Hermite with 48 nodes matches a 20,000-point sum to 2e-5 (the spec said 1e-6, too tight for τ = 0.03 against σ = 0.08).                                                                                                                                | `choice.ts`             | 2e-5 is 0.002 percentage points. Spec updated.                                                                                                          |
| M14 | Maintenance isn't scaled by a market price level.                                                                                                                                                                                                            | `tcoInput`              | The spec mentions it; there's no clean source, and it shifts ICE and BEV alike.                                                                         |
| M15 | 2026 fuel is the observed year-to-date average (about 2% inflation taken out); from 2027 fuel returns to its 2025 real level. S6 keeps the 2026 level to 2030.                                                                                               | `fuelPrice`             | Nico's call (1 Dec): the 2026 spike comes from the Middle East conflict and should end with it.                                                         |
| M16 | ETS2 from 2028 replaces Germany's BEHG rather than adding to it: German fuel gets only the part of the ETS2 price above BEHG's €55/t.                                                                                                                        | `fuelPrice`             | Germany has said BEHG moves into ETS2. At €45/t ETS2, German fuel gets slightly cheaper in 2028; other markets pay the full ETS2 cost.                  |
| M17 | The base follows current law: only BEVs are sold from 2035 (`zero-emission-year` = 2035). The switch is a hard step in 2035; the model has no OEM compliance pricing that would pull BEVs forward before it.                                                 | `simulateCells`         | The 100% rule stays in force until a new text is adopted. Parliament's ENVI committee voted for a softer target on 4 Nov 2026; plenary vote due 14 Dec. |
| M18 | S3 (company push) is a proxy: the proposed EU rules for corporate fleets aren't final, so the scenario gives company BEVs a €5,000 cost advantage from 2030 in all six markets.                                                                              | `scenarios.ts`          | Shows the size of the lever; swap in the real rule once it's adopted.                                                                                   |
| M19 | S5 (2035 softened) drops the 2035 switch entirely and raises BEV prices 5% from 2030 (smaller OEM compliance discounts). The real proposal keeps a 90% (Commission) or 87.5% plus steel credits (ENVI) cut, so S5 overstates the non-BEV share after 2035.   | `scenarios.ts`          | The model has no fleet-CO2 constraint per OEM; S5 is the "no 2035 rule" bound.                                                                          |

## What calibration found (day 3, full run)

Numbers are in `docs/calibration-results.md`, generated from `calibration.json`. The prior-run jump
to about 40% BEV in 2026 is gone: Germany now goes 19% (2025) → 21% (2026) → 30% (2030).

The model beats both naive baselines out of sample: one- and two-year-ahead error of 2.4 points,
against 3.4 for "last value" and 3.5 for "last trend". It wins in every market except Germany,
where carrying 2023 forward happens to beat it (3.4 against 3.2), and on PHEV (2.9 against 2.7).

Flags, worst first:

- **C1 Germany's 2024 bonus cliff isn't reproduced (S1).** Fitted on data to 2023, the model
  predicts 19.9% BEV for 2024; the actual was 13.5%. Two reasons. The fitted adjustment speed is slow
  (λ = 0.15, so only 15% of the gap to equilibrium closes each year), and the model has no
  pull-forward: buyers rushed to register in December 2023 before the bonus ended, which emptied
  early 2024. A pull-forward term (a share of next year's demand moved into the last year of a
  grant) would fix this; it's a model change, so it waits for your call.
- **C2 Slow adjustment and noisy choice.** λ = 0.15 and choice noise τ = 0.095 (prior 0.6 and
  0.03) both sit more than 2 prior sd from their priors. The data prefer a market that drifts
  slowly towards a fuzzy equilibrium over one that jumps to a sharp one. That damps every scenario
  effect in the first years, so scenario gaps grow towards 2030 rather than appearing at once.
- **C3 Novelty constants hit their bounds.** PHEV novelty went to 1.0 (PHEVs cost no novelty)
  and full-hybrid novelty went to 0. The data don't support a separate novelty step for the two
  hybrids; the appeal constants do that work. Harmless for forecasts, but the novelty parameter
  shouldn't be shown as a finding.
- **C4 The Netherlands and Belgium fit worst.** The Netherlands 2024-2025 runs 6 to 11 points
  below observed BEV (40% observed, 30% fitted in 2025), and Belgium 2019-2021 runs 4 to 9 points
  above observed. Belgium is the company-car tax history (M2); the Netherlands is probably the 2025
  rush before the 2026 bijtelling and MRB changes. Both markets start the forecast from the
  observed 2025 split, so the gap doesn't carry into 2026, but the Dutch forecast drifts down
  (39% → 37% by 2030) as its tax advantages shrink.
- **C5 Recovery is a near pass.** Every parameter comes back within 0.63 prior sd of the truth (pass:
  2), but the worst noise-free share is 0.6 points off (pass: 0.5). BEV appeal and the laggard
  threshold trade off against each other (both shift BEV utility), so their individual values are
  less certain than their combined effect.
- **C6 The 2035 step (M17).** All six markets jump to 100% BEV in 2035 from 22% (Spain) to 59%
  (Belgium) in 2034. That's current law in a demand-only model. The fleet-CO2 chart will show the
  gap to the 2030 target (49.5 g/km), which this demand forecast misses by a wide margin; real OEMs
  would discount BEVs to close it.

## Scenario results (calibrated, BEV share of new cars in 2030)

|                                                 | DE   | FR   | ES   | IT   | NL   | BE   |
| ----------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| Base                                            | 30.4 | 30.3 | 15.3 | 12.4 | 36.9 | 49.3 |
| S2 Plan Auto+ to 2030 (€4,000)                  |      |      | 19.6 |      |      |      |
| S3 Company push (€5,000 from 2030)              | 32.3 | 31.9 | 16.4 | 13.7 | 38.5 | 50.3 |
| S4 China price war (−15% small and medium BEVs) | 33.3 | 34.4 | 19.1 | 15.9 | 40.7 | 52.2 |
| S5 2035 softened                                | 29.5 | 29.5 | 14.6 | 11.8 | 36.1 | 48.4 |
| S6 Conflict persists (2026 fuel to 2030)        | 31.8 | 31.3 | 15.6 | 12.7 | 38.0 | 50.1 |

S1 (Germany, hindcast from 2023): 2024 predicted 19.9% against 13.5% actual; 2025 predicted 21.4%
against 19.1%. Goal seek on S2: Spain reaches 20% BEV in 2030 with a €4,340 private bonus and 25%
with €8,200; 15% needs no bonus (the base already gets there), and 40% is out of reach under the
€15,000 lever cap. Driver chart for Germany 2030, largest swing first: BEV price ±15% (41.9% to
20.7%), BEV residual value ±10 points (23.9% to 37.7%), fuel price ±25% (26.5% to 34.2%), a €3,000
BEV grant (30.4% to 38.0%). Golden snapshot: `tests/golden/__snapshots__/scenarios.json`.

## Cross-checks done

- The TCO function rebuilds the spec's worked example to the euro (ICE €37,108, BEV €35,304).
- The choice rule matches a brute-force sum (crisp within 3e-4, soft within 2e-5) and equals
  Φ((μ − e)/σ) exactly for the one-alternative case.
- Raking reproduces the observed 2025 split to 1e-9 in all six markets.
- Fleet CO2 for 2025 from the model: Germany 101 g/km, France 95, Spain 107, Italy 114,
  Netherlands 57, Belgium 80, all reference-car WLTP values weighted by the observed mix.

## EAFO cost calculator cross-check (run in Chrome, 1 Dec 2026)

Segment C, Germany: VW ID.3 Pure Performance against VW Golf 1.5 TSI, set to 13,000 km a year,
6 years, no subsidy, normal driving. The calculator gives BEV €42,880 and Golf €41,292 (ratio
1.038). Its defaults (24,000 km, 4 years, a €9,000 subsidy from the old Umweltbonus) give 0.79,
which is out of date.

1. **Arithmetic:** with the calculator's own inputs, our `tco()` returns €42,880 and €41,292 to
   the euro (unit test in `tests/unit/tco.test.ts`).
2. **Inputs:** our model for the same case (Germany 2026, medium, private buyer with home
   charging, grant switched off) gives a ratio of **1.020**, 1.8 points below the calculator, well
   inside the 5-point tolerance. The differences that matter, swapped in one at a time:

| Calculator input instead of ours                                                    | Ratio after | Change | Which is right?                                                                                |
| ----------------------------------------------------------------------------------- | ----------- | ------ | ---------------------------------------------------------------------------------------------- |
| (start: our model)                                                                  | 1.020       |        |                                                                                                |
| No discounting (rate 0 instead of 5% real)                                          | 1.009       | −0.012 | Ours: money has a time value.                                                                  |
| No dealer discount (0 instead of 7%)                                                | 1.015       | +0.006 | Ours: list prices are rarely paid.                                                             |
| Prices €38,000 / €31,000 (ours €35,968 / €32,291 after VAT)                         | 1.074       | +0.059 | Theirs is the ID.3 at list; our medium BEV is a mix with MG4 and Megane. Plausible either way. |
| Mileage 13,000 km                                                                   | 1.068       | −0.006 | Same.                                                                                          |
| Energy: €0.63/kWh × 14 kWh vs our home-heavy mix at €0.36 with 19.6 kWh at the plug | 1.107       | +0.038 | Ours for home chargers; theirs is a public-charging price.                                     |
| Maintenance €480 / €600 a year                                                      | 1.119       | +0.013 | Close.                                                                                         |
| Insurance €960 both (ours 2.8% / 2.5% of price)                                     | 1.085       | −0.034 | Unclear; ours charges BEVs more.                                                               |
| Road tax                                                                            | 1.083       | −0.002 | Same.                                                                                          |
| Residual 28% for both (ours BEV 32%, ICE 38%)                                       | 1.038       | −0.044 | Ours: BEVs have weaker residuals today.                                                        |

The two models agree on the answer (a C-segment BEV costs about the same as the Golf for a German
private buyer without a grant) and the differences cancel out. The calculator assumes a public-
charging electricity price and equal residuals; we assume a home-charging mix and a BEV
residual gap.

## Still open

- Nothing from day 2. The EAFO cross-check is done (above).
