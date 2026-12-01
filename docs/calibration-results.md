# Calibration results (generated)

Written by `scripts/calibration-report.ts` from `src/data/generated/calibration.json`. Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2026 in six markets (144 points; 2026 is ACEA's January to October, provisional; observation sd 1 point), 23 parameters, Nelder–Mead from 8 seeded starts, 9000 evaluations each.

## Recovery test

Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: 0.65 prior sd (pass: under 2). Worst noise-free share miss: 0.7 points (pass: under 0.5). Worst fit against the noisy data: 1.13 points.

| Parameter                               | Truth  | Recovered | Miss in prior sd |
| --------------------------------------- | ------ | --------- | ---------------- |
| laggard threshold                       | 0.800  | 0.749     | 0.64             |
| gap 1                                   | 0.130  | 0.119     | 0.22             |
| gap 2                                   | 0.090  | 0.078     | 0.23             |
| gap 3                                   | 0.130  | 0.144     | 0.29             |
| gap 4                                   | 0.200  | 0.197     | 0.06             |
| market shift DE                         | 0.050  | 0.046     | 0.04             |
| market shift FR                         | 0.000  | -0.000    | 0.00             |
| market shift ES                         | -0.120 | -0.121    | 0.01             |
| market shift IT                         | -0.100 | -0.100    | 0.00             |
| market shift NL                         | 0.120  | 0.121     | 0.01             |
| market shift BE                         | 0.020  | 0.022     | 0.02             |
| taste spread σ                          | 0.080  | 0.083     | 0.11             |
| novelty PHEV                            | 0.600  | 0.601     | 0.01             |
| novelty FHEV                            | 0.200  | 0.201     | 0.01             |
| appeal BEV                              | -0.120 | -0.055    | 0.65             |
| appeal PHEV                             | -0.050 | -0.010    | 0.40             |
| appeal FHEV                             | 0.040  | 0.053     | 0.13             |
| choice noise τ                          | 0.030  | 0.029     | 0.04             |
| no-home hurdle                          | 0.080  | 0.092     | 0.24             |
| adjustment speed λ                      | 0.450  | 0.448     | 0.01             |
| pull-forward φ                          | 0.200  | 0.201     | 0.01             |
| BEV preference per log charging density | 0.040  | 0.038     | 0.04             |
| imitation κ                             | 8.000  | 7.306     | 0.14             |

## Fitted parameters

Objective 1215.1; starts: seed 1 → 1215, seed 2 → 1215, seed 3 → 1215, seed 4 → 1216, seed 5 → 1216, seed 6 → 1215, seed 7 → 1215, seed 8 → 1217.

| Parameter                               | Prior | Fitted | Shift in prior sd |
| --------------------------------------- | ----- | ------ | ----------------- |
| laggard threshold                       | 0.800 | 0.849  | 0.6               |
| gap 1                                   | 0.130 | 0.153  | 0.5               |
| gap 2                                   | 0.090 | 0.097  | 0.1               |
| gap 3                                   | 0.130 | 0.142  | 0.2               |
| gap 4                                   | 0.200 | 0.201  | 0.0               |
| market shift DE                         | 0.000 | 0.022  | 0.2               |
| market shift FR                         | 0.000 | -0.003 | -0.0              |
| market shift ES                         | 0.000 | -0.110 | -1.1              |
| market shift IT                         | 0.000 | -0.099 | -1.0              |
| market shift NL                         | 0.000 | 0.026  | 0.3               |
| market shift BE                         | 0.000 | 0.235  | 2.4               |
| taste spread σ                          | 0.080 | 0.104  | 0.8               |
| novelty PHEV                            | 0.600 | 1.000  | 2.0               |
| novelty FHEV                            | 0.200 | 0.000  | -2.0              |
| appeal BEV                              | 0.000 | -0.047 | -0.5              |
| appeal PHEV                             | 0.000 | 0.096  | 1.0               |
| appeal FHEV                             | 0.000 | 0.013  | 0.1               |
| choice noise τ                          | 0.030 | 0.077  | 2.4               |
| no-home hurdle                          | 0.080 | 0.000  | -1.6              |
| adjustment speed λ                      | 0.600 | 0.083  | -2.6              |
| pull-forward φ                          | 0.150 | 0.191  | 0.4               |
| BEV preference per log charging density | 0.000 | 0.024  | 0.5               |
| imitation κ                             | 5.000 | 2.481  | -0.5              |

## In-sample fit, 2019-2026 (mean absolute error, points)

| Market | MAE |
| ------ | --- |
| DE     | 2.4 |
| FR     | 1.9 |
| ES     | 1.2 |
| IT     | 1.0 |
| NL     | 2.4 |
| BE     | 3.9 |

BEV share, observed against fitted:

| Market | 2019        | 2020        | 2021        | 2022        | 2023        | 2024        | 2025        | 2026        |
| ------ | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| DE     | 1.8 / 2.9   | 6.7 / 5.8   | 13.6 / 9.7  | 17.7 / 14.7 | 18.4 / 18.7 | 13.5 / 17.3 | 19.1 / 21.3 | 28.2 / 25.0 |
| FR     | 1.9 / 3.9   | 6.7 / 6.7   | 9.8 / 9.9   | 13.3 / 13.8 | 16.8 / 15.2 | 16.9 / 18.9 | 20.0 / 22.7 | 32.5 / 30.1 |
| ES     | 0.8 / 0.7   | 2.1 / 1.1   | 2.8 / 1.8   | 3.8 / 2.7   | 5.4 / 3.9   | 5.6 / 5.4   | 8.8 / 7.1   | 11.6 / 10.3 |
| IT     | 0.6 / 1.1   | 2.4 / 2.0   | 4.6 / 3.1   | 3.7 / 3.7   | 4.2 / 4.6   | 4.2 / 5.7   | 6.2 / 6.7   | 7.8 / 8.0   |
| NL     | 13.9 / 10.9 | 20.5 / 15.9 | 19.9 / 21.0 | 23.5 / 25.2 | 30.8 / 29.1 | 34.6 / 35.8 | 40.2 / 33.7 | 42.8 / 38.0 |
| BE     | 1.6 / 4.1   | 3.5 / 7.8   | 5.9 / 11.9  | 10.3 / 16.6 | 19.6 / 22.1 | 28.5 / 29.2 | 34.7 / 35.8 | 39.9 / 42.9 |

## Rolling-origin backtest (origins 2021 to 2025; one and two years ahead, to 2026)

Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.

|      | Model | Last value | Trend |
| ---- | ----- | ---------- | ----- |
| All  | 3.4   | 3.6        | 3.5   |
| BEV  | 3.7   | 5.4        | 3.9   |
| PHEV | 4.0   | 3.2        | 4.6   |
| FHEV | 2.4   | 2.4        | 2.1   |
| DE   | 4.6   | 3.6        | 6.2   |
| FR   | 2.9   | 3.8        | 3.3   |
| ES   | 1.7   | 2.8        | 2.0   |
| IT   | 2.0   | 2.0        | 2.6   |
| NL   | 4.6   | 3.9        | 3.1   |
| BE   | 4.6   | 5.8        | 4.1   |
