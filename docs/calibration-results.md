# Calibration results (generated)

Written by `scripts/calibration-report.ts` from `src/data/generated/calibration.json`. Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2025 in six markets (126 points, observation sd 1 point), 20 parameters, Nelder–Mead from 8 seeded starts, 6000 evaluations each.

## Recovery test

Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: 0.72 prior sd (pass: under 2). Worst noise-free share miss: 0.6 points (pass: under 0.5). Worst fit against the noisy data: 1.22 points.

| Parameter          | Truth  | Recovered | Miss in prior sd |
| ------------------ | ------ | --------- | ---------------- |
| laggard threshold  | 0.800  | 0.742     | 0.72             |
| gap 1              | 0.130  | 0.124     | 0.11             |
| gap 2              | 0.090  | 0.092     | 0.05             |
| gap 3              | 0.130  | 0.134     | 0.08             |
| gap 4              | 0.200  | 0.208     | 0.15             |
| market shift DE    | 0.050  | 0.053     | 0.03             |
| market shift FR    | 0.000  | 0.005     | 0.05             |
| market shift ES    | -0.120 | -0.121    | 0.01             |
| market shift IT    | -0.100 | -0.100    | 0.00             |
| market shift NL    | 0.120  | 0.125     | 0.05             |
| market shift BE    | 0.020  | 0.029     | 0.09             |
| taste spread σ     | 0.080  | 0.074     | 0.21             |
| novelty PHEV       | 0.600  | 0.609     | 0.04             |
| novelty FHEV       | 0.200  | 0.190     | 0.10             |
| appeal BEV         | -0.120 | -0.065    | 0.55             |
| appeal PHEV        | -0.050 | -0.013    | 0.37             |
| appeal FHEV        | 0.040  | 0.049     | 0.09             |
| choice noise τ     | 0.030  | 0.030     | 0.01             |
| no-home hurdle     | 0.080  | 0.078     | 0.04             |
| adjustment speed λ | 0.450  | 0.453     | 0.01             |
| pull-forward φ     | 0.200  | 0.211     | 0.11             |

## Fitted parameters

Objective 1236.3; starts: seed 1 → 1236, seed 2 → 1238, seed 3 → 1260, seed 4 → 1288, seed 5 → 1690, seed 6 → 1249, seed 7 → 1244, seed 8 → 1258.

| Parameter          | Prior | Fitted | Shift in prior sd |
| ------------------ | ----- | ------ | ----------------- |
| laggard threshold  | 0.800 | 0.729  | -0.9              |
| gap 1              | 0.130 | 0.206  | 1.5               |
| gap 2              | 0.090 | 0.053  | -0.7              |
| gap 3              | 0.130 | 0.108  | -0.4              |
| gap 4              | 0.200 | 0.178  | -0.4              |
| market shift DE    | 0.000 | -0.060 | -0.6              |
| market shift FR    | 0.000 | -0.039 | -0.4              |
| market shift ES    | 0.000 | -0.130 | -1.3              |
| market shift IT    | 0.000 | -0.136 | -1.4              |
| market shift NL    | 0.000 | 0.017  | 0.2               |
| market shift BE    | 0.000 | 0.206  | 2.1               |
| taste spread σ     | 0.080 | 0.089  | 0.3               |
| novelty PHEV       | 0.600 | 1.000  | 2.0               |
| novelty FHEV       | 0.200 | 0.001  | -2.0              |
| appeal BEV         | 0.000 | 0.006  | 0.1               |
| appeal PHEV        | 0.000 | 0.152  | 1.5               |
| appeal FHEV        | 0.000 | -0.047 | -0.5              |
| choice noise τ     | 0.030 | 0.076  | 2.3               |
| no-home hurdle     | 0.080 | 0.003  | -1.5              |
| adjustment speed λ | 0.600 | 0.143  | -2.3              |
| pull-forward φ     | 0.150 | 0.136  | -0.1              |

## In-sample fit, 2019-2025 (mean absolute error, points)

| Market | MAE |
| ------ | --- |
| DE     | 1.8 |
| FR     | 2.2 |
| ES     | 0.9 |
| IT     | 1.1 |
| NL     | 3.3 |
| BE     | 4.1 |

BEV share, observed against fitted:

| Market | 2019        | 2020        | 2021        | 2022        | 2023        | 2024        | 2025        |
| ------ | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| DE     | 1.8 / 3.3   | 6.7 / 7.1   | 13.6 / 11.8 | 17.7 / 16.5 | 18.4 / 19.1 | 13.5 / 17.2 | 19.1 / 18.8 |
| FR     | 1.9 / 4.6   | 6.7 / 7.8   | 9.8 / 11.2  | 13.3 / 14.6 | 16.8 / 15.7 | 16.9 / 18.0 | 20.0 / 20.2 |
| ES     | 0.8 / 0.7   | 2.1 / 1.2   | 2.8 / 2.1   | 3.8 / 3.1   | 5.4 / 4.6   | 5.6 / 6.5   | 8.8 / 8.5   |
| IT     | 0.6 / 1.1   | 2.4 / 2.2   | 4.6 / 3.4   | 3.7 / 3.8   | 4.2 / 4.6   | 4.2 / 5.5   | 6.2 / 6.3   |
| NL     | 13.9 / 12.5 | 20.5 / 17.6 | 19.9 / 21.7 | 23.5 / 24.1 | 30.8 / 25.8 | 34.6 / 28.9 | 40.2 / 27.1 |
| BE     | 1.6 / 5.7   | 3.5 / 10.4  | 5.9 / 15.1  | 10.3 / 19.4 | 19.6 / 23.6 | 28.5 / 28.5 | 34.7 / 32.3 |

## Rolling-origin backtest (origins 2021, 2022, 2023; one and two years ahead)

Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.

|      | Model | Last value | Trend |
| ---- | ----- | ---------- | ----- |
| All  | 2.5   | 3.4        | 3.5   |
| BEV  | 3.6   | 4.8        | 3.4   |
| PHEV | 2.8   | 2.7        | 4.8   |
| FHEV | 1.2   | 2.6        | 2.4   |
| DE   | 2.4   | 3.2        | 5.9   |
| FR   | 2.3   | 3.2        | 2.7   |
| ES   | 1.7   | 2.2        | 1.9   |
| IT   | 1.4   | 1.3        | 2.6   |
| NL   | 2.2   | 4.0        | 3.6   |
| BE   | 5.3   | 6.2        | 4.5   |
