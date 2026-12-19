# Backtest: 2024-02-04 to 2025-02-28 (Dec-Feb nights), leave-one-week-out cross-validation

21 NOAA GSOD plains stations (below 400 m) across north-west and central India; 2377 station-nights, 59 with a minimum at or below 4.0 °C (base rate 2%). Forecast: ecmwf_ifs025, day-ahead (Open-Meteo previous_day1).

Shipped calibration: observed = 0.338 + 0.944 × forecast, σ = 1.765 °C. Raw forecast bias +0.23 °C; mean absolute error 1.39 → 1.39 °C (out of sample).

| At C/L = 0.3 | Paala | Forecast min < 4.0 °C |
|---|---|---|
| Frost nights caught (hit rate) | 27% | 8% |
| Alerts that were false alarms | 45% | 38% |
| Alerts sent | 29 | 8 |
| Brier score (lower is better) | 0.019 | 0.024 |
| Economic value (1 = perfect) | 0.177 | 0.063 |

Brier skill vs climatology: 0.199.

## By danger temperature (C/L = 0.3)

| θ | Frost nights | Paala hit / false-alarm / value | Rule hit / false-alarm / value |
|---|---|---|---|
| 0.0 °C | 0 | n/a / n/a / 0.0 | n/a / n/a / 0.0 |
| 1.0 °C | 2 | 0% / n/a / 0.0 | 0% / n/a / 0.0 |
| 2.0 °C | 12 | 0% / n/a / 0.0 | 0% / n/a / 0.0 |
| 3.0 °C | 22 | 9% / 60% / 0.032 | 0% / n/a / 0.0 |
| 4.0 °C | 59 | 27% / 45% / 0.177 | 8% / 38% / 0.063 |
