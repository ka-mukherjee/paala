# Where the crop danger temperatures stand against published sources

**Overall verdict.** Of the 16 crop-stage values in `STAGES` ([`frost_model.py`](../backend/src/notify/frost_model.py)), 3 agree with the sources, 7 roughly agree, 3 disagree, and 3 have no source. All three disagreements are early vegetative stages where Paala's value is *warmer* than the sources, so Paala is over-cautious there. For the sensitive stages (flowering, pods, heading) Paala sits at or slightly above the warm end of the published range.

Two limits matter when reading this:

- **No Indian source with a stage-by-stage table was found.** ICAR, IMD and state-university pages describe frost damage and give a few field observations, but not a danger temperature per stage. The numbers come mostly from an FAO handbook and from North American and Australian sources, on other varieties.
- **Nothing here was measured in the fields Paala serves.** "Agrees" means "consistent with published figures", not "validated".

## Air or plant temperature

Paala's values are for air at 2 m, as a weather station measures it. Most published figures are critical temperatures for the plant or crop canopy, which is colder on a clear, calm night. Measured gaps:

- Canopy air at 0 °C is about the same as 2 °C in a weather screen at 1.2 m ([S9](https://pmc.ncbi.nlm.nih.gov/articles/PMC9031182/), [S10](https://pmc.ncbi.nlm.nih.gov/articles/PMC8417324/)); a 2025 review gives 2.2 °C ([S11](https://pmc.ncbi.nlm.nih.gov/articles/PMC12370724/)).
- Screen readings are "typically several degrees" higher than the canopy during radiation frosts ([S8](https://pmc.ncbi.nlm.nih.gov/articles/PMC4463805/)).

**Conversion used:** screen equivalent = plant temperature + 2 to 4 °C, the same 2–4 °C that Paala assumes. The sources above support the 2 °C end best, and a smaller gap would make Paala's values look more cautious. Example: −2 to −3 °C for the plant becomes −1 to +2 °C on the screen.

**Verdicts:** *agrees* = well inside the converted range; *roughly agrees* = at its edge or within about 1 °C of it; *disagrees* = further away, or contradicted by field evidence; *no source found* = no number for that stage.

## Mustard

| Stage | From day | Paala's value | What the sources say | Source(s) | Air or plant temperature? | Verdict |
|---|---|---|---|---|---|---|
| vegetative | 0 | 0 °C | White mustard at germination: −4 to −6 °C (screen −4 to 0). Some Indian mustard seedlings, after hardening, tolerated −5.5 °C. At Hisar, crops still vegetative escaped four nights with minimums of −2.0 to −3.5 °C. | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S2](https://www.gcirc.org/fileadmin/documents/Proceedings/IRCWuhan2007vol2/398-400.pdf), [S3](https://www.cambridge.org/core/journals/journal-of-agricultural-science/article/screening-technique-for-frost-resistance-in-brassica-oil-seeds/1E3CBCE2CFBD25BD33A2906DEA86BEBC) | S1: basis not stated, read as plant. S3: freezing test. S2: reported minimum, read as air | **disagrees** (Paala is warmer) |
| flowering | 35 | 3 °C | White mustard: −2 to −3 °C. Mustard and canola flowers and young pods affected at −2 to −3 °C (screen −1 to +2). | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S4](https://www.saskatchewan.ca/business/agriculture-natural-resources-and-industry/agribusiness-farmers-and-ranchers/sask-ag-now/crops/fall-frost-on-crops) | Not stated, read as plant | **roughly agrees** (1 °C warmer) |
| pod filling | 75 | 2 °C | White mustard fruiting: −3 to −4 °C. Seeds with 50–60% moisture severely damaged at −3 °C (screen −2 to +2 overall). At Hisar, minimums of −2.0 to −3.5 °C killed 4–78% of the seeds, depending on variety; plants are most susceptible 30–35 days after flowering starts. | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S4](https://www.saskatchewan.ca/business/agriculture-natural-resources-and-industry/agribusiness-farmers-and-ranchers/sask-ag-now/crops/fall-frost-on-crops), [S2](https://www.gcirc.org/fileadmin/documents/Proceedings/IRCWuhan2007vol2/398-400.pdf) | S1, S4: not stated, read as plant. S2: reported minimum, read as air | **roughly agrees** (warm edge) |
| maturity | 110 | −1 °C | Riper seed is safer: at 35% moisture it may escape damage. No danger temperature for a mature crop. | [S4](https://www.saskatchewan.ca/business/agriculture-natural-resources-and-industry/agribusiness-farmers-and-ranchers/sask-ag-now/crops/fall-frost-on-crops) | – | **no source found** for the value |

## Potato

| Stage | From day | Paala's value | What the sources say | Source(s) | Air or plant temperature? | Verdict |
|---|---|---|---|---|---|---|
| emergence | 0 | 2 °C | −2 to −3 °C at germination (screen −1 to +2). | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm) | Not stated, read as plant | **roughly agrees** (warm edge) |
| tuber bulking | 25 | 3 °C | −1 to −2 °C at flowering (screen 0 to +3). Punjab study, citing earlier work: severe leaf damage below 0 °C; under 1 °C for more than 4–5 hours can destroy half the foliage in a night. Frost at 50–60 days costs 30–40% of yield. | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S5](https://epubs.icar.org.in/index.php/PotatoJ/article/download/129404/49484/543559) | S1: not stated, read as plant. S5: not stated | **roughly agrees** (warm edge) |
| maturity | 85 | 2 °C | −1 to −2 °C at fruiting (screen 0 to +3). Frost at 80–90 days costs 10–15%, less than earlier. | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S5](https://epubs.icar.org.in/index.php/PotatoJ/article/download/129404/49484/543559) | Not stated, read as plant | **agrees** |

## Gram (chickpea)

| Stage | From day | Paala's value | What the sources say | Source(s) | Air or plant temperature? | Verdict |
|---|---|---|---|---|---|---|
| vegetative | 0 | 0 °C | After emergence chickpea generally survives to −8 °C, some lines to −12 °C (survival, not freedom from damage). In 12 Australian trials, frosts before flowering did not go with lower yields. | [S6](https://www.frontiersin.org/articles/10.3389/fpls.2019.01759/full), [S7](https://pmc.ncbi.nlm.nih.gov/articles/PMC9534811/) | S6: not stated. S7: air, daily minimum ≤ 0 °C | **disagrees** (Paala is warmer) |
| flowering | 50 | 3 °C | No chickpea-specific danger temperature. Peas and lentils: −2 to −3 °C; pulse flowers affected at −2 to −3 °C (screen −1 to +2). Each frost after flowering (minimum ≤ 0 °C) went with 5% less chickpea yield. | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S4](https://www.saskatchewan.ca/business/agriculture-natural-resources-and-industry/agribusiness-farmers-and-ranchers/sask-ag-now/crops/fall-frost-on-crops), [S7](https://pmc.ncbi.nlm.nih.gov/articles/PMC9534811/) | S1, S4: not stated, read as plant. S7: air | **roughly agrees** (1 °C warmer; from related crops) |
| podding | 90 | 2 °C | Peas −3 to −4 °C, lentils −2 to −4 °C; pulses at podding damaged at −3 to −4 °C (screen −2 to +2). | [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S4](https://www.saskatchewan.ca/business/agriculture-natural-resources-and-industry/agribusiness-farmers-and-ranchers/sask-ag-now/crops/fall-frost-on-crops) | Not stated, read as plant | **roughly agrees** (warm edge; from related crops) |
| maturity | 120 | −1 °C | – | – | – | **no source found** |

Gram flowers also drop in cold well above freezing: below about 15 °C ([S6](https://www.frontiersin.org/articles/10.3389/fpls.2019.01759/full)). That is chilling, not frost, and a light irrigation for one night does not address it. Paala does not model it.

## Wheat

| Stage | From day | Paala's value | What the sources say | Source(s) | Air or plant temperature? | Verdict |
|---|---|---|---|---|---|---|
| tillering | 0 | −2 °C | 12 °F (−11 °C) for two hours, slight to moderate yield effect. Spring wheat at germination: −9 to −10 °C. One review does list harm at 0 °C or below, but for cold lasting more than five days. | [S12](https://www.pubs.ext.vt.edu/SPES/spes-840-spring-freeze-in-virginia-wheat.html), [S1](https://www.fao.org/4/y7223e/y7223e0a.htm), [S13](https://pmc.ncbi.nlm.nih.gov/articles/PMC8299469/) | Not stated | **disagrees** (Paala is much warmer) |
| jointing | 45 | 0 °C | 24 °F (−4.4 °C) for two hours, moderate to severe (screen −2.4 to −0.4). A review lists harm at jointing and booting from 0 to −2 °C over 24–60 hours. | [S12](https://www.pubs.ext.vt.edu/SPES/spes-840-spring-freeze-in-virginia-wheat.html), [S13](https://pmc.ncbi.nlm.nih.gov/articles/PMC8299469/) | S12: not stated, read as plant. S13: field or chamber minimum | **roughly agrees** |
| heading | 75 | 2 °C | 30 °F (−1.1 °C) for two hours, severe (screen +0.9 to +2.9). Two Australian field studies count a screen reading of 2 °C or less as a frost. A third uses 0 °C on the screen and says even that may overstate mild frosts. | [S12](https://www.pubs.ext.vt.edu/SPES/spes-840-spring-freeze-in-virginia-wheat.html), [S9](https://pmc.ncbi.nlm.nih.gov/articles/PMC9031182/), [S10](https://pmc.ncbi.nlm.nih.gov/articles/PMC8417324/), [S8](https://pmc.ncbi.nlm.nih.gov/articles/PMC4463805/) | S12: not stated, read as plant. S8–S10: screen air | **agrees** |
| grain filling | 100 | 1 °C | 28 °F (−2.2 °C) for two hours at milk and dough (screen −0.2 to +1.8). Spring wheat fruiting: −2 to −4 °C. | [S12](https://www.pubs.ext.vt.edu/SPES/spes-840-spring-freeze-in-virginia-wheat.html), [S1](https://www.fao.org/4/y7223e/y7223e0a.htm) | Not stated, read as plant | **agrees** |
| maturity | 130 | −2 °C | Cereals at hard dough are damaged less. No number. | [S4](https://www.saskatchewan.ca/business/agriculture-natural-resources-and-industry/agribusiness-farmers-and-ranchers/sask-ag-now/crops/fall-frost-on-crops) | – | **no source found** for the value |

The wheat sources are for winter or Australian wheat. In a Haryana news report on minimums below 2 °C, a former Indian agricultural research scientist says the chill helps wheat tillering, while mustard and vegetables are at risk ([S14](https://www.tribuneindia.com/news/haryana/frost-threatens-crops-as-state-faces-severe-cold-wave-conditions/amp)).

## Proposed changes

For the team to decide. `frost_model.py` has not been changed.

1. **Mustard pod filling should be at least as sensitive as flowering.** Paala has flowering at 3 °C and pod filling at 2 °C. The Hisar study [S2](https://www.gcirc.org/fileadmin/documents/Proceedings/IRCWuhan2007vol2/398-400.pdf) puts the most sensitive time 30–35 days after flowering starts, which in its 39–50-day varieties is about day 70–85, the start of Paala's pod-filling stage. Suggestion: use the same value for both. Whether that is 2 °C or 3 °C depends on how cautious the team wants to be; the published range tops out near 2 °C.
2. **Lower the vegetative values for mustard and gram**, from 0 °C to about −2 °C. Both crops came through colder nights at this stage. This would avoid paying for irrigation that isn't needed. Young gram has the stronger support for an even lower value.
3. **Wheat tillering could go lower than −2 °C**, but nights that cold are rare on the plains, so it would change few alerts.
4. **Keep the rest.** The values without a source (maturity of mustard, gram and wheat) should be described as assumptions.

The 7:30 AM farmer reports are the way to settle these for local varieties.

## The 4 °C used in the backtest

This is not a crop danger temperature. It is IMD's cold-wave threshold for plains stations: an actual minimum of 4 °C or less ([S15](https://internal.imd.gov.in/section/nhac/dynamic/faq.pdf), confirmed). The national guidelines place chilling injury between 2 and 0 °C, and freezing injury below freezing point ([S16](https://ndma.gov.in/sites/default/files/PDF/Guidelines/Guidelines-on-Cold-Wave-and-Frost.pdf)).

## Sources

Each was opened and the statement found in it.

- **S1** FAO, *Frost protection: fundamentals, practice, and economics*, vol. 1, ch. 4, Table 4.5 (after Ventskevich, 1958). <https://www.fao.org/4/y7223e/y7223e0a.htm>
- **S2** Singh et al. (CCS Haryana Agricultural University, Hisar, and the National Research Centre on Rapeseed-Mustard, Bharatpur), *Frost resistance in Indian mustard: screening of genotypes*, 2007. <https://www.gcirc.org/fileadmin/documents/Proceedings/IRCWuhan2007vol2/398-400.pdf>
- **S3** *Screening technique for frost resistance in Brassica oil seeds*, Journal of Agricultural Science (abstract only). <https://www.cambridge.org/core/journals/journal-of-agricultural-science/article/screening-technique-for-frost-resistance-in-brassica-oil-seeds/1E3CBCE2CFBD25BD33A2906DEA86BEBC>
- **S4** Government of Saskatchewan, *Fall Frost on Crops: Factors and Symptoms*. <https://www.saskatchewan.ca/business/agriculture-natural-resources-and-industry/agribusiness-farmers-and-ranchers/sask-ag-now/crops/fall-frost-on-crops>
- **S5** Singh and Sandhu, *Effect of climate variability on potato yield under different agroclimatic zones of Punjab*, Potato Journal 49(2): 159–166, 2022. <https://epubs.icar.org.in/index.php/PotatoJ/article/download/129404/49484/543559>
- **S6** Rani et al., *Developing Climate-Resilient Chickpea Involving Physiological and Molecular Approaches With a Focus on Temperature and Drought Stresses*, Frontiers in Plant Science, 2020. <https://www.frontiersin.org/articles/10.3389/fpls.2019.01759/full>
- **S7** *Relationships of frequencies of extreme low temperatures with grain yield of some Australian commercial chickpea cultivars*. <https://pmc.ncbi.nlm.nih.gov/articles/PMC9534811/>
- **S8** *Frost trends and their estimated impact on yield in the Australian wheatbelt*, 2015. <https://pmc.ncbi.nlm.nih.gov/articles/PMC4463805/>
- **S9** *Estimating Effects of Radiation Frost on Wheat Using a Field-Based Frost Control Treatment to Stop Freezing Damage*. <https://pmc.ncbi.nlm.nih.gov/articles/PMC9031182/>
- **S10** *A Multi-Environment Trial Analysis of Frost Susceptibility in Wheat and Barley Under Australian Frost-Prone Field Conditions*. <https://pmc.ncbi.nlm.nih.gov/articles/PMC8417324/>
- **S11** *Challenges in modelling the impact of frost and heat stress on the yield of cool-season annual grain crops*. <https://pmc.ncbi.nlm.nih.gov/articles/PMC12370724/>
- **S12** Virginia Cooperative Extension, *Spring Freeze in Virginia Wheat* (SPES-840), Table 1. <https://www.pubs.ext.vt.edu/SPES/spes-840-spring-freeze-in-virginia-wheat.html>
- **S13** Hassan et al., *Cold Stress in Wheat: Plant Acclimation Responses and Management Strategies*, Frontiers in Plant Science, 2021, Table 2. <https://pmc.ncbi.nlm.nih.gov/articles/PMC8299469/>
- **S14** The Tribune, *Frost threatens crops as state faces severe cold wave conditions*. <https://www.tribuneindia.com/news/haryana/frost-threatens-crops-as-state-faces-severe-cold-wave-conditions/amp>
- **S15** India Meteorological Department, cold wave FAQ. <https://internal.imd.gov.in/section/nhac/dynamic/faq.pdf>
- **S16** National Disaster Management Authority, *National Guidelines for Preparation of Action Plan – Prevention and Management of Cold Wave and Frost*. <https://ndma.gov.in/sites/default/files/PDF/Guidelines/Guidelines-on-Cold-Wave-and-Frost.pdf>
