# Calibration results (generated)

Written by `scripts/calibration-report.ts` from `src/data/generated/calibration.json`. Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2026 in six markets (144 points; 2026 is ACEA's January to October, provisional; observation sd 1 point), 24 parameters, Nelder–Mead from 8 seeded starts, 9000 evaluations each.

## Recovery test

Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: 1.77 prior sd (pass: under 2). Worst noise-free share miss: 0.6 points (pass: under 0.5). Worst fit against the noisy data: 1.06 points.

| Parameter | Truth | Recovered | Miss in prior sd |
| --- | --- | --- | --- |
| laggard threshold | 0.800 | 0.658 | 1.77 |
| gap 1 | 0.130 | 0.119 | 0.23 |
| gap 2 | 0.090 | 0.080 | 0.20 |
| gap 3 | 0.130 | 0.138 | 0.17 |
| gap 4 | 0.200 | 0.200 | 0.01 |
| market shift DE | 0.050 | 0.048 | 0.02 |
| market shift FR | 0.000 | 0.003 | 0.03 |
| market shift ES | -0.120 | -0.118 | 0.02 |
| market shift IT | -0.100 | -0.099 | 0.01 |
| market shift NL | 0.120 | 0.122 | 0.02 |
| market shift BE | 0.020 | 0.023 | 0.03 |
| taste spread σ | 0.080 | 0.086 | 0.20 |
| novelty PHEV | 0.600 | 0.652 | 0.26 |
| novelty FHEV | 0.200 | 0.195 | 0.05 |
| appeal BEV | -0.120 | 0.034 | 1.54 |
| appeal PHEV | -0.050 | 0.052 | 1.02 |
| appeal FHEV | 0.040 | 0.069 | 0.29 |
| choice noise τ | 0.030 | 0.029 | 0.04 |
| no-home hurdle | 0.080 | 0.074 | 0.12 |
| adjustment speed λ | 0.450 | 0.449 | 0.00 |
| pull-forward φ | 0.200 | 0.188 | 0.12 |
| BEV preference per log charging density | 0.040 | 0.038 | 0.05 |
| imitation κ | 8.000 | 8.009 | 0.00 |
| CO2 compliance pass-through ψ | 0.450 | 0.439 | 0.06 |

## Fitted parameters

Objective 1176.5; starts: seed 1 → 1176, seed 2 → 1180, seed 3 → 1177, seed 4 → 1180, seed 5 → 1186, seed 6 → 1177, seed 7 → 1177, seed 8 → 1178.

| Parameter | Prior | Fitted | Shift in prior sd |
| --- | --- | --- | --- |
| laggard threshold | 0.800 | 0.812 | 0.1 |
| gap 1 | 0.130 | 0.161 | 0.6 |
| gap 2 | 0.090 | 0.084 | -0.1 |
| gap 3 | 0.130 | 0.123 | -0.1 |
| gap 4 | 0.200 | 0.200 | 0.0 |
| market shift DE | 0.000 | 0.016 | 0.2 |
| market shift FR | 0.000 | -0.013 | -0.1 |
| market shift ES | 0.000 | -0.119 | -1.2 |
| market shift IT | 0.000 | -0.111 | -1.1 |
| market shift NL | 0.000 | 0.029 | 0.3 |
| market shift BE | 0.000 | 0.228 | 2.3 |
| taste spread σ | 0.080 | 0.118 | 1.3 |
| novelty PHEV | 0.600 | 1.000 | 2.0 |
| novelty FHEV | 0.200 | 0.000 | -2.0 |
| appeal BEV | 0.000 | -0.069 | -0.7 |
| appeal PHEV | 0.000 | 0.089 | 0.9 |
| appeal FHEV | 0.000 | -0.002 | -0.0 |
| choice noise τ | 0.030 | 0.074 | 2.2 |
| no-home hurdle | 0.080 | 0.001 | -1.6 |
| adjustment speed λ | 0.600 | 0.085 | -2.6 |
| pull-forward φ | 0.150 | 0.170 | 0.2 |
| BEV preference per log charging density | 0.000 | 0.026 | 0.5 |
| imitation κ | 5.000 | 2.525 | -0.5 |
| CO2 compliance pass-through ψ | 0.300 | 0.397 | 0.5 |

## In-sample fit, 2019-2026 (mean absolute error, points)

| Market | MAE |
| --- | --- |
| DE | 2.3 |
| FR | 1.8 |
| ES | 1.1 |
| IT | 0.9 |
| NL | 2.4 |
| BE | 3.9 |

BEV share, observed against fitted:

| Market | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DE | 1.8 / 2.5 | 6.7 / 6.0 | 13.6 / 10.4 | 17.7 / 14.7 | 18.4 / 17.6 | 13.5 / 16.0 | 19.1 / 20.7 | 28.2 / 25.6 |
| FR | 1.9 / 3.3 | 6.7 / 7.0 | 9.8 / 11.2 | 13.3 / 14.2 | 16.8 / 14.8 | 16.9 / 17.3 | 20.0 / 22.5 | 32.5 / 31.1 |
| ES | 0.8 / 0.6 | 2.1 / 1.4 | 2.8 / 2.5 | 3.8 / 3.0 | 5.4 / 3.7 | 5.6 / 4.7 | 8.8 / 7.0 | 11.6 / 11.0 |
| IT | 0.6 / 0.7 | 2.4 / 2.3 | 4.6 / 3.9 | 3.7 / 4.2 | 4.2 / 4.5 | 4.2 / 5.0 | 6.2 / 6.5 | 7.8 / 8.4 |
| NL | 13.9 / 10.5 | 20.5 / 16.2 | 19.9 / 22.1 | 23.5 / 25.6 | 30.8 / 28.4 | 34.6 / 33.9 | 40.2 / 33.8 | 42.8 / 39.7 |
| BE | 1.6 / 3.6 | 3.5 / 8.0 | 5.9 / 12.9 | 10.3 / 17.0 | 19.6 / 21.6 | 28.5 / 27.8 | 34.7 / 35.7 | 39.9 / 44.2 |

## Rolling-origin backtest (origins 2021 to 2025; one and two years ahead, to 2026)

Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.

| | Model | Last value | Trend |
| --- | --- | --- | --- |
| All | 3.3 | 3.6 | 3.5 |
| Origins 2023 to 2025 only | 3.0 | 4.0 | 3.3 |
| BEV | 3.6 | 5.4 | 3.9 |
| PHEV | 4.1 | 3.2 | 4.6 |
| FHEV | 2.4 | 2.4 | 2.1 |
| DE | 4.4 | 3.6 | 6.2 |
| FR | 3.0 | 3.8 | 3.3 |
| ES | 1.8 | 2.8 | 2.0 |
| IT | 2.0 | 2.0 | 2.6 |
| NL | 4.2 | 3.9 | 3.1 |
| BE | 4.6 | 5.8 | 4.1 |

Origins 2023 to 2025 only (fits on five or more years, the regime the forecast runs in):

| Market | Model | Last value |
| --- | --- | --- |
| DE | 3.2 | 3.5 |
| FR | 3.7 | 4.6 |
| ES | 1.6 | 3.5 |
| IT | 1.3 | 2.6 |
| NL | 3.9 | 3.9 |
| BE | 4.1 | 5.8 |
