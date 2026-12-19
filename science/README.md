# science

Owner: Satya (@SATYA-png400)

How Paala turns a forecast into a frost probability, and the evidence that it beats the simple rule.

## The model

```
crop + sowing date  ->  stage  ->  danger temperature θ   (backend/src/notify/frost_model.py, STAGES)
ensemble forecast   ->  tonight's minimum T̂ (mean of 51 ECMWF members), spread s
P(frost) = Φ( (θ − (a + b·T̂)) / max(σ, s) )
alert when P(frost) ≥ C / L   (cost-loss rule)
```

- **Stage → θ.** Danger temperature at screen height (2 m) by days after sowing, for mustard, potato, gram and wheat. On a clear, calm night the canopy runs 2–4 °C colder than the 2 m sensor, so a +3 °C screen minimum during mustard flowering already means frost on the flowers. These are agronomic rules of thumb; the 7:30 AM farmer reports exist to tune them.
- **Calibration a, b, σ.** The forecast's local bias (`a + b·T̂`) and typical error (`σ`), fitted by least squares on day-ahead ECMWF IFS forecasts against NOAA station minimums.
- **Ensemble spread.** On nights the 51 members disagree more than σ, the distribution widens: the model is never more confident than the ensemble.
- **One implementation.** `frost_model.py` is the code the Lambda runs every night, and `backtest.py` scores the same functions. The fitted `calibration.json` is copied next to it.

## Backtest

```
python science/backtest.py     # stdlib only; caches raw data in science/data/raw/ (git-ignored)
python -m pytest -q science/tests
```

- **Truth:** NOAA GSOD daily station minimums, from the Registry of Open Data on AWS.
- **Forecast:** ECMWF IFS 0.25°, the run from one day earlier (Open-Meteo Previous Runs), minimum over the same UTC day as GSOD.
- **Stations:** 21 plains stations below 400 m in north-west and central India. The first run included Himalayan hill stations, whose valley climate the 0.25° grid can't resolve; they don't represent farm plains, so they're excluded.
- **Window:** Open-Meteo's ECMWF archive starts in February 2024, and the GSOD copy on AWS ends on 24 August 2025. That leaves the Dec–Feb nights of February 2024 and winter 2024-25: 2,377 station-nights.
- **Out of sample:** leave-one-week-out cross-validation. Each week, across all stations together, is scored by a calibration fitted on the other weeks, so no night is judged by a model that saw it.
- **Event:** station minimum at or below 4 °C, the India Meteorological Department's cold-wave threshold for the plains. Stations sit in towns and open fields run colder, so a 4 °C town minimum is a ground-frost night in the fields. We first scored at 2 °C, but only 12 of 2,377 station-nights got there, too few to score. Every threshold is in the table below.

### Results ([`output/backtest.md`](output/backtest.md), [`output/backtest.json`](output/backtest.json))

| At C/L = 0.3 | Paala | Raw forecast min < 4 °C |
|---|---|---|
| Cold nights caught (hit rate) | **27%** | 8% |
| Alerts that were false alarms | 45% | 38% |
| Brier score (lower is better) | **0.019** | 0.024 |
| Economic value (1 = perfect, 0 = no better than always/never protecting) | **0.18** | 0.06 |

Brier skill vs climatology: **0.20**. Shipped calibration: observed = 0.34 + 0.94 × forecast, σ = 1.77 °C.

**What this means.**
- **More cold nights caught.** Turning the forecast into a calibrated probability and applying the cost-loss rule catches over three times as many cold nights as thresholding the raw forecast, at nearly three times the economic value.
- **Wins where protection is cheap.** Paala's value beats the rule at every cost ratio from 0.05 to 0.45, where a light irrigation is cheap relative to the crop. Above 0.5 neither has much value. Paala then stays silent, while the rule keeps alerting and its value turns sharply negative (−0.37 at 0.9). The full curve is `valueCurve` in the JSON, plotted on the dashboard's Backtest page.
- **The percentages are honest.** Probabilities track reality: nights forecast at 20–30% saw frost 29% of the time, and nights at 30–40% saw it 40% of the time (`reliability`).

**Limits, stated plainly.**
- Two partial winters, and 59 events. The confidence intervals are wide.
- Station minimums are a proxy for field frost.
- The calibration is pooled across stations.
- A 27% hit rate means most cold nights are still missed at C/L = 0.3. A farmer with cheaper protection (a lower C/L) gets alerted more often and misses fewer.

The obvious next predictors are night-time cloud cover and wind: radiative frost needs clear, calm nights, and both are in the ensemble API. The 7:30 AM farmer reports give field-level truth to recalibrate against.
