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

| #   | Assumption                                                                                                                                                                                                                                                                                                                   | Where                         | Why it's acceptable for now                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Vehicle price trends run backwards into 2018-2024 (a 2018 BEV was about 19% dearer in real terms than 2025).                                                                                                                                                                                                                 | `netPrice`                    | Matches the direction of real price history; calibration years start at 2018.                                                                           |
| M2  | Tax tables: 2025 rules apply to 2018-2025 except the dated changes coded explicitly (Dutch BEV BPM and MRB exemptions to 2024, German BEV Kfz exemption, Italian bollo). Belgian company-car deductibility uses today's 50% for fossil cars in all years.                                                                    | `taxTable`, `annualTax`       | Biggest gaps: Belgium before 2023 (deductibility was CO2-based) and France before 2025 (malus started at higher g/km). Watch Belgium's fit on day 3.    |
| M3  | Before 2025, public charging prices move with home electricity.                                                                                                                                                                                                                                                              | `electricity`                 | No public price history; affects only BEVs without a home charger in history.                                                                           |
| M4  | Company buyers use the same adopter groups and thresholds as private buyers; their different economics enter through the TCO (net prices, tax shield, benefit in kind).                                                                                                                                                      | `runMarket`                   | The spec allows separate company thresholds if the backtest shows a bias.                                                                               |
| M5  | Dutch bijtelling is fixed for 60 months at the registration year's rate (Dutch rule); other markets use one rate for the holding period.                                                                                                                                                                                     | `bikPerYear`                  | Matches each market's law closely enough for a market model.                                                                                            |
| M6  | Italian benefit in kind uses the 2025 rule (10% BEV, 20% PHEV, 50% others of the ACI cost) for all years.                                                                                                                                                                                                                    | `bikPerYear`                  | Before 2025 the rule was CO2-based and less favourable to ICE; history TCO for Italian company ICE is slightly too high.                                |
| M7  | German BEVs registered by 2030 are exempt from Kfz-Steuer until 2035, then pay about €100 a year; registered from 2031, they pay from day one.                                                                                                                                                                               | `annualTax`                   | The post-exemption amount is an estimate (weight-based tax for a 2 t car).                                                                              |
| M8  | Grants are nominal at the time and deflated with the registration year's HICP; 2026 grants are taken as 2025 euros.                                                                                                                                                                                                          | `grant`                       | Inflation in 2026 is about 2%; the error is a few euros.                                                                                                |
| M9  | A price exactly at a programme's cap is eligible; the cap is checked on the gross list price before discount.                                                                                                                                                                                                                | `grant`                       | Programmes say "up to"; some check the negotiated price, which would make a few more cars eligible.                                                     |
| M10 | Tactical registrations follow the market's average mix.                                                                                                                                                                                                                                                                      | `runMarket`                   | Scope decision; dealers self-register what sells.                                                                                                       |
| M11 | Stock: Weibull survival (k 2.5, η 18 years) times net export of young used cars (Germany 5%, Belgium 6%, Netherlands 4%, France 2%, Italy and Spain 1% a year); the pre-2018 fleet is one ICE cohort leaving at 5% a year, sized to match ACEA's 2023 fleet.                                                                 | `runStock`                    | Checked: the 2023 BEV fleet share lands within one point of ACEA in all six markets (Germany 3.1% vs 2.9%, Netherlands 4.0% vs 4.9%).                   |
| M12 | The AFIR target is shown as public kW needed; installed public power isn't loaded yet.                                                                                                                                                                                                                                       | `runStock`                    | Needs EAFO's installed-power series; day 4 shows the target line only, with a note.                                                                     |
| M13 | Gauss-Hermite with 48 nodes matches a 20,000-point sum to 2e-5 (the spec said 1e-6, too tight for τ = 0.03 against σ = 0.08).                                                                                                                                                                                                | `choice.ts`                   | 2e-5 is 0.002 percentage points. Spec updated.                                                                                                          |
| M14 | Maintenance isn't scaled by a market price level.                                                                                                                                                                                                                                                                            | `tcoInput`                    | The spec mentions it; there's no clean source, and it shifts ICE and BEV alike.                                                                         |
| M15 | 2026 fuel is the observed year-to-date average (about 2% inflation taken out). From 2027 the 2026 premium over 2025 prices halves every two years (mixed expectations, Nico 1 Dec 2026; was: straight back to 2025). S6 keeps the 2026 level to 2030.                                                                        | `fuelPrice`                   | Buyers price today's spike in but expect it to ease; half-life 2 years (range 1 to 4) is an assumption.                                                 |
| M16 | ETS2 from 2028 replaces Germany's BEHG rather than adding to it: German fuel gets only the part of the ETS2 price above BEHG's €55/t.                                                                                                                                                                                        | `fuelPrice`                   | Germany has said BEHG moves into ETS2. At €45/t ETS2, German fuel gets slightly cheaper in 2028; other markets pay the full ETS2 cost.                  |
| M17 | The base follows current law: only BEVs are sold from 2035 (`zero-emission-year` = 2035). The switch is a hard step in 2035; the model has no OEM compliance pricing that would pull BEVs forward before it.                                                                                                                 | `simulateCells`               | The 100% rule stays in force until a new text is adopted. Parliament's ENVI committee voted for a softer target on 4 Nov 2026; plenary vote due 14 Dec. |
| M18 | S3 (company push) is a proxy: the proposed EU rules for corporate fleets aren't final, so the scenario gives company BEVs a €5,000 cost advantage from 2030 in all six markets.                                                                                                                                              | `scenarios.ts`                | Shows the size of the lever; swap in the real rule once it's adopted.                                                                                   |
| M19 | S5 (2035 softened) drops the 2035 switch entirely and raises BEV prices 5% from 2030 (smaller OEM compliance discounts). The real proposal keeps a 90% (Commission) or 87.5% plus steel credits (ENVI) cut, so S5 overstates the non-BEV share after 2035.                                                                   | `scenarios.ts`                | The model has no fleet-CO2 constraint per OEM; S5 is the "no 2035 rule" bound.                                                                          |
| M20 | Company cars deduct their price through tax depreciation, not all at once: straight line over the usual national years (DE 6, ES 6, FR/NL/BE 5, IT 4), the book value left at sale in the last year held. German BEVs bought from July 2025 to December 2027 use the special schedule 75/10/5/5/3/2% (BGBl. I 2025 Nr. 161). | `depreciationSchedule`, `tco` | Captures the timing value of Germany's write-off; the national year counts are common rules, not checked per law (assumption).                          |
| M21 | Imitation: the adjustment speed rises with BEV exposure, the BEV share of past registrations weighted by fleet renewal (1/15 a year), a proxy for BEVs on the road: λ_t = 1 − (1 − λ)·exp(−κ·exposure).                                                                                                                      | `adjustCells`                 | The Bass model's imitation effect with one parameter κ, fitted.                                                                                         |
| M22 | 2026 is observed: ACEA January to October, provisional, used as the 2026 split and annualised (× 12/10) for volumes. The forecast starts from 2026.                                                                                                                                                                          | `observedRow`                 | Replace with the full year when ACEA publishes it (late January 2027).                                                                                  |

