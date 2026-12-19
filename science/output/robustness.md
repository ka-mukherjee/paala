# Robustness of the backtest

- **Is the lead luck?** Redrawing whole weeks at random 2,000 times, Paala's economic value beats the simple rule's in 98% of them; the lead is 0.025 to 0.238 in the middle 90%, a range above zero but a wide one, so the direction is better supported than the size.
- **Does it hold in a winter it never saw?** Calibrated on the other season only, on 2024-25 (48 cold nights) Paala beats the rule (0.223 against 0.083); on 2023-24 (11 cold nights) Paala does worse than the rule (-0.052 against -0.026), and both do worse than never irrigating.
- **Is it true everywhere?** Paala beats the rule at 3 of 21 stations, ties at 16 and trails at 2. Without Churu and Amritsar, its value is 0.009 against 0.000, so **two stations carry the headline**.
- **How much evidence is there?** 59 cold nights, of which 32 fell in just two weeks: enough to say Paala looks better than the rule, not to say by how much.

All numbers: event = station minimum ≤ 4.0 °C, C/L = 0.3, the same 2377 station-nights as [`backtest.md`](backtest.md). "Rule" = alert when the raw forecast minimum is below 4.0 °C. Reproduce with `python science/robustness.py`.

**What the lead consists of.** The calibration is one line with one error size for all stations, so at C/L = 0.3 Paala amounts to alerting when the forecast is below about 4.9 °C instead of 4.0 °C. Its gain over the rule is choosing that cut-off from forecast error and cost, not seeing cold nights the forecast missed.

## 1. Season split (out of time)

The calibration is fitted on one winter and scored on the other, which it never saw. Winter 2023-24 is February 2024 only, because the forecast archive starts there.

| Fitted on → scored on | Model | Pairs | Cold nights | Hits | Misses | False alarms | Hit rate | False-alarm ratio | Brier | Value |
|---|---|---|---|---|---|---|---|---|---|---|
| 2023-24 → 2024-25 | Paala | 1835 | 48 | 12 | 36 | 3 | 25% | 20% | 0.0194 | 0.223 |
| 2023-24 → 2024-25 | Rule | 1835 | 48 | 4 | 44 | 0 | 8% | 0% | 0.0240 | 0.083 |
| 2024-25 → 2023-24 | Paala | 542 | 11 | 2 | 9 | 6 | 18% | 75% | 0.0201 | -0.052 |
| 2024-25 → 2023-24 | Rule | 542 | 11 | 1 | 10 | 3 | 9% | 75% | 0.0240 | -0.026 |

Calibrations: 2023-24: observed = 0.819 + 0.923 × forecast, σ = 1.871 °C (542 pairs); 2024-25: observed = 0.248 + 0.945 × forecast, σ = 1.725 °C (1835 pairs).

## 2. Week bootstrap

2,000 resamples of 17 whole weeks (all stations together, with replacement, seed 2026), on the leave-one-week-out probabilities. Whole weeks, because neighbouring nights and stations share the same cold spell. The calibration is not refitted in each resample, so its own small uncertainty is left out.

| Quantity | Backtest | 5th percentile | Median | 95th percentile |
|---|---|---|---|---|
| Value: Paala − rule | 0.114 | 0.025 | 0.111 | 0.238 |
| Hit rate: Paala − rule | 0.186 | 0.077 | 0.185 | 0.326 |
| Brier skill vs climatology | 0.199 | 0.047 | 0.190 | 0.286 |

Paala's value beats the rule's in 97.8% of resamples and ties in 0.2%.

## 3. Per station

"Net gain" is what Paala saves compared with the rule, in units of one lost crop: an alert costs 0.3, a missed cold night costs 1. Value needs at least one cold night, so it is n/a elsewhere.

| Station | Pairs | Cold nights | Hits: Paala / rule | False alarms: Paala / rule | Value: Paala / rule | Net gain | Paala… |
|---|---|---|---|---|---|---|---|
| Churu | 115 | 14 | 5 / 1 | 1 / 0 | 0.327 / 0.071 | +2.5 | beats |
| Amritsar | 115 | 14 | 9 / 4 | 8 / 3 | 0.398 / 0.194 | +2.0 | beats |
| Pantnagar | 112 | 14 | 0 / 0 | 0 / 0 | 0.000 / 0.000 | +0.0 | ties |
| Hisar | 115 | 13 | 2 / 0 | 0 / 0 | 0.154 / 0.000 | +1.4 | beats |
| Ambala | 115 | 1 | 0 / 0 | 0 / 0 | 0.000 / 0.000 | +0.0 | ties |
| Bikaner | 115 | 1 | 0 / 0 | 0 / 0 | 0.000 / 0.000 | +0.0 | ties |
| Ganganagar | 115 | 1 | 0 / 0 | 0 / 0 | 0.000 / 0.000 | +0.0 | ties |
| Patiala | 115 | 1 | 0 / 0 | 0 / 0 | 0.000 / 0.000 | +0.0 | ties |
| Bareilly | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Chandigarh(Iafb) | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Deesa | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Gwalior | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Jaipur | 116 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Jhansi | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Jodhpur | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Khajuraho | 110 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Kota | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Meerut | 112 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Safdarjung | 115 | 0 | 0 / 0 | 0 / 0 | n/a / n/a | +0.0 | ties |
| Indira Gandhi Intl | 115 | 0 | 0 / 0 | 2 / 0 | n/a / n/a | -0.6 | trails |
| Ludhiana | 87 | 0 | 0 / 0 | 2 / 0 | n/a / n/a | -0.6 | trails |

**Does one station drive the headline?**

| Stations scored | Cold nights | Value: Paala | Value: rule |
|---|---|---|---|
| All | 59 | 0.177 | 0.063 |
| Without Churu | 45 | 0.130 | 0.060 |
| Without Churu and Amritsar | 31 | 0.009 | 0.000 |
