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

| #   | Assumption                                                                                                                                                                                                                                                                                                                   | Where                                           | Why it's acceptable for now                                                                                                                                 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Vehicle price trends run backwards into 2018-2024 (a 2018 BEV was about 19% dearer in real terms than 2025).                                                                                                                                                                                                                 | `netPrice`                                      | Matches the direction of real price history; calibration years start at 2018.                                                                               |
| M2  | Tax tables: 2025 rules apply to 2018-2025 except the dated changes coded explicitly (Dutch BEV BPM and MRB exemptions to 2024, German BEV Kfz exemption, Italian bollo). Belgian company-car deductibility uses today's 50% for fossil cars in all years.                                                                    | `taxTable`, `annualTax`                         | Biggest gaps: Belgium before 2023 (deductibility was CO2-based) and France before 2025 (malus started at higher g/km). Watch Belgium's fit on day 3.        |
| M3  | Before 2025, public charging prices move with home electricity.                                                                                                                                                                                                                                                              | `electricity`                                   | No public price history; affects only BEVs without a home charger in history.                                                                               |
| M4  | Company buyers use the same adopter groups and thresholds as private buyers; their different economics enter through the TCO (net prices, tax shield, benefit in kind).                                                                                                                                                      | `runMarket`                                     | The spec allows separate company thresholds if the backtest shows a bias.                                                                                   |
| M5  | Dutch bijtelling is fixed for 60 months at the registration year's rate (Dutch rule); other markets use one rate for the holding period.                                                                                                                                                                                     | `bikPerYear`                                    | Matches each market's law closely enough for a market model.                                                                                                |
| M6  | Italian benefit in kind uses the 2025 rule (10% BEV, 20% PHEV, 50% others of the ACI cost) for all years.                                                                                                                                                                                                                    | `bikPerYear`                                    | Before 2025 the rule was CO2-based and less favourable to ICE; history TCO for Italian company ICE is slightly too high.                                    |
| M7  | German BEVs registered by 2030 are exempt from Kfz-Steuer until 2035, then pay about €100 a year; registered from 2031, they pay from day one.                                                                                                                                                                               | `annualTax`                                     | The post-exemption amount is an estimate (weight-based tax for a 2 t car).                                                                                  |
| M8  | Grants are nominal at the time and deflated with the registration year's HICP; 2026 grants are taken as 2025 euros.                                                                                                                                                                                                          | `grant`                                         | Inflation in 2026 is about 2%; the error is a few euros.                                                                                                    |
| M9  | A price exactly at a programme's cap is eligible; the cap is checked on the gross list price before discount.                                                                                                                                                                                                                | `grant`                                         | Programmes say "up to"; some check the negotiated price, which would make a few more cars eligible.                                                         |
| M10 | Tactical registrations follow the market's average mix.                                                                                                                                                                                                                                                                      | `runMarket`                                     | Scope decision; dealers self-register what sells.                                                                                                           |
| M11 | Stock: Weibull survival (k 2.5, η 18 years) times net export of young used cars (Germany 5%, Belgium 6%, Netherlands 4%, France 2%, Italy and Spain 1% a year); the pre-2018 fleet is one ICE cohort leaving at 5% a year, sized to match ACEA's 2023 fleet.                                                                 | `runStock`                                      | Checked: the 2023 BEV fleet share lands within one point of ACEA in all six markets (Germany 3.1% vs 2.9%, Netherlands 4.0% vs 4.9%).                       |
| M12 | The AFIR target is shown as public kW needed; installed public power isn't loaded yet.                                                                                                                                                                                                                                       | `runStock`                                      | Needs EAFO's installed-power series; day 4 shows the target line only, with a note.                                                                         |
| M13 | Gauss-Hermite with 48 nodes matches a 20,000-point sum to 2e-5 (the spec said 1e-6, too tight for τ = 0.03 against σ = 0.08).                                                                                                                                                                                                | `choice.ts`                                     | 2e-5 is 0.002 percentage points. Spec updated.                                                                                                              |
| M14 | Maintenance isn't scaled by a market price level.                                                                                                                                                                                                                                                                            | `tcoInput`                                      | The spec mentions it; there's no clean source, and it shifts ICE and BEV alike.                                                                             |
| M15 | 2026 fuel is the observed year-to-date average (about 2% inflation taken out). From 2027 the 2026 premium over 2025 prices halves every two years (mixed expectations, Nico 1 Dec 2026; was: straight back to 2025). S6 keeps the 2026 level to 2030.                                                                        | `fuelPrice`                                     | Buyers price today's spike in but expect it to ease; half-life 2 years (range 1 to 4) is an assumption.                                                     |
| M16 | ETS2 from 2028 replaces Germany's BEHG rather than adding to it: German fuel gets only the part of the ETS2 price above BEHG's €55/t.                                                                                                                                                                                        | `fuelPrice`                                     | Germany has said BEHG moves into ETS2. At €45/t ETS2, German fuel gets slightly cheaper in 2028; other markets pay the full ETS2 cost.                      |
| M17 | The base follows current law: only BEVs are sold from 2035 (`zero-emission-year` = 2035). The switch is a hard step in 2035; the model has no OEM compliance pricing that would pull BEVs forward before it.                                                                                                                 | `simulateCells`                                 | The 100% rule stays in force until a new text is adopted. Parliament's ENVI committee voted for a softer target on 4 Nov 2026; plenary vote due 14 Dec.     |
| M18 | S3 (company push) is a proxy: the proposed EU rules for corporate fleets aren't final, so the scenario gives company BEVs a €5,000 cost advantage from 2030 in all six markets.                                                                                                                                              | `scenarios.ts`                                  | Shows the size of the lever; swap in the real rule once it's adopted.                                                                                       |
| M19 | S5 (2035 softened) drops the 2035 switch entirely and raises BEV prices 5% from 2030 (smaller OEM compliance discounts). The real proposal keeps a 90% (Commission) or 87.5% plus steel credits (ENVI) cut, so S5 overstates the non-BEV share after 2035.                                                                   | `scenarios.ts`                                  | The model has no fleet-CO2 constraint per OEM; S5 is the "no 2035 rule" bound.                                                                              |
| M20 | Company cars deduct their price through tax depreciation, not all at once: straight line over the usual national years (DE 6, ES 6, FR/NL/BE 5, IT 4), the book value left at sale in the last year held. German BEVs bought from July 2025 to December 2027 use the special schedule 75/10/5/5/3/2% (BGBl. I 2025 Nr. 161). | `depreciationSchedule`, `tco`                   | Captures the timing value of Germany's write-off; the national year counts are common rules, not checked per law (assumption).                              |
| M21 | Imitation: the adjustment speed rises with BEV exposure, the BEV share of past registrations weighted by fleet renewal (1/15 a year), a proxy for BEVs on the road: λ_t = 1 − (1 − λ)·exp(−κ·exposure).                                                                                                                      | `adjustCells`                                   | The Bass model's imitation effect with one parameter κ, fitted.                                                                                             |
| M22 | 2026 is observed: ACEA January to October, provisional, used as the 2026 split and annualised (× 12/10) for volumes. The forecast starts from 2026.                                                                                                                                                                          | `observedRow`                                   | Replace with the full year when ACEA publishes it (late January 2027).                                                                                      |
| M23 | CO2 compliance pricing: while the six markets' new-car CO2 last year sat above this year's EU target, carmakers move each net price by s × (CO2 − target), s = ψ × €95 (real) × pressure, pressure rising linearly to 1 at 10 g/km over. Pooled across the six markets because the target binds each carmaker's EU fleet.    | `compliance.ts`, `adjustCells`, `pooledCo2Path` | ψ is fitted (0.40). The 10 g/km gap is an assumption (5 to 20). No anticipation of a target step; 2025-27 averaging and 2020-22 super-credits ignored (C7). |
| M24 | PHEVs count for the targets at the Euro 6e-bis utility factors: 1.25 × the old official CO2 in 2025, 2.0 in 2026, 2.2 in 2027, 2.7 from 2028. National taxes keep the old values.                                                                                                                                            | `complianceCo2`                                 | Built from T&E and Oeko/Fraunhofer (D18); makes PHEVs a weaker compliance tool from 2026.                                                                   |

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

