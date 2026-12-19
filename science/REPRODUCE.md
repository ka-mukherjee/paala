# Reproducing the backtest

**Verdict: reproduced exactly.** On 19 December 2026 the backtest was run again from an empty cache, with all data downloaded afresh from NOAA and Open-Meteo. Every number in `backtest.json` and `calibration.json` matched the committed files. Only the `generatedAt` timestamps differed.

## How it was run

```
git clone https://github.com/ka-mukherjee/paala.git paala
cd paala
git switch -c satya-science origin/readme-demo      # at commit eb9f172
python -m venv .venv
.venv/Scripts/python -m pip install pytest          # macOS/Linux: .venv/bin/python
.venv/Scripts/python -m pytest -q science/tests     # 9 passed
.venv/Scripts/python science/backtest.py
git diff                                            # compare with the committed results
git restore backend dashboard science/output        # the script rewrites these files
```

| | |
|---|---|
| Python | 3.14.11 (the backtest uses only the standard library) |
| Operating system | Windows 11 Home Single Language, 10.0.26300 |
| First run, with downloads | 4 min 13 s (other small downloads shared the connection) |
| Second run, from the cache | 56 s |
| Download size (`science/data/raw/`) | 13.2 MB in 92 files |

The second run is not fully offline. A station without a NOAA file for some year is asked for again each time, because "not found" replies are not cached.

## Committed against reproduced

| Quantity | Committed | Reproduced |
|---|---|---|
| Stations | 21 | 21 |
| Pairs (station-nights) | 2,377 | 2,377 |
| Cold nights (≤ 4 °C) | 59 | 59 |
| Calibration `a` / `b` / `sigma` | 0.338 / 0.944 / 1.765 | 0.338 / 0.944 / 1.765 |
| Hit rate: Paala / rule | 0.271 / 0.085 | 0.271 / 0.085 |
| False-alarm ratio: Paala / rule | 0.448 / 0.375 | 0.448 / 0.375 |
| Brier score: Paala / rule | 0.019 / 0.024 | 0.019 / 0.024 |
| Value at C/L 0.3: Paala / rule | 0.177 / 0.063 | 0.177 / 0.063 |
| Brier skill vs climatology | 0.199 | 0.199 |
| Value curve (19 cost ratios, both models) | see `valueCurve` | identical at all 19 |

"Rule" means alerting when the raw forecast minimum is below 4 °C. The comparison was a line-by-line `git diff`, so it also covers the per-threshold table, the reliability bins and every station's counts.

Reproducing the numbers shows that the code and data give the published result. It does not show that the result would hold in another winter. [`output/robustness.md`](output/robustness.md) looks at that.
