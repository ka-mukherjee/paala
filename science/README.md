# science

Owner: Satya (@SATYA-png400)

Python 3.12:

- Open-Meteo ensemble client (ECMWF IFS 51 members, GFS 31)
- Crop stage from days after sowing → stage danger temperature
- Calibration: fit `a`, `b`, `σ` from Previous Runs day-ahead forecasts against NOAA GSOD station minimums
- `P(frost) = Φ((θ_stage − (a + b·T̂min)) / σ)`
- Backtest at 10–15 stations: Brier score, hit rate and false-alarm ratio, compared with a simple "forecast min < 2 °C" rule

Day-1 goal: first backtest numbers for 10–15 stations.