## What calibration found (full run, 1 Dec 2026, night)

Numbers are in `docs/calibration-results.md`. This run adds four things Nico approved on 1 Dec:
the German 75% write-off for company BEVs (M20), mixed fuel expectations (M15), imitation (M21)
and January to October 2026 as a provisional observation (M22). The forecast now starts from 2026. All eight starts land within 2 points of 1,215; the fit is stable.

### The 2026 test

Fitted on 2019-2025 only, then asked for 2026 (the backtest origin 2025), against ACEA's
January to October:

| BEV share 2026               | DE   | FR   | ES   | IT  | NL   | BE   | Error (points) |
| ---------------------------- | ---- | ---- | ---- | --- | ---- | ---- | -------------- |
| Actual                       | 28.2 | 32.5 | 11.6 | 7.8 | 42.8 | 39.9 |                |
| Model before today's changes | 19.6 | 24.1 | 11.3 | 7.0 | 39.3 | 38.1 | 3.9            |
| Model now                    | 22.3 | 26.6 | 11.6 | 7.3 | 40.2 | 41.2 | 2.7            |
| Last value (2025)            | 19.1 | 20.0 | 8.8  | 6.2 | 40.2 | 34.7 | 5.6            |
| Trend                        | 19.4 | 21.6 | 10.6 | 7.2 | 44.9 | 42.2 | 4.3            |

