# science

Owner: Satya (@SATYA-png400)

How Paala turns a forecast into a frost probability, and how well it does against the simple rule.

## The model

```
crop + sowing date  ->  stage  ->  danger temperature θ   (backend/src/notify/frost_model.py, STAGES)
ensemble forecast   ->  tonight's minimum T̂ (mean of 51 ECMWF members), spread s
P(frost) = Φ( (θ − (a + b·T̂)) / max(σ, s) )
alert when P(frost) ≥ C / L   (cost-loss rule)
```

- **Stage → θ.** Danger temperature at screen height (2 m) by days after sowing, for mustard, potato, gram and wheat. On a clear, calm night the canopy runs about 2–4 °C colder than the 2 m sensor, so a +3 °C screen minimum during mustard flowering can already mean frost on the flowers. These are agronomic rules of thumb; the 7:30 AM farmer reports exist to tune them.
- **Thresholds.** [`thresholds.md`](thresholds.md) checks all 16 values against published sources: 3 agree, 7 roughly agree, 3 disagree (Paala is over-cautious in early growth) and 3 have no source. It proposes changes for the team.
- **Calibration a, b, σ.** The forecast's local bias (`a + b·T̂`) and typical error (`σ`), fitted by least squares on day-ahead ECMWF IFS forecasts against NOAA station minimums.
- **Ensemble spread.** On nights the 51 members disagree more than σ, the distribution widens: the model is never more confident than the ensemble.
- **One implementation.** `frost_model.py` is the code the Lambda runs every night, and `backtest.py` scores the same functions. The fitted `calibration.json` is copied next to it.

## Backtest

```
python science/backtest.py     # stdlib only; caches raw data in science/data/raw/ (git-ignored)
python science/robustness.py   # season split, week bootstrap, per station
python -m pytest -q science/tests
```

- **Reproduce:** re-run from an empty cache on 19 December 2026, every number matched. Commands, runtime and comparison: [`REPRODUCE.md`](REPRODUCE.md).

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
- **More cold nights caught.** Turning the forecast into a calibrated probability and applying the cost-loss rule catches over three times as many cold nights as thresholding the raw forecast (16 against 5 of 59), at nearly three times the economic value. This holds for all stations and both winters pooled; it does not hold in each winter or at most stations (see Robustness).
- **Wins where protection is cheap.** Paala's value beats the rule at every cost ratio from 0.05 to 0.45, where a light irrigation is cheap relative to the crop. Above 0.5 neither has much value. Paala then stays silent, while the rule keeps alerting and its value turns sharply negative (−0.37 at 0.9). The full curve is `valueCurve` in the JSON, plotted on the dashboard's Backtest page.
- **The percentages are honest.** Probabilities track reality: nights forecast at 20–30% turned cold 29% of the time (41 nights), and nights at 30–40% did so 40% of the time (15 nights) (`reliability`). Above 40% there are only 14 nights, too few to judge.

### Robustness ([`output/robustness.md`](output/robustness.md))

Paala's lead over the rule is probably real, but it is small in evidence and concentrated in a few places.

- **Week bootstrap.** Resampling whole weeks 2,000 times, Paala's value beats the rule's in 98% of them. The lead of 0.11 has a 5th–95th percentile range of 0.03 to 0.24: above zero, but wide.
- **Season split.** Calibrated on February 2024 and scored on winter 2024-25, Paala wins, 0.22 against 0.08. The other way round it loses, −0.05 against −0.03, and both do worse than never irrigating. That test has only 11 cold nights.
- **Per station.** Paala beats the rule at 3 of 21 stations (Churu, Amritsar, Hisar), ties at 16 and trails at 2 (Delhi airport, Ludhiana). Without Churu and Amritsar its value falls to 0.01, against 0.00 for the rule. At Pantnagar both missed all 14 cold nights.
- **Where the lead comes from.** At C/L = 0.3, Paala amounts to alerting below a forecast of about 4.9 °C instead of 4 °C. The gain is a better-chosen cut-off, not extra forecasting skill.

**Limits, stated plainly.**
- Two partial winters, and 59 events, 32 of them in two weeks. The confidence intervals are wide.
- The headline is scored at 4 °C, but the crop stages use 3 °C and below. There, at C/L = 0.3, Paala caught 2 of 22 nights at 3 °C and none of 12 at 2 °C. The backtest does not yet show skill at the crops' own danger temperatures.
- Station minimums are a proxy for field frost.
- The calibration is pooled across stations, which hides local differences such as Pantnagar.
- A 27% hit rate means most cold nights are still missed at C/L = 0.3. A farmer with cheaper protection (a lower C/L) gets alerted more often and misses fewer.

The obvious next predictors are night-time cloud cover and wind: radiative frost needs clear, calm nights, and both are in the ensemble API. The 7:30 AM farmer reports give field-level truth to recalibrate against.

## Credits

Reproduction, robustness checks and threshold sources: Satya ([@SATYA-png400](https://github.com/SATYA-png400)), built with Claude Code.
