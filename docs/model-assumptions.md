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

## What calibration found (full run, 1 Dec 2026, evening)

Numbers are in `docs/calibration-results.md`, generated from `calibration.json`. Inputs: national
buyer and class mixes (data report D9), pull-forward from announced grant ends, and the BEV
preference tied to charging density (below). All eight starts land on the same objective
(1,170), so the fit is stable.

### The 2026 check (most important flag)

ACEA's January to October 2026 figures are out. They are a true out-of-sample test, because the
model is fitted on 2019-2025:

|                                             | DE   | FR   | ES   | IT  | NL   | BE   |
| ------------------------------------------- | ---- | ---- | ---- | --- | ---- | ---- |
| BEV share, Jan-Oct 2026 (ACEA, provisional) | 28.2 | 32.5 | 11.6 | 7.8 | 42.8 | 39.9 |
| Model, 2026                                 | 19.6 | 24.1 | 11.3 | 7.0 | 39.3 | 38.1 |

Spain, Italy and Belgium are close. The Netherlands is 3.5 points low, so its BEV share is
rising, not falling. Germany and France are 8 points low: German BEV registrations are up 61% and
French up 79% on 2025. The model sees the 2026 fuel spike, Germany's new grant and France's CEE
bonus, but it moves too slowly (λ = 0.15). **Recommendation:** add Jan-Oct 2026 as a provisional
observation, start the forecast from 2026, and refit; the slow adjustment speed is the parameter
most likely to change.

### Per-market BEV preference (Nico, 1 Dec)

Three versions compared on the same data:

| Version                                    | Parameters | In-sample objective | Backtest error (points) | 2026 error (points) |
| ------------------------------------------ | ---------- | ------------------- | ----------------------- | ------------------- |
| No market preference                       | 21         | 1,236               | 2.5                     | 3.8                 |
| Six free constants, one per market         | 27         | 887                 | 2.8                     | 4.0                 |
| One coefficient on charging density (kept) | 22         | 1,170               | 2.7                     | 3.9                 |

The free constants fit history best but forecast worst (overfitting), and they contradict
independent evidence: Belgium came out negative and Spain positive, against their charging
networks. The kept version gives each market a BEV preference of β × the centred log of public
charging points per 1,000 cars in use at the end of 2023 (ACEA _Charging ahead_, April 2024, over
the ACEA 2023 fleet): Netherlands 15.3, Belgium 7.4, France 3.0, Germany 2.5, Spain 1.2, Italy
1.0. β fits at 0.021 (positive, as expected, and small). Its effect is modest: the Dutch forecast
now dips from 40% to 37% and recovers to 40% by 2034 instead of sliding to 35%.

Survey attitudes were left out on purpose: EAFO's 2025 report finds Italy and Spain the most
positive and familiar about BEVs and the Netherlands the most neutral, the opposite of what they
buy. Stated attitudes run against revealed preference across countries, so they'd mislead.

None of the three versions fixes the 2026 miss; that needs the 2026 data (above).

### Flags

- **C1 Slow adjustment and noisy choice.** λ = 0.15 (prior 0.6), τ above its prior. The 2026
  check shows the cost: Germany and France move much faster than the model.
- **C2 Scenario deadlines show a rush.** S2 runs the Spanish bonus to the end of 2031 so 2030 is
  clean.
- **C3 Parameters at their bounds.** PHEV novelty 1, full-hybrid novelty 0, no-home hurdle near
  zero; not findings.
- **C4 The Netherlands and Belgium fit worst in history.** Dutch 2024-2025 runs below observed,
  Belgian 2019-2022 above (company-car tax history, M2).
- **C5 Recovery passes.** Every parameter within 0.83 prior sd, worst noise-free share 0.5 points.
- **C6 The 2035 step (M17).** Headline charts stop at 2034.

## Scenario results (calibrated, BEV share of new cars in 2030)

Golden numbers approved by Nico on 1 Dec 2026 **without a thorough review**; Belgium and the
Netherlands need a proper review. Since then the national mixes and the charging-density
preference moved them; the table shows approved → today. Given the 2026 check, all of these
are likely low for Germany and France.

|                                    | DE          | FR          | ES          | IT          | NL          | BE          |
| ---------------------------------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| Base                               | 24.1 → 23.1 | 31.9 → 30.9 | 16.3 → 12.9 | 14.4 → 11.5 | 34.6 → 36.9 | 50.9 → 51.0 |
| S2 Plan Auto+ (€4,000 to end-2031) |             |             | 23.4 → 17.0 |             |             |             |
| S3 Company push                    | 26.1 → 25.3 | 33.3 → 32.4 | 18.0 → 14.2 | 16.0 → 12.9 | 36.4 → 38.6 | 51.8 → 51.8 |
| S4 China price war                 | 27.3 → 26.1 | 36.6 → 34.8 | 22.5 → 15.4 | 20.1 → 13.8 | 39.0 → 39.9 | 54.1 → 54.0 |
| S5 2035 softened                   | 23.1 → 22.2 | 31.0 → 29.9 | 15.2 → 12.1 | 13.4 → 10.8 | 33.7 → 35.9 | 49.8 → 50.0 |
| S6 Conflict persists               | 25.7 → 24.4 | 33.1 → 32.0 | 16.7 → 13.1 | 14.9 → 11.8 | 35.9 → 38.1 | 51.8 → 51.9 |

S1 (Germany, hindcast from 2023): 2024 predicted 13.7% against 13.5%; 2025 16.1% against 19.1%.
Goal seek on S2: Spain reaches 20% BEV in 2030 with a €6,210 private bonus to the end of 2031.
Driver chart for Germany 2030: BEV price ±15% (34.7% to 15.0%), BEV residual ±10 points (17.4%
to 30.2%), a €3,000 BEV grant (23.1% to 31.4%), company-car tax on BEVs (27.3% at zero, 19.3%
doubled), fuel ±25% (19.4% to 26.8%).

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