The error falls by a third and the model now clearly beats both naive forecasts on 2026.
Germany and France are still about 6 points low out of sample; with 2026 in the fit they land at
25.0% and 30.1%.

Over all origins (2021 to 2025, one and two years ahead) the error is 3.4 points against 3.6
(last value) and 3.5 (trend): the later origins, which have to predict 2026's jump, are harder,
so this isn't comparable with the earlier 2.5. Germany's backtest is worse than "last value"
(4.6 against 3.6), because the model overshot 2024 from 2022-2023 origins.

### Parameters that moved

- **Imitation κ = 2.5.** With 2026's exposure, Germany's yearly adjustment speed rises from 8%
  (λ) to about 20%, and keeps rising as BEVs spread.
- **Pull-forward φ = 0.19**, the charging-density preference β = 0.024: both close to before.
- **S1 hindcast still holds:** fitted to 2023, Germany 2024 13.9% against 13.5%.

### Flags

- **C1 Belgium runs hot.** 2026 fitted at 42.9% against 39.9%, and the forecast reaches 67% BEV in
  2030 and 81% in 2034. Belgium's company-car rules (100% deductible BEVs, fossil cars losing
  deductibility) plus fast imitation compound. Needs the review Nico flagged.
- **C2 The Netherlands now rises** (43% in 2030, 51% in 2034) instead of falling.
- **C3 Pull-forward dips.** France dips in 2027 (the CEE bonus ends in 2026, announced) and
  Germany in 2030 (its grant ends in 2029). These follow from announced ends; if the programmes
  are extended, run them as scenarios.
- **C4 Parameters at bounds:** PHEV novelty 1, full-hybrid novelty 0, no-home hurdle near zero,
  λ = 0.08 well below its prior (imitation now carries the speed).
- **C5 Recovery:** every parameter within 0.65 prior sd; worst noise-free share 0.7 points (pass:
  0.5), a near pass.
- **C6 The 2035 step (M17).** Headline charts stop at 2034.

## Scenario results (calibrated, BEV share of new cars in 2030)

Golden numbers approved by Nico on 1 Dec 2026 **without a thorough review**; today's changes move
them a lot, so they need a fresh look. Approved → now:

|                                    | DE          | FR          | ES          | IT          | NL          | BE          |
| ---------------------------------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| Base                               | 30.4 → 36.9 | 30.3 → 42.6 | 15.3 → 16.1 | 12.4 → 15.3 | 36.9 → 43.1 | 49.3 → 66.6 |
| S2 Plan Auto+ (€4,000 to end-2031) |             |             | 19.6 → 21.9 |             |             |             |
| S3 Company push                    | 32.3 → 41.1 | 31.9 → 45.4 | 16.4 → 17.6 | 13.7 → 16.8 | 38.5 → 47.7 | 50.3 → 68.5 |
| S4 China price war                 | 33.3 → 41.3 | 34.4 → 48.0 | 19.1 → 19.0 | 15.9 → 17.8 | 40.7 → 48.1 | 52.2 → 70.9 |
| S5 2035 softened                   | 29.5 → 34.7 | 29.5 → 40.5 | 14.6 → 15.0 | 11.8 → 14.4 | 36.1 → 40.2 | 48.4 → 63.9 |
| S6 Conflict persists               | 31.8 → 38.0 | 31.3 → 43.3 | 15.6 → 16.2 | 12.7 → 15.5 | 38.0 → 44.2 | 50.1 → 67.2 |

Goal seek on S2: Spain reaches 20% BEV in 2030 with a €2,810 private bonus to the end of 2031.
Driver chart for Germany 2030: BEV price ±15% (53.1% to 23.0%), BEV residual ±10 points (27.8% to
46.9%), a €3,000 BEV grant (36.9% to 49.4%), company-car tax on BEVs (42.5% at zero, 31.3% doubled),
fuel ±25% (31.4% to 42.2%). Sensitivities are larger than before because the faster model passes
cost changes through sooner.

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
