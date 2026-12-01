# Calibration results (generated)

Written by `scripts/calibration-report.ts` from `src/data/generated/calibration.json`. Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2025 in six markets (126 points, observation sd 1 point), 20 parameters, Nelder–Mead from 8 seeded starts, 6000 evaluations each.

## Recovery test

Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: 0.42 prior sd (pass: under 2). Worst noise-free share miss: 0.6 points (pass: under 0.5). Worst fit against the noisy data: 1.22 points.

| Parameter          | Truth  | Recovered | Miss in prior sd |
| ------------------ | ------ | --------- | ---------------- |
| laggard threshold  | 0.800  | 0.766     | 0.42             |
| gap 1              | 0.130  | 0.128     | 0.04             |
| gap 2              | 0.090  | 0.084     | 0.11             |
| gap 3              | 0.130  | 0.137     | 0.14             |
| gap 4              | 0.200  | 0.207     | 0.14             |
| market shift DE    | 0.050  | 0.061     | 0.11             |
| market shift FR    | 0.000  | 0.014     | 0.14             |
| market shift ES    | -0.120 | -0.112    | 0.08             |
| market shift IT    | -0.100 | -0.091    | 0.09             |
| market shift NL    | 0.120  | 0.133     | 0.13             |
| market shift BE    | 0.020  | 0.037     | 0.17             |
| taste spread σ     | 0.080  | 0.074     | 0.18             |
| novelty PHEV       | 0.600  | 0.594     | 0.03             |
| novelty FHEV       | 0.200  | 0.188     | 0.12             |
| appeal BEV         | -0.120 | -0.097    | 0.23             |
| appeal PHEV        | -0.050 | -0.031    | 0.19             |
| appeal FHEV        | 0.040  | 0.043     | 0.03             |
| choice noise τ     | 0.030  | 0.030     | 0.01             |
| no-home hurdle     | 0.080  | 0.080     | 0.01             |
| adjustment speed λ | 0.450  | 0.453     | 0.02             |
| pull-forward φ     | 0.200  | 0.210     | 0.10             |

## Fitted parameters

Objective 1204.8; starts: seed 1 → 1205, seed 2 → 1210, seed 3 → 1222, seed 4 → 1234, seed 5 → 1499, seed 6 → 1224, seed 7 → 1243, seed 8 → 1268.

| Parameter          | Prior | Fitted | Shift in prior sd |
| ------------------ | ----- | ------ | ----------------- |
| laggard threshold  | 0.800 | 0.788  | -0.2              |
| gap 1              | 0.130 | 0.251  | 2.4               |
| gap 2              | 0.090 | 0.075  | -0.3              |
| gap 3              | 0.130 | 0.073  | -1.1              |
| gap 4              | 0.200 | 0.192  | -0.2              |
| market shift DE    | 0.000 | -0.051 | -0.5              |
| market shift FR    | 0.000 | -0.024 | -0.2              |
| market shift ES    | 0.000 | -0.088 | -0.9              |
| market shift IT    | 0.000 | -0.096 | -1.0              |
| market shift NL    | 0.000 | 0.042  | 0.4               |
| market shift BE    | 0.000 | 0.228  | 2.3               |
| taste spread σ     | 0.080 | 0.021  | -2.0              |
| novelty PHEV       | 0.600 | 1.000  | 2.0               |
| novelty FHEV       | 0.200 | 0.000  | -2.0              |
| appeal BEV         | 0.000 | -0.120 | -1.2              |
| appeal PHEV        | 0.000 | 0.038  | 0.4               |
| appeal FHEV        | 0.000 | -0.047 | -0.5              |
| choice noise τ     | 0.030 | 0.064  | 1.7               |
| no-home hurdle     | 0.080 | 0.002  | -1.6              |
| adjustment speed λ | 0.600 | 0.145  | -2.3              |
| pull-forward φ     | 0.150 | 0.120  | -0.3              |

## In-sample fit, 2019-2025 (mean absolute error, points)

| Market | MAE |
| ------ | --- |
| DE     | 1.7 |
| FR     | 2.3 |
| ES     | 1.1 |
| IT     | 1.3 |
| NL     | 3.1 |
| BE     | 4.1 |

BEV share, observed against fitted:

| Market | 2019        | 2020        | 2021        | 2022        | 2023        | 2024        | 2025        |
| ------ | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| DE     | 1.8 / 3.0   | 6.7 / 6.7   | 13.6 / 11.2 | 17.7 / 15.7 | 18.4 / 18.3 | 13.5 / 16.4 | 19.1 / 17.7 |
| FR     | 1.9 / 4.3   | 6.7 / 7.5   | 9.8 / 11.0  | 13.3 / 14.3 | 16.8 / 15.9 | 16.9 / 18.2 | 20.0 / 20.5 |
| ES     | 0.8 / 0.6   | 2.1 / 1.1   | 2.8 / 1.9   | 3.8 / 2.9   | 5.4 / 4.6   | 5.6 / 6.9   | 8.8 / 9.5   |
| IT     | 0.6 / 1.0   | 2.4 / 2.1   | 4.6 / 3.4   | 3.7 / 3.8   | 4.2 / 4.7   | 4.2 / 5.8   | 6.2 / 6.6   |
| NL     | 13.9 / 12.6 | 20.5 / 18.0 | 19.9 / 22.4 | 23.5 / 24.7 | 30.8 / 26.4 | 34.6 / 29.4 | 40.2 / 27.6 |
| BE     | 1.6 / 5.7   | 3.5 / 10.4  | 5.9 / 15.0  | 10.3 / 19.3 | 19.6 / 23.5 | 28.5 / 28.4 | 34.7 / 32.2 |

## Rolling-origin backtest (origins 2021, 2022, 2023; one and two years ahead)

Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.

|      | Model | Last value | Trend |
| ---- | ----- | ---------- | ----- |
| All  | 2.4   | 3.4        | 3.5   |
| BEV  | 3.2   | 4.8        | 3.4   |
| PHEV | 2.8   | 2.7        | 4.8   |
| FHEV | 1.2   | 2.6        | 2.4   |
| DE   | 2.4   | 3.2        | 5.9   |
| FR   | 2.1   | 3.2        | 2.7   |
| ES   | 1.4   | 2.2        | 1.9   |
| IT   | 1.0   | 1.3        | 2.6   |
| NL   | 2.9   | 4.0        | 3.6   |
| BE   | 4.5   | 6.2        | 4.5   |
