# Calibration results (generated)

Written by `scripts/calibration-report.ts` from `src/data/generated/calibration.json`. Method in docs/model-spec.md sections 6 and 7: penalised least squares on BEV, PHEV and full-hybrid shares 2019-2025 in six markets (126 points, observation sd 1 point), 20 parameters, Nelder–Mead from 8 seeded starts, 6000 evaluations each.

## Recovery test

Shares simulated from known parameters plus 0.5-point noise, then fitted. Worst parameter miss: 0.63 prior sd (pass: under 2). Worst noise-free share miss: 0.6 points (pass: under 0.5). Worst fit against the noisy data: 1.22 points.

| Parameter          | Truth  | Recovered | Miss in prior sd |
| ------------------ | ------ | --------- | ---------------- |
| laggard threshold  | 0.800  | 0.750     | 0.63             |
| gap 1              | 0.130  | 0.123     | 0.14             |
| gap 2              | 0.090  | 0.086     | 0.08             |
| gap 3              | 0.130  | 0.122     | 0.16             |
| gap 4              | 0.200  | 0.208     | 0.15             |
| market shift DE    | 0.050  | 0.051     | 0.01             |
| market shift FR    | 0.000  | 0.006     | 0.06             |
| market shift ES    | -0.120 | -0.115    | 0.05             |
| market shift IT    | -0.100 | -0.095    | 0.05             |
| market shift NL    | 0.120  | 0.116     | 0.04             |
| market shift BE    | 0.020  | 0.026     | 0.06             |
| taste spread σ     | 0.080  | 0.077     | 0.11             |
| novelty PHEV       | 0.600  | 0.644     | 0.22             |
| novelty FHEV       | 0.200  | 0.202     | 0.02             |
| appeal BEV         | -0.120 | -0.059    | 0.61             |
| appeal PHEV        | -0.050 | -0.010    | 0.40             |
| appeal FHEV        | 0.040  | 0.051     | 0.11             |
| choice noise τ     | 0.030  | 0.030     | 0.00             |
| no-home hurdle     | 0.080  | 0.081     | 0.03             |
| adjustment speed λ | 0.450  | 0.452     | 0.01             |

## Fitted parameters

Objective 1359.8; starts: seed 1 → 1360, seed 2 → 1361, seed 3 → 1360, seed 4 → 1394, seed 5 → 1439, seed 6 → 1361, seed 7 → 1367, seed 8 → 1363.

| Parameter          | Prior | Fitted | Shift in prior sd |
| ------------------ | ----- | ------ | ----------------- |
| laggard threshold  | 0.800 | 0.863  | 0.8               |
| gap 1              | 0.130 | 0.168  | 0.8               |
| gap 2              | 0.090 | 0.103  | 0.3               |
| gap 3              | 0.130 | 0.127  | -0.1              |
| gap 4              | 0.200 | 0.231  | 0.6               |
| market shift DE    | 0.000 | 0.030  | 0.3               |
| market shift FR    | 0.000 | -0.051 | -0.5              |
| market shift ES    | 0.000 | -0.153 | -1.5              |
| market shift IT    | 0.000 | -0.182 | -1.8              |
| market shift NL    | 0.000 | 0.033  | 0.3               |
| market shift BE    | 0.000 | 0.208  | 2.1               |
| taste spread σ     | 0.080 | 0.095  | 0.5               |
| novelty PHEV       | 0.600 | 0.999  | 2.0               |
| novelty FHEV       | 0.200 | 0.001  | -2.0              |
| appeal BEV         | 0.000 | -0.128 | -1.3              |
| appeal PHEV        | 0.000 | 0.008  | 0.1               |
| appeal FHEV        | 0.000 | -0.066 | -0.7              |
| choice noise τ     | 0.030 | 0.095  | 3.3               |
| no-home hurdle     | 0.080 | 0.038  | -0.8              |
| adjustment speed λ | 0.600 | 0.150  | -2.3              |

## In-sample fit, 2019-2025 (mean absolute error, points)

| Market | MAE |
| ------ | --- |
| DE     | 2.7 |
| FR     | 2.2 |
| ES     | 1.0 |
| IT     | 1.3 |
| NL     | 3.1 |
| BE     | 4.3 |

BEV share, observed against fitted:

| Market | 2019        | 2020        | 2021        | 2022        | 2023        | 2024        | 2025        |
| ------ | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- | ----------- |
| DE     | 1.8 / 3.6   | 6.7 / 6.5   | 13.6 / 9.6  | 17.7 / 12.4 | 18.4 / 14.8 | 13.5 / 16.5 | 19.1 / 18.4 |
| FR     | 1.9 / 4.7   | 6.7 / 8.0   | 9.8 / 11.1  | 13.3 / 14.0 | 16.8 / 16.1 | 16.9 / 17.9 | 20.0 / 19.9 |
| ES     | 0.8 / 1.0   | 2.1 / 1.8   | 2.8 / 2.8   | 3.8 / 4.1   | 5.4 / 5.6   | 5.6 / 7.6   | 8.8 / 9.6   |
| IT     | 0.6 / 1.3   | 2.4 / 2.5   | 4.6 / 3.8   | 3.7 / 4.4   | 4.2 / 5.3   | 4.2 / 6.2   | 6.2 / 6.9   |
| NL     | 13.9 / 12.8 | 20.5 / 18.1 | 19.9 / 22.4 | 23.5 / 25.0 | 30.8 / 26.8 | 34.6 / 28.8 | 40.2 / 29.5 |
| BE     | 1.6 / 5.9   | 3.5 / 10.7  | 5.9 / 15.3  | 10.3 / 19.6 | 19.6 / 23.6 | 28.5 / 28.3 | 34.7 / 32.4 |

## Rolling-origin backtest (origins 2021, 2022, 2023; one and two years ahead)

Mean absolute error in points. The model is refitted on data to each origin and fed the inputs that actually happened (prices, grants, taxes); the baselines carry the last value forward or extend the last three years' trend.

|      | Model | Last value | Trend |
| ---- | ----- | ---------- | ----- |
| All  | 2.4   | 3.4        | 3.5   |
| BEV  | 3.1   | 4.8        | 3.4   |
| PHEV | 2.9   | 2.7        | 4.8   |
| FHEV | 1.3   | 2.6        | 2.4   |
| DE   | 3.4   | 3.2        | 5.9   |
| FR   | 1.7   | 3.2        | 2.7   |
| ES   | 1.3   | 2.2        | 1.9   |
| IT   | 1.0   | 1.3        | 2.6   |
| NL   | 3.0   | 4.0        | 3.6   |
| BE   | 4.3   | 6.2        | 4.5   |
