# Data report (day 1: TP P6 + P7)

Every input the model needs for the six markets, with a source, a retrieval date, a confidence
and a low/high range. Built by `scripts/data/build_inputs.py` into
`src/data/generated/inputs.json`, which the app validates at load (`src/data/inputs.ts`). The
same values are in `docs/data/Tipping_Point_Inputs.xlsx` for review. Money is real 2025 euros.

## What's in it

| Block         | What                                                                                                                                           | Main source                                               | Values                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------- |
| Registrations | 2018 to 2025 by powertrain, six markets                                                                                                        | ACEA full-year releases                                   | 48 rows                 |
| Energy        | Petrol and diesel 2018-2025, home electricity, public AC and DC                                                                                | Weekly Oil Bulletin, Eurostat nrg_pc_204, Eleport Q1 2026 | 156                     |
| Deflators     | HICP per market, 2018-2025                                                                                                                     | Eurostat prc_hicp_aind                                    | 48 factors              |
| Vehicles      | Price, consumption, CO2, battery for 4 classes × 4 powertrains (no small PHEV)                                                                 | Typical 2025 models                                       | 59 + 4 price trends     |
| Common        | Discount rates, holding periods, real-world uplift, PHEV utility factor, charging mix, maintenance, insurance, residual values, EU CO2 targets | Model spec, ICCT, EU regulation                           | 44                      |
| Markets       | VAT, 2025 total, CAGR, buyer mix, home charging, class mix, mileage, income tax, diesel share                                                  | ACEA, EAFO 2023, assumptions                              | 84                      |
| Taxes         | Registration and annual tax per class × powertrain, 2025 and 2026                                                                              | National rules applied to the reference vehicles          | 2 × 2 tables per market |
| Grants        | 27 purchase programmes with start and end dates, price caps and reach                                                                          | Ministries, ACEA 2025 and 2026                            | 27                      |
| Company cars  | Benefit-in-kind rates, BEV caps, deductibility                                                                                                 | ACEA 2026, national rules                                 | 6                       |

347 values carry a passport: 159 from data (read directly or derived), 188 assumptions (80 medium,
108 low confidence). The assumptions are yellow in the workbook and each says why.

## What the history shows

BEV share of new registrations, 2018 → 2025: Germany 1.1% → 19.1% (with the 2024 dip after the
bonus ended), France 1.4% → 20.0%, Spain 0.5% → 8.8%, Italy 0.3% → 6.2%, Netherlands 6.0% →
40.2%, Belgium 0.7% → 34.7%. Belgium's jump since 2022 is the company-car deductibility rule;
the Netherlands has been ahead throughout; Spain and Italy stay low despite large grants.

## Cross-checks

- **Registrations:** 2020 appears in two ACEA releases (Q4 2020 and Q4 2021); totals agree within
  0.2% in every market, BEV within 0.3% except the Netherlands (73,005 vs 73,204, a later
  revision). Every row adds up: powertrains to the total, petrol + diesel + other to ICE.
- **Policy 2026:** each 2026 rule was read from two sources that agree: the German grant (ministry
  FAQ and ACEA 2026), the French prime CEE amounts (France Carte Grise and ACEA 2026), Spain's
  Auto+ (Movele and ACEA 2026), Italy's 2025 incentive (InsideEVs and ACEA 2026), the Dutch BPM
  base and MRB share (ANWB/AutoRAI and ACEA 2026).
- **Survey:** the German EAFO counts match the country report (TP P4).
- **Single-source values:** fuel prices (Oil Bulletin), electricity (Eurostat), DC charging
  (Eleport). They are the reference sources for these numbers, so a second one adds little.

## Decisions on 1 Dec 2026 (Nico)

- D1 hybrids: the model's FHEV is a full hybrid; a mild share of ACEA HEV per market moves to ICE
  (`mildShareOfHev`, Germany 65%, Italy 55%, France, Spain and Belgium 45%, Netherlands 35%).
- D10 fuel: 2025 is the reference and prices return to it; the 2026 spike (Middle East conflict,
  Strait of Hormuz) is a scenario.
