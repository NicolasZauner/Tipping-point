# Calibration results (generated)

Written by `scripts/calibration-report.ts` from `src/data/generated/calibration.json`. Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2025 in six markets (126 points, observation sd 1 point), 20 parameters, Nelder–Mead from 8 seeded starts, 9000 evaluations each.

## Recovery test

Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: 0.83 prior sd (pass: under 2). Worst noise-free share miss: 0.5 points (pass: under 0.5). Worst fit against the noisy data: 1.22 points.

| Parameter                               | Truth  | Recovered | Miss in prior sd |
| --------------------------------------- | ------ | --------- | ---------------- |
| laggard threshold                       | 0.800  | 0.734     | 0.83             |
| gap 1                                   | 0.130  | 0.109     | 0.41             |
| gap 2                                   | 0.090  | 0.103     | 0.26             |
| gap 3                                   | 0.130  | 0.128     | 0.04             |
| gap 4                                   | 0.200  | 0.204     | 0.07             |
| market shift DE                         | 0.050  | 0.056     | 0.06             |
| market shift FR                         | 0.000  | 0.008     | 0.08             |
| market shift ES                         | -0.120 | -0.115    | 0.05             |
| market shift IT                         | -0.100 | -0.095    | 0.05             |
| market shift NL                         | 0.120  | 0.123     | 0.03             |
| market shift BE                         | 0.020  | 0.029     | 0.09             |
| taste spread σ                          | 0.080  | 0.074     | 0.20             |
| novelty PHEV                            | 0.600  | 0.576     | 0.12             |
| novelty FHEV                            | 0.200  | 0.192     | 0.08             |
| appeal BEV                              | -0.120 | -0.050    | 0.70             |
| appeal PHEV                             | -0.050 | -0.001    | 0.49             |
| appeal FHEV                             | 0.040  | 0.052     | 0.12             |
| choice noise τ                          | 0.030  | 0.030     | 0.01             |
| no-home hurdle                          | 0.080  | 0.084     | 0.07             |
| adjustment speed λ                      | 0.450  | 0.452     | 0.01             |
| pull-forward φ                          | 0.200  | 0.212     | 0.12             |
| BEV preference per log charging density | 0.040  | 0.042     | 0.04             |

## Fitted parameters

Objective 1169.8; starts: seed 1 → 1170, seed 2 → 1170, seed 3 → 1170, seed 4 → 1170, seed 5 → 1170, seed 6 → 1170, seed 7 → 1170, seed 8 → 1171.

| Parameter                               | Prior | Fitted | Shift in prior sd |
| --------------------------------------- | ----- | ------ | ----------------- |
| laggard threshold                       | 0.800 | 0.823  | 0.3               |
| gap 1                                   | 0.130 | 0.125  | -0.1              |
| gap 2                                   | 0.090 | 0.060  | -0.6              |
| gap 3                                   | 0.130 | 0.103  | -0.5              |
| gap 4                                   | 0.200 | 0.197  | -0.1              |
| market shift DE                         | 0.000 | -0.026 | -0.3              |
| market shift FR                         | 0.000 | 0.007  | 0.1               |
| market shift ES                         | 0.000 | -0.089 | -0.9              |
| market shift IT                         | 0.000 | -0.081 | -0.8              |
| market shift NL                         | 0.000 | 0.012  | 0.1               |
| market shift BE                         | 0.000 | 0.207  | 2.1               |
| taste spread σ                          | 0.080 | 0.090  | 0.3               |
| novelty PHEV                            | 0.600 | 1.000  | 2.0               |
| novelty FHEV                            | 0.200 | 0.000  | -2.0              |
| appeal BEV                              | 0.000 | -0.071 | -0.7              |
| appeal PHEV                             | 0.000 | 0.090  | 0.9               |
| appeal FHEV                             | 0.000 | -0.053 | -0.5              |
| choice noise τ                          | 0.030 | 0.081  | 2.5               |
| no-home hurdle                          | 0.080 | 0.000  | -1.6              |
| adjustment speed λ                      | 0.600 | 0.147  | -2.3              |
| pull-forward φ                          | 0.150 | 0.131  | -0.2              |
| BEV preference per log charging density | 0.000 | 0.021  | 0.4               |

## In-sample fit, 2019-2025 (mean absolute error, points)

| Market | MAE |
| ------ | --- |
| DE     | 1.9 |
| FR     | 2.0 |
| ES     | 1.1 |
| IT     | 1.0 |
| NL     | 2.9 |
| BE     | 4.3 |

BEV share, observed against fitted:

| Market | 2019        | 2020        | 2021        | 2022        | 2023        | 2024        | 2025        |
| ------ | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| DE     | 1.8 / 3.0   | 6.7 / 6.7   | 13.6 / 11.2 | 17.7 / 15.6 | 18.4 / 17.9 | 13.5 / 15.9 | 19.1 / 17.3 |
| FR     | 1.9 / 4.5   | 6.7 / 7.7   | 9.8 / 11.0  | 13.3 / 14.3 | 16.8 / 15.4 | 16.9 / 17.6 | 20.0 / 19.8 |
| ES     | 0.8 / 0.6   | 2.1 / 1.0   | 2.8 / 1.7   | 3.8 / 2.4   | 5.4 / 3.6   | 5.6 / 5.1   | 8.8 / 6.6   |
| IT     | 0.6 / 1.0   | 2.4 / 1.8   | 4.6 / 2.8   | 3.7 / 3.2   | 4.2 / 3.8   | 4.2 / 4.6   | 6.2 / 5.2   |
| NL     | 13.9 / 12.9 | 20.5 / 18.3 | 19.9 / 22.7 | 23.5 / 25.3 | 30.8 / 27.1 | 34.6 / 30.4 | 40.2 / 28.7 |
| BE     | 1.6 / 5.7   | 3.5 / 10.4  | 5.9 / 15.1  | 10.3 / 19.5 | 19.6 / 23.8 | 28.5 / 28.7 | 34.7 / 32.6 |

## Rolling-origin backtest (origins 2021, 2022, 2023; one and two years ahead)

Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.

|      | Model | Last value | Trend |
| ---- | ----- | ---------- | ----- |
| All  | 2.7   | 3.4        | 3.5   |
| BEV  | 3.8   | 4.8        | 3.4   |
| PHEV | 2.9   | 2.7        | 4.8   |
| FHEV | 1.3   | 2.6        | 2.4   |
| DE   | 2.6   | 3.2        | 5.9   |
| FR   | 2.3   | 3.2        | 2.7   |
| ES   | 1.8   | 2.2        | 1.9   |
| IT   | 1.4   | 1.3        | 2.6   |
| NL   | 2.4   | 4.0        | 3.6   |
| BE   | 5.3   | 6.2        | 4.5   |
