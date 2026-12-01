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

## What calibration found (day 3, full run with pull-forward)

Numbers are in `docs/calibration-results.md`, generated from `calibration.json`. Germany now goes
19% BEV (2025) → 20% (2026) → 24% (2030).

The model beats both naive baselines out of sample: one- and two-year-ahead error of 2.4 points,
against 3.4 for "last value" and 3.5 for "last trend". It wins in every market except Belgium, where it ties with "trend" (4.5 each), and on BEV and full hybrids; on PHEV it's level with "last value" (2.8 against 2.7).

What the pull-forward changed (added 1 Dec 2026, model spec section 4):

- **Germany's 2024 dip is reproduced (S1).** Fitted on data to 2023 only, the model now predicts
  13.6% BEV for 2024 against 13.5% actual (before: 19.9%). Of the 6.3-point improvement, 1.8
  points come from data fixes (German company buyers' grant to Aug 2023 and the upper tier for
  €40,000 to €65,000 cars were missing) and 4.5 points from the pull-forward itself. For 2025 it
  now predicts 16.2% against 19.1%, so the rebound comes too slowly (slow adjustment, C2).
- **φ is weakly pinned down.** Fitted on 2019-2025 it's 0.12 (prior 0.15); fitted to 2023 only it's
  0.27. Read: when a grant ends completely, buyers bring forward roughly 1.5 to 3 months of the
  next year's demand. The data that would pin it down (monthly registrations around each cut)
  isn't in the model.
- **Germany's 2030 forecast is lower: 24% instead of 30%.** Not the pull-forward (it costs 0.5
  points in 2030, the payback year after the German grant ends in Dec 2029); it's the refit. With
  company grants now in the history, part of German company BEV uptake in 2020-2023 is explained by
  grants that no longer exist, rather than by taste.

Flags, worst first:

- **C1 Slow adjustment and noisy choice.** λ = 0.15 (prior 0.6) and choice noise τ = 0.064 (prior
  0.03). The data prefer a market that drifts slowly towards a fuzzy equilibrium. Scenario effects
  build up over years rather than appearing at once, and the 2025 rebound in Germany comes late.
- **C2 Scenario deadlines show a rush.** Any grant that ends on an announced date pulls demand
  into its last year. S2 therefore runs the Spanish bonus to the end of 2031, so 2030, the year we
  read, is clean (Nico, 1 Dec). Planners building their own grant scenarios in the app should do
  the same; the app will say so next to the grant levers.
- **C3 Parameters at their bounds.** PHEV novelty went to 1.0 and full-hybrid novelty to 0 (as
  before); the taste spread σ fell to 0.02 and the no-home-charger hurdle to almost zero. The
  appeal constants and market shifts do that work instead. Forecasts are fine; these parameters
  shouldn't be shown as findings.
- **C4 The Netherlands and Belgium fit worst.** Dutch BEV runs 6 to 13 points below observed in
  2023-2025 (40% observed, 28% fitted in 2025), Belgium 4 to 9 points above in 2019-2022. Belgium is
  the company-car tax history (M2); the Netherlands is likely the rush before the 2026 bijtelling
  and MRB changes, a tax version of the pull-forward the model doesn't cover. Both start the
  forecast from the observed 2025 split; the Dutch forecast drifts down (39% → 35% by 2030).
- **C5 Recovery is a near pass.** Every parameter comes back within 0.42 prior sd (pass: 2), the
  worst noise-free share 0.6 points off (pass: 0.5).
- **C6 The 2035 step (M17).** All six markets jump to 100% BEV in 2035, from 26% (Spain) to 63%
  (Belgium) in 2034. Current law in a demand-only model.
- **C7 Calibration starts spread more.** The best start reached 1,205, the next 1,210, the rest up
  to 1,268 (one at 1,499). The top two agree, so the result stands, but the surface is flatter
  than before.

## Scenario results (calibrated, BEV share of new cars in 2030)

Golden numbers approved by Nico on 1 Dec 2026 **without a thorough review**. Belgium and the
Netherlands fit worst (C4) and need a proper review before their numbers are used.

Before → after the pull-forward and the grant fixes.

|                                                 | DE          | FR          | ES          | IT          | NL          | BE          |
| ----------------------------------------------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| Base                                            | 30.4 → 24.1 | 30.3 → 31.9 | 15.3 → 16.3 | 12.4 → 14.4 | 36.9 → 34.6 | 49.3 → 50.9 |
| S2 Plan Auto+ to 2030 (€4,000)                  |             |             | 19.6 → 25.4 |             |             |             |
| S3 Company push (€5,000 from 2030)              | 32.3 → 26.1 | 31.9 → 33.3 | 16.4 → 18.0 | 13.7 → 16.0 | 38.5 → 36.4 | 50.3 → 51.8 |
| S4 China price war (−15% small and medium BEVs) | 33.3 → 27.3 | 34.4 → 36.6 | 19.1 → 22.5 | 15.9 → 20.1 | 40.7 → 39.0 | 52.2 → 54.1 |
| S5 2035 softened                                | 29.5 → 23.1 | 29.5 → 31.0 | 14.6 → 15.2 | 11.8 → 13.4 | 36.1 → 33.7 | 48.4 → 49.8 |
| S6 Conflict persists (2026 fuel to 2030)        | 31.8 → 25.7 | 31.3 → 33.1 | 15.6 → 16.7 | 12.7 → 14.9 | 38.0 → 35.9 | 50.1 → 51.8 |

S1 (Germany, hindcast from 2023): 2024 predicted 19.9% → 13.6% against 13.5% actual; 2025 21.4% →
16.2% against 19.1%. Goal seek on S2: Spain reaches 20% BEV in 2030 with a €2,230 private bonus
running to the end of 2031; 15% needs no bonus. Driver chart for Germany 2030, largest swing first: BEV
price ±15% (36.8% to 14.6%), BEV residual value ±10 points (17.3% to 32.2%), a €3,000 BEV grant
(24.1% to 33.2%), the company-car tax on BEVs (28.6% at zero, 19.6% doubled), fuel price ±25%
(19.8% to 28.4%). Golden snapshot: `tests/golden/__snapshots__/scenarios.json`.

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