- D9 mixes: Germany from KBA 2025 data (33.6% private; segment shares through the KBA mapping and
  the premium rule); the other markets stay estimates until their tables go through the segment
  mapper.

Day 2 added: corporate tax rates, young-car export rates, 2023 fleets, ETS2, stock and AFIR
parameters. Model-level assumptions are in `docs/model-assumptions.md`.

## Open doubts, for Nico

| #   | Doubt                                                                                                                         | What I did                                                                                        | What would settle it                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | ACEA's HEV includes **mild hybrids**. In France (44% HEV in 2025) and Italy many are mild hybrids, whose TCO is close to ICE. | FHEV in the model = ACEA HEV. Calibration absorbs part of it through the FHEV appeal constant.    | National splits of full vs mild (KBA publishes "Voll-Hybrid" for Germany). Your call: keep, or split with an assumed mild share.        |
| D2  | The electricity download starts at **2021-S2**.                                                                               | 2018 to 2021 held at the 2021-S2 price in real terms (low confidence).                            | Re-download nrg_pc_204 from 2018-S1, band DD, all taxes.                                                                                |
| D3  | **Public AC** prices have no six-market source.                                                                               | 78% of the DC median per market.                                                                  | Leave unless the AC/DC split matters in a scenario.                                                                                     |
| D4  | The **German 2026 grant** is income-tested.                                                                                   | €3,600 average for eligible buyers, reaching 55% of private buyers.                               | Nothing official exists; a sensitivity covers 40 to 70%.                                                                                |
| D5  | Some grants **didn't reach** everyone: Italy's 2024 and 2025 funds went in a day, Spain's MOVES paid months late.             | A `reach` factor per programme (Italy 0.25-0.3, MOVES 0.7).                                       | Calibration will show whether the reach values fit history.                                                                             |
| D6  | **Dutch BEV bijtelling** after 2026.                                                                                          | 17% (2025), 18% (2026), 22% from 2027 on the first €30,000.                                       | Fine unless the cabinet changes it again.                                                                                               |
| D7  | **French weight malus** isn't in the tax table.                                                                               | Only the CO2 malus; heavy ICE SUVs are slightly favoured.                                         | Add in TP P8 if the premium class looks off.                                                                                            |
| D8  | **Belgian ICE taxes** are rough Flemish averages.                                                                             | €250-1,800 BIV, €150-600 road tax by class.                                                       | The Flemish calculator for the four reference cars, 10 minutes.                                                                         |
| D9  | **Buyer mix and class mix** are assumptions (low confidence).                                                                 | Set from memory of national statistics.                                                           | Paste KBA, AAA, ANFAC, UNRAE, RAI and FEBIAC segment and holder tables into the segment mapper. This is the AI feature doing real work. |
| D10 | **Fuel in 2026** is running 15-20% above 2025 (Germany petrol €2.06/L year to date vs €1.74 in 2025).                         | Base year stays 2025; the 2026 average is stored for a high-fuel scenario.                        | Your view: is 2026 a spike or the new level?                                                                                            |
| D11 | 2018 and 2019 registrations were read from releases whose text extraction **shifted one column**.                             | Decoded and checked: ECV + HEV + other = total APV on every row; totals match known market sizes. | Nothing; flagged for transparency.                                                                                                      |
| D12 | **Company-car rules** are simplified to benefit-in-kind rates and one deductibility share.                                    | Germany and the Netherlands medium confidence, the rest low.                                      | Enough for a market model; precise payroll rules are out of scope.                                                                      |
| D13 | **2025 registrations** are ACEA's provisional figures.                                                                        | Used as printed.                                                                                  | Re-check when final figures publish.                                                                                                    |

## How to update

Edit `scripts/data/build_inputs.py` (values and notes live next to each other), rerun
`python3 -I scripts/data/build_inputs.py`, then `npm run check`. The loader test fails if a value
loses its source, a mix stops summing to 1 or a registration row stops adding up.
