# Engine Cutaway Lab v2.10 — full powertrain accuracy audit
Reproduce with `npm test` and Lab → Tests → Test all models. The 10 ms solver was used for all 36 configurations (31 generic engines and five vehicle-specific ones). Stock car tests use 75 kg added load, dry pavement, no gradient, warm engine and each car's standard launch procedure. These are simulated results, not laboratory measurements. Rated torque/power, acceleration fit points, speed limit settings and brake fit points are not independent validation.

## Vehicle performance
| Vehicle | Published / modeled limit (km/h) | Simulated steady limit | Primary acceleration target / model | Quarter-mile reference / model | Trap speed reference / model (km/h) |
|---|---:|---:|---|---:|---:|
| 2025 Elantra N DCT | 250 (related market) | 249.15 | 0–60 mph: 4.70 / 4.70 s | 13.30 / 13.24 s | 171.72 / 170.37 |
| 2025 BMW M340i xDrive EU | 250 | 249.36 | 0–100 km/h: 4.40 / 4.36 s | 12.20 / 12.26 s* | 180.25 / 179.82* |
| 2024 Mustang GT auto convertible Performance | 249.45 | 248.96 | 0–60 mph: 3.90 / 3.90 s | 12.20 / 12.06 s | 187.97 / 191.17 |
| Bugatti Chiron standard | 420 (Top Speed) | 419.13 | 0–100 km/h: 2.40 / 2.41 s | — | — |
| 2024 Prius LE FWD | 185.07* | 184.48 | 0–60 mph: 7.20 / 7.23 s | 15.50 / 15.32 s* | 147.58 / 150.66* |

*Related year, market or trim; not exact variant data. Quarter-mile trap uses the average speed over the last 66 ft. MotorTrend and Car and Driver comparisons use the reported one-foot rollout. BMW and Prius primary manufacturer tests use standing-start timing.

Additional Chiron braking: 200–0 km/h 119.1 vs 114 m; 300–0 251.5 vs 247 m; 400–0 490.0 vs 491 m (fit). The latter now uses a calibrated effective high-speed friction power envelope and air-brake normal load; it is not a measured brake torque, tire map or factory control algorithm. Chiron 0–200/300 km/h remain 6.4% and 6.9% faster than published. 0–400 is a fit (32.3 vs 32.6 s). BMW related-trim 100–0 mph braking is 97.7 vs 94.5 m.

Elantra road load now uses EPA 2025 DCT certification target A=42.718 lbf, B=0.04262 lbf/mph, C=0.020538 lbf/mph² at 3625 lb equivalent test weight. The A term scales with mass. The B and C terms combine mechanical and aerodynamic losses: effective CdA is not a wind-tunnel CdA. The coastdown polynomial is extrapolated above its normal certification range. Source: [EPA certification application](https://www3.epa.gov/otaq/datafiles/FOI_SHYXV02.0CG8_APP_INI_R01.PDF#page=63). Other road-load parameters and all loaded tire radii remain estimates where measured data is unavailable.

Steady 75 mph fuel economy (US mpg, model / related-test reference): Elantra 28.2 / 37; BMW 30.4 / 33; Mustang 21.5 / 24; Prius 45.9 / 49. These comparisons are intentionally **not** fitted, and are not certification cycle figures. Fuel maps and exact-trim road loads need more data. Prius uses reduced-order electric assist with speed-dependent battery power; it does not simulate detailed planetary kinematics. BMW 48V motor assistance isn't separate. See in-app links for primary and related-trim sources.

## Generic engine operating model
All 31 engine configurations now specify default induction/boost, representative idle RPM, VE shape and gross efficiency, with engine-specific diesel boost response and rated speed. Friction uses mean piston speed/FMEP and cycle frequency. Generic engines are not identified as particular production engines; the following warm full-load outputs are plausible bounds, not independent OEM validation. The series-hybrid shaft numbers are limited by generator sizing, not rated combined wheel output.

| Generic model | Simulated crank kW | Peak Nm |
|---|---:|---:|
| Single cylinder (single) | 19.0 | 24 |
| Inline twin (i2) | 54.5 | 70 |
| Inline three (i3) | 53.2 | 98 |
| Inline four (i4) | 118.2 | 206 |
| Inline five (i5) | 140.3 | 249 |
| Inline six (i6) | 191.1 | 307 |
| V6 (v6) | 237.1 | 390 |
| V8 crossplane (v8c) | 375.4 | 656 |
| Hybrid inline four (hybrid) | 46.7 | 180 |
| Compact hybrid inline three (hybrid_i3) | 33.3 | 114 |
| Long-range hybrid inline four (hybrid_i4_25) | 77.8 | 248 |
| V6 range extender (hybrid_v6) | 111.1 | 287 |
| Diesel hybrid inline four (hybrid_diesel) | 61.1 | 322 |
| V8 performance range extender (hybrid_v8) | 161.1 | 373 |
| Truck diesel hybrid I6 (hybrid_truck) | 138.9 | 1166 |
| Inline four diesel (diesel4) | 116.1 | 366 |
| Inline six diesel (diesel6) | 238.8 | 1090 |
| Inline four ethanol (ethanol4) | 138.4 | 224 |
| Inline four LPG (lpg4) | 107.8 | 195 |
| Boxer four (boxer4) | 137.8 | 207 |
| Boxer six (boxer6) | 350.1 | 446 |
| V10 (v10) | 441.6 | 566 |
| V12 (v12) | 574.4 | 733 |
| W16 (w16) | 974.0 | 1666 |
| Twin-rotor Wankel (rotary) | 170.6 | 206 |
| Two-stroke single (two250) | 33.4 | 35 |
| Truck diesel I6 (truck13) | 426.3 | 2707 |
| Marine diesel I6 (marine100) | 2026.8 | 24322 |
| Radial nine (radial9) | 530.2 | 2214 |
| Hydrogen I4 (hydrogen4) | 88.6 | 158 |
| V8 flat-plane (v8f) | 423.2 | 545 |

Representative scale references (not exact matches): Yamaha 689 cc MT-07 published 54 kW (generic two-cylinder here has different firing geometry); Volvo 13-liter truck families span hundreds of kW and thousands of Nm; Wärtsilä 6L26 marine engines are approximately 2 MW class. Generic truck presets use an assumed 90 km/h fleet governor, not a universal legal or physical speed limit. Stationary marine and air-cooled radial aircraft engines cannot drive the virtual road vehicle. Marine cooling uses a liquid-to-seawater heat exchanger independent of road speed, and radial cooling models fin airflow and oil heat rejection (no water radiator). These are lumped heat-balance models, not OEM thermal networks.

## Automated checks
- 170 Node regression tests (all 36 complete solver scenarios plus architecture, vehicle, dyno, energy/thermal and gearbox tests).
- 500/500 in-app standard system checks; all generic dyno envelopes passed.
- Per-model comparison errors displayed alongside system pass/fail. A passing system check is not a claim of numerical accuracy against real-world observations.