## Compliance pricing and the outside view (2 Dec 2026)

Nico asked for a more optimistic 2030, a benchmark against other forecasts, and a look at
Germany's backtest. Agreed approach: no tuning to taste; add the missing supply side (carmakers'
CO2 targets, current law in the base) and test it.

**What the data says.** A first version used each market's own CO2; the fit rejected it (Italy
and Spain had the highest CO2 in 2020 and didn't move). Pooled across the six markets it fits
clearly better: objective 1,176.5 against 1,215 with one more parameter, all eight starts within
10 points. Pass-through ψ = 0.40: carmakers price about 40% of the €95 premium, roughly €38 per
g/km, so a medium BEV against a petrol Golf-class car shifts by about €5,000 at full pressure.
Observed pooled CO2 gives full pressure in 2020-21, almost none in 2022-24 and full again in
2025-26.

**Backtest.** All origins 3.35 points (last value 3.65, trend 3.54), was 3.38. Origins 2023 to
2025 only: 2.97 against 4.01 and 3.34. Out of sample 2026 (fit to 2025), BEV error 2.3 points
(was 2.7): Germany 23.2% against 28.2%, France 27.9% against 32.5%. Germany over all origins
is still worse than last value (4.4 against 3.6) because the 2021-22 origins overshoot 2023-24 by
5 to 10 points; on the recent origins it now beats it (3.2 against 3.5). Those early fits use
three or four years of subsidy-boom data; kept in the table, not trimmed.

**What it does to the forecast (base, BEV share).** Little in 2030, more after:

|                   | DE                        | FR          | ES          | IT          | NL          | BE          |
| ----------------- | ------------------------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| 2030              | 36.9 → 36.0               | 42.6 → 41.0 | 16.1 → 15.0 | 15.3 → 13.8 | 43.1 → 43.6 | 66.6 → 66.3 |
| 2034              | 48 → 52                   |             |             |             | 51 → 56     | 81 → 83     |
| Six markets, 2030 | 31.2 BEV, 45.0 BEV + PHEV |             |             |             |             |             |

