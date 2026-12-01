# Calibration results (generated)

Written by `scripts/calibration-report.ts` from `src/data/generated/calibration.json` (QUICK RUN, not final). Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2025 in six markets (126 points, observation sd 1 point), 20 parameters, Nelder–Mead from 2 seeded starts, 1500 evaluations each.

## Recovery test

Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: 1.46 prior sd (pass: under 2). Worst noise-free share miss: 0.5 points (pass: under 0.5). Worst fit against the noisy data: 1.19 points.

| Parameter | Truth | Recovered | Miss in prior sd |
| --- | --- | --- | --- |
| laggard threshold | 0.800 | 0.730 | 0.88 |
| gap 1 | 0.130 | 0.133 | 0.07 |
| gap 2 | 0.090 | 0.090 | 0.00 |
| gap 3 | 0.130 | 0.122 | 0.15 |
| gap 4 | 0.200 | 0.273 | 1.46 |
| market shift DE | 0.050 | 0.057 | 0.07 |
| market shift FR | 0.000 | 0.011 | 0.11 |
| market shift ES | -0.120 | -0.111 | 0.09 |
| market shift IT | -0.100 | -0.094 | 0.06 |
| market shift NL | 0.120 | 0.129 | 0.09 |
| market shift BE | 0.020 | 0.030 | 0.10 |
| taste spread σ | 0.080 | 0.085 | 0.17 |
| novelty PHEV | 0.600 | 0.619 | 0.09 |
| novelty FHEV | 0.200 | 0.216 | 0.16 |
| appeal BEV | -0.120 | -0.056 | 0.64 |
| appeal PHEV | -0.050 | -0.003 | 0.47 |
| appeal FHEV | 0.040 | 0.055 | 0.15 |
| choice noise τ | 0.030 | 0.029 | 0.05 |
| no-home hurdle | 0.080 | 0.087 | 0.13 |
| adjustment speed λ | 0.450 | 0.449 | 0.01 |

## Fitted parameters

Objective 1658.4; starts: seed 1 → 1658, seed 2 → 1696.

| Parameter | Prior | Fitted | Shift in prior sd |
| --- | --- | --- | --- |
| laggard threshold | 0.800 | 0.721 | -1.0 |
| gap 1 | 0.130 | 0.211 | 1.6 |
| gap 2 | 0.090 | 0.090 | 0.0 |
| gap 3 | 0.130 | 0.115 | -0.3 |
| gap 4 | 0.200 | 0.251 | 1.0 |
| market shift DE | 0.000 | 0.004 | 0.0 |
| market shift FR | 0.000 | -0.086 | -0.9 |
| market shift ES | 0.000 | -0.238 | -2.4 |
| market shift IT | 0.000 | -0.258 | -2.6 |
| market shift NL | 0.000 | 0.037 | 0.4 |
| market shift BE | 0.000 | 0.178 | 1.8 |
| taste spread σ | 0.080 | 0.063 | -0.6 |
| novelty PHEV | 0.600 | 0.753 | 0.8 |
| novelty FHEV | 0.200 | 0.120 | -0.8 |
| appeal BEV | 0.000 | -0.062 | -0.6 |
| appeal PHEV | 0.000 | 0.049 | 0.5 |
| appeal FHEV | 0.000 | -0.160 | -1.6 |
| choice noise τ | 0.030 | 0.179 | 7.5 |
| no-home hurdle | 0.080 | 0.068 | -0.2 |
| adjustment speed λ | 0.600 | 0.195 | -2.0 |

## In-sample fit, 2019-2025 (mean absolute error, points)

| Market | MAE |
| --- | --- |
| DE | 2.8 |
| FR | 2.1 |
| ES | 1.5 |
| IT | 1.6 |
| NL | 3.2 |
| BE | 5.3 |

BEV share, observed against fitted:

| Market | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DE | 1.8 / 4.6 | 6.7 / 8.0 | 13.6 / 11.3 | 17.7 / 14.2 | 18.4 / 16.4 | 13.5 / 18.0 | 19.1 / 19.6 |
| FR | 1.9 / 5.1 | 6.7 / 8.4 | 9.8 / 11.5 | 13.3 / 14.1 | 16.8 / 15.9 | 16.9 / 17.4 | 20.0 / 19.0 |
| ES | 0.8 / 1.4 | 2.1 / 2.5 | 2.8 / 3.7 | 3.8 / 5.0 | 5.4 / 6.4 | 5.6 / 8.0 | 8.8 / 9.5 |
| IT | 0.6 / 1.7 | 2.4 / 3.1 | 4.6 / 4.5 | 3.7 / 5.1 | 4.2 / 6.0 | 4.2 / 6.9 | 6.2 / 7.5 |
| NL | 13.9 / 13.4 | 20.5 / 19.0 | 19.9 / 23.4 | 23.5 / 26.1 | 30.8 / 28.0 | 34.6 / 29.9 | 40.2 / 30.7 |
| BE | 1.6 / 6.4 | 3.5 / 11.4 | 5.9 / 15.9 | 10.3 / 19.8 | 19.6 / 23.3 | 28.5 / 27.2 | 34.7 / 30.5 |

## Rolling-origin backtest (origins 2021, 2022, 2023; one and two years ahead)

Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.

| | Model | Last value | Trend |
| --- | --- | --- | --- |
| All | 2.9 | 3.4 | 3.5 |
| BEV | 3.6 | 4.8 | 3.4 |
| PHEV | 2.8 | 2.7 | 4.8 |
| FHEV | 2.1 | 2.6 | 2.4 |
| DE | 3.0 | 3.2 | 5.9 |
| FR | 2.0 | 3.2 | 2.7 |
| ES | 1.9 | 2.2 | 1.9 |
| IT | 1.5 | 1.3 | 2.6 |
| NL | 3.3 | 4.0 | 3.6 |
| BE | 5.4 | 6.2 | 4.5 |
