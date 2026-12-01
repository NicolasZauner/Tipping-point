# Model assumptions and flags (days 2 to 4: TP P8 to P11)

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

## What calibration found (full run, 1 Dec 2026, with pull-forward and the national mixes)

Numbers are in `docs/calibration-results.md`, generated from `calibration.json`. This run uses
the buyer and class mixes from national statistics (data report D9) instead of estimates.
Germany goes 19% BEV (2025) → 20% (2026) → 25% (2030).

Out of sample the model beats both naive baselines overall: one- and two-year-ahead error of 2.5
points, against 3.4 for "last value" and 3.5 for "last trend". It wins in Germany, France, Spain
and the Netherlands; Italy is level with "last value" (1.4 against 1.3), and Belgium loses to
"trend" (5.3 against 4.5). On PHEV it's level with "last value" (2.8 against 2.7).

What the national mixes changed: the fit is slightly looser (objective 1,236 against 1,205 with
the estimated mixes, backtest 2.5 against 2.4), but Spain and Italy fit better (in-sample error
0.9 and 1.1 points) and every mix now has a source. The model was fitted to the old estimates
before; with real mixes it has less room to bend, which is the honest trade.

What the pull-forward does (model spec section 4):

- **Germany's 2024 dip (S1).** Fitted on data to 2023 only, the model now predicts 14.0% BEV for
  2024 against 13.5% actual (19.9% before the pull-forward and the grant fixes). The pull-forward
  is worth 4.4 points of that; without it the hindcast says 18.4%. For 2025 it predicts 16.8%
  against 19.1%, so the rebound comes too slowly (C1).
- **φ is weakly pinned down.** Fitted on 2019-2025 it's 0.14; fitted to 2023 only, 0.26: when a
  grant ends completely, buyers bring forward roughly 1.5 to 3 months of the next year's demand.
  Monthly registrations around each cut would settle it.

Flags, worst first:

- **C1 Slow adjustment and noisy choice.** λ = 0.14 (prior 0.6) and choice noise τ = 0.076 (prior
  0.03). The data prefer a market that drifts slowly towards a fuzzy equilibrium. Scenario effects
  build up over years, and Germany's 2025 rebound comes late.
- **C2 Scenario deadlines show a rush.** Any grant that ends on an announced date pulls demand
  into its last year. S2 runs the Spanish bonus to the end of 2031 so 2030, the year we read, is
  clean (Nico, 1 Dec). The app should say so next to the grant levers when the scenario studio
  arrives.
- **C3 Parameters at their bounds.** PHEV novelty went to 1.0, full-hybrid novelty to 0, and the
  no-home-charger hurdle to almost zero; the appeal constants and market shifts do that work.
  Forecasts are fine; these parameters shouldn't be shown as findings.
- **C4 The Netherlands and Belgium fit worst.** Dutch BEV runs 5 to 13 points below observed in
  2023-2025 (40% observed, 27% fitted in 2025); Belgium runs 4 to 9 points above in 2019-2022.
  Belgium is the company-car tax history (M2); the Netherlands is likely the rush before the 2026
  bijtelling and MRB changes, a tax version of the pull-forward the model doesn't cover. Both
  start the forecast from the observed 2025 split.
- **C5 Recovery is a near pass.** Every parameter comes back within 0.72 prior sd (pass: 2), the
  worst noise-free share 0.6 points off (pass: 0.5).
- **C6 The 2035 step (M17).** Under current law every market jumps to 100% BEV in 2035. The app's
  headline charts stop at 2034 and say why.
- **C7 Calibration starts spread.** The best start reached 1,236, the next 1,238; the rest up to
  1,288 (one at 1,690). The top two agree, so the result stands.

## Scenario results (calibrated, BEV share of new cars in 2030)

Golden numbers approved by Nico on 1 Dec 2026 **without a thorough review**. Belgium and the
Netherlands fit worst (C4) and need a proper review before their numbers are used. The table
shows the approved numbers → today's, after the national mixes replaced the estimates; the
change needs a second look.

|                                                  | DE          | FR          | ES          | IT          | NL          | BE          |
| ------------------------------------------------ | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| Base                                             | 24.1 → 24.7 | 31.9 → 31.1 | 16.3 → 15.5 | 14.4 → 13.4 | 34.6 → 35.6 | 50.9 → 50.6 |
| S2 Plan Auto+ (€4,000 to end-2031, read in 2030) |             |             | 23.4 → 20.3 |             |             |             |
| S3 Company push (€5,000 from 2030)               | 26.1 → 26.7 | 33.3 → 32.4 | 18.0 → 16.9 | 16.0 → 14.7 | 36.4 → 37.2 | 51.8 → 51.4 |
| S4 China price war (−15% small and medium BEVs)  | 27.3 → 27.6 | 36.6 → 34.6 | 22.5 → 18.4 | 20.1 → 15.8 | 39.0 → 38.4 | 54.1 → 53.5 |
| S5 2035 softened                                 | 23.1 → 23.9 | 31.0 → 30.1 | 15.2 → 14.6 | 13.4 → 12.6 | 33.7 → 34.7 | 49.8 → 49.6 |
| S6 Conflict persists (2026 fuel to 2030)         | 25.7 → 26.1 | 33.1 → 32.1 | 16.7 → 15.8 | 14.9 → 13.7 | 35.9 → 36.7 | 51.8 → 51.5 |

The biggest moves are S4 in Spain and Italy (−4 points): the official statistics put far more of
those markets in SUVs, which S4's small-and-medium price cut doesn't reach.

S1 (Germany, hindcast from 2023): 2024 predicted 14.0% against 13.5% actual; 2025 16.8% against
19.1%. Goal seek on S2: Spain reaches 20% BEV in 2030 with a €3,810 private bonus running to the
end of 2031; 15% needs no bonus. Driver chart for Germany 2030, largest swing first: BEV price
±15% (36.1% to 16.0%), BEV residual value ±10 points (18.7% to 31.9%), a €3,000 BEV grant (24.7%
to 33.0%), the company-car tax on BEVs (28.9% at zero, 20.9% doubled), fuel price ±25% (20.9% to
28.5%). Golden snapshot: `tests/golden/__snapshots__/scenarios.json`.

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