Why 2030 doesn't move: the six markets reach the 93.6 g/km target in 2027 (93.9 g/km), so pressure stops
until the 2030 step, and the model passes price changes into sales slowly (λ = 0.085, sped up
by imitation). Even at the full €95 pass-through from 2028 Germany reaches only 39% in 2030 (58%
in 2034). Getting to BNEF's or T&E's 2030 levels needs carmakers to price ahead of 2030, which
the history doesn't show (2019 and 2024 stayed flat before their target years), or buyers to react
faster than 2019-2026 says they do. The pooled CO2 is still 82.5 g/km in 2030 and 61 in 2034,
so the model has carmakers missing the 2030-34 target and paying the premium on the rest.

**Outside view (Market screen).** BNEF: Germany 58% BEV + PHEV in 2030 (ours 53%), France 51%
(ours 51%). NOW carmaker survey: Germany about 60% BEV (ours 36%). T&E: EU 45-60% BEV under
current rules (ours 31% for the six markets), 30-50% under the proposed averaging. On plug-ins we
match BNEF; on BEV alone we are below everyone, because our PHEV share keeps rising (Germany 18%
in 2030) where the others expect it to fall.

**Flags.**

- **C7 Compliance simplifications.** Six markets stand in for the EU pool; no anticipation of the
  2030 step; 2025-27 averaging, 2020 phase-in and super-credits ignored; ψ is one number for all
  years (identified mainly by 2020-21 and 2025-26).
- **C8 PHEVs keep growing** (Germany 11% in 2026 to 17% in 2030, Netherlands 22% to 29%) against
  every outside forecast. Diagnosed 2 Dec 2026: not the fuel cost, since real-world electric
  driving is already in the TCO (20% of km for company PHEVs, 45% private with a home charger,
  ICCT). The model sits above observed PHEV shares in Germany (fitted 13.1, 14.9 and 15.8% for
  2024-26 against 6.8, 10.9 and 11.1%) and Belgium (13.8% against 6.0% in 2026), so equilibrium
  PHEV shares are too high there, and partial adjustment pulls the forecast up towards them. The
  likely cause is that company-car rules are one value for all years: Belgium's deductibility
  reforms from July 2023 and Germany's PHEV conditions for the 0.5% rule (50 g/km or 60 km range to
  2024, 80 km from 2025) aren't in the data. Fix: time-varying company-car rules, about a day of
  research; parked for v1.1 with the full-year 2026 data (Nico, 2 Dec 2026). Model frozen.
- **C9 S5 now models the Automotive Package** (proposal, not law): no 2035 rule and compliance
  pricing at 60% from 2030 (assumption for the 2030-32 averaging). The 60% is a judgement.
- S1 hindcast: Germany 2024 14.2% against 13.5% (was 13.9%). Goal seek S2: €3,870 for 20% (was
  €2,810, because Spain's base is a point lower).

## Scenario results (calibrated, BEV share of new cars in 2030)

Golden numbers approved by Nico on 1 Dec 2026 **without a thorough review**; today's changes move
them a lot, so they need a fresh look. Approved → now (2 Dec 2026, with compliance pricing; S5 is now the Automotive Package):

|                                    | DE          | FR          | ES          | IT          | NL          | BE          |
| ---------------------------------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| Base                               | 30.4 → 36.0 | 30.3 → 41.0 | 15.3 → 15.0 | 12.4 → 13.8 | 36.9 → 43.6 | 49.3 → 66.3 |
| S2 Plan Auto+ (€4,000 to end-2031) |             |             | 19.6 → 20.2 |             |             |             |
| S3 Company push                    | 32.3 → 39.7 | 31.9 → 43.5 | 16.4 → 16.4 | 13.7 → 15.2 | 38.5 → 47.7 | 50.3 → 67.9 |
| S4 China price war                 | 33.3 → 40.3 | 34.4 → 46.3 | 19.1 → 17.7 | 15.9 → 16.1 | 40.7 → 48.4 | 52.2 → 70.5 |
| S5 Automotive Package              | 29.5 → 34.5 | 29.5 → 39.4 | 14.6 → 14.1 | 11.8 → 13.1 | 36.1 → 41.7 | 48.4 → 64.9 |
| S6 Conflict persists               | 31.8 → 36.9 | 31.3 → 41.7 | 15.6 → 15.1 | 12.7 → 14.0 | 38.0 → 44.5 | 50.1 → 66.8 |

Goal seek on S2: Spain reaches 20% BEV in 2030 with a €3,870 private bonus to the end of 2031.
Driver chart for Germany 2030: BEV price ±15% (52.0% to 22.4%), BEV residual ±10 points (27.2% to
45.6%), a €3,000 BEV grant (36.0% to 48.1%), company-car tax on BEVs (41.3% at zero, 30.6% doubled),
fuel ±25% (30.7% to 41.0%). Sensitivities are larger than before because the faster model passes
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
