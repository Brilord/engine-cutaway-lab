# Engine Cutaway Lab v3.2.0 — physics accuracy, transmission and braking upgrade

Reproduce with `npm test` (185 Node tests, 12 of them new in `tests/v320-improvements.test.js`) and the in-app **Lab → Tests → Test all models** suite. Simulated results are not laboratory measurements; the 31 generic engines keep their exact v3.1.0 warm dyno envelopes.

## 1. v3.1.0 → v3.2.0 real-vehicle comparison

All values are produced by the same live 10 ms solver (`runVehicleSuite`). Errors are `(model / reference − 1)` in percent; negative means faster/shorter than the reference.

| Comparison | Reference | v3.1.0 | v3.2.0 | v3.1 error | v3.2 error |
|---|---:|---:|---:|---:|---:|
| Elantra N 0–60 mph | 4.70 s | 4.702 s | 4.702 s | +0.0% | +0.0% |
| Elantra N ¼ mile | 13.30 s | 13.24 s | 13.24 s | −0.5% | −0.5% |
| Elantra N top speed | 250 km/h | 249.1 | 249.1 | −0.4% | −0.4% |
| Elantra N 60–0 mph | 32.00 m | 32.1 m | 32.1 m | +0.2% | +0.2% |
| Elantra N 75 mph economy | 37 mpg (related DCT) | 28.2 mpg | **30.5 mpg** | −23.8% | **−17.6%** |
| BMW M340i 0–100 km/h | 4.40 s | 4.36 s | 4.39 s | −0.9% | −0.3% |
| BMW M340i 0–60 mph (proxy) | 3.70 s | 3.87 s | 3.91 s | +4.6% | +5.7% |
| BMW M340i 0–100 mph | 9.50 s | 9.48 s | 9.52 s | −0.2% | +0.2% |
| BMW M340i ¼ mile | 12.20 s | 12.26 s | 12.29 s | +0.5% | +0.7% |
| BMW M340i 0–130 mph | 17.00 s | 16.65 s | 16.69 s | −2.1% | −1.8% |
| BMW M340i top speed | 250 km/h | 249.4 | 249.4 | −0.2% | −0.2% |
| BMW M340i 70–0 mph (proxy) | 47.85 m | 48.4 m | 47.6 m | +1.1% | −0.6% |
| **BMW M340i 100–0 mph (proxy)** | **94.49 m** | **97.7 m** | **94.6 m** | **+3.4%** | **+0.1%** |
| BMW M340i 75 mph economy | 33 mpg (related xDrive) | 30.4 mpg | **33.2 mpg** | −7.8% | **+0.6%** |
| Mustang GT 0–60 mph | 3.90 s | 3.90 s | 3.91 s | −0.1% | +0.3% |
| Mustang GT 0–30 mph | 1.60 s | 1.69 s | 1.69 s | +5.6% | +5.6% |
| Mustang GT 0–80 mph | 6.00 s | 5.88 s | 5.90 s | −2.0% | −1.7% |
| Mustang GT 0–100 mph | 8.90 s | 8.53 s | 8.56 s | −4.2% | −3.8% |
| Mustang GT ¼ mile | 12.20 s | 12.06 s | 12.07 s | −1.1% | −1.1% |
| Mustang GT top speed | 249.45 km/h | 249.0 | 249.0 | −0.2% | −0.2% |
| Mustang GT 60–0 mph | 30.18 m | 30.5 m | 30.5 m | +1.1% | +1.1% |
| Mustang GT 75 mph economy | 24 mpg (related manual coupe) | 21.5 mpg | **23.8 mpg** | −10.5% | **−0.8%** |
| Chiron 0–100 km/h | 2.40 s | 2.41 s | 2.42 s | +0.4% | +0.9% |
| **Chiron 0–200 km/h** | **6.10 s** | **5.71 s** | **6.05 s** | **−6.4%** | **−0.8%** |
| **Chiron 0–300 km/h** | **13.10 s** | **12.20 s** | **12.69 s** | **−6.9%** | **−3.1%** |
| Chiron 0–400 km/h (fit) | 32.60 s | 32.33 s | 32.31 s | −0.8% | −0.9% |
| Chiron top speed | 420 km/h | 419.1 | 419.1 | −0.2% | −0.2% |
| Chiron 100–0 km/h | 31.40 m | 31.8 m | 31.4 m | +1.2% | +0.0% |
| **Chiron 200–0 km/h** | **114.0 m** | **119.1 m** | **114.2 m** | **+4.5%** | **+0.2%** |
| **Chiron 300–0 km/h** | **247.0 m** | **251.5 m** | **245.9 m** | **+1.8%** | **−0.4%** |
| Chiron 400–0 km/h (fit) | 491.0 m | 490.0 m | 497.1 m | −0.2% | +1.2% |
| Prius LE 0–60 mph | 7.20 s | 7.23 s | 7.23 s | +0.3% | +0.3% |
| Prius LE ¼ mile | 15.50 s | 15.32 s | 15.32 s | −1.2% | −1.2% |
| Prius LE 0–100 mph (proxy) | 18.80 s | 17.62 s | 17.62 s | −6.3% | −6.3% |
| Prius LE top speed | 185.07 km/h (proxy) | 184.5 | 184.5 | −0.3% | −0.3% |
| Prius LE 60–0 mph (proxy) | 40.23 m | 40.0 m | 40.0 m | −0.6% | −0.6% |
| Prius LE 75 mph economy | 49 mpg (related trim) | 45.9 mpg | **53.8 mpg** | −6.4% | **+9.8%** |

Mean absolute 75 mph economy error over the four related-trim references falls from **12.1% to 7.2%**. The Prius now over-estimates economy because its Atkinson indicated efficiency anchor (derived from its 0.40 peak-efficiency calibration) is optimistic at part load; the Elantra reference (37 mpg, a different year's DCT test) remains conservative versus a road-load model anchored to the EPA coastdown target. These are comparisons, not validation: no per-vehicle fuel constants were fitted, only one shared physical model is used for all profiles.

### 75 mph fuel model (shared, no per-car constants)

`src/stockFuel.js` no longer uses an idle-flow power law plus a flat brake efficiency. Fuel power is

```
P_fuel = (shaft power + friction power + pumping power) / η_indicated(load)
friction FMEP [bar] = 0.55 + 0.045·Sp + 0.0015·Sp²      (Sp = mean piston speed, m/s)
pumping PMEP [bar]  = 0.50 · (1 − BMEP / rated BMEP)    (intake depression at part load)
η_i(load)           = η_i0 · (1 − 0.06·(1 − load))
```

where `η_i0` is anchored once per profile so that the rated full-load point reproduces the calibration's peak brake efficiency (only friction is present at the rated point). Displacement comes from the published bore/stroke/cylinder count. This adds the part-load pumping loss and speed-dependent friction that the earlier empirical curve did not resolve.

## 2. Ambient air temperature coupling

`cooling.js` already accepted `tune.ambientC`; v3.2.0 wires it into the rest of the model through an ideal-gas density ratio referenced to 25 °C (`ρ/ρ₂₅ = 298.15 / (273.15 + T)`):

- `combustion.js airCharge()` multiplies `densityRatio` by the ambient ratio → intake charge density, fuel flow and thermal energy change with ambient temperature for every generic engine.
- `longitudinal.js resistance()` scales aerodynamic drag (both the generic and the EPA-coastdown branches) with the same ratio; `vehicle.js` passes the tune's ambient temperature.
- At the 25 °C default every coefficient reproduces v3.1.0 exactly (asserted by regression tests and the unchanged generic dyno table below).

## 3. LPG knock margin

`combustion.js knockRisk()` now gives LPG (propane, RON ≈ 105) a fuel margin of **0.14** (ethanol blend 0.55, hydrogen 0.16, gasoline 0). LPG therefore tolerates more compression/boost before risking knock than gasoline, but less margin than ethanol.

## 4. Transmission: road-grade shift schedule

`selectGear()` / `planTransmission()` take an optional road grade (percent, ±15, from `tune.roadGrade`):

- **Uphill**: a speed-scaled throttle-equivalent bias (`gradeShiftBias`, +7 %·grade at 35 m/s) raises the shift thresholds → later upshifts and earlier kickdown.
- **Downhill with a closed throttle**: the downshift threshold is raised (engine-braking downshift) and the upshift threshold is raised further to hold the gear.
- **Hysteresis**: the shift margin grows with |grade bias| and the standard cooldown/lockout remain, so graded shifts do not hunt. Grade 0 reproduces the previous schedule exactly.

## 5. Manual (M) and Reverse (R) modes

- Selector is now **P / R / N / D / M** (bench engines allow only N). M exposes − / + paddles in the cockpit bar and in the Drive panel.
- `planTransmission()` in M consumes one queued `shiftRequest` per shift, keeps the gear otherwise, and **refuses any downshift that would exceed the redline** (`shaftRPM(speed, gear−1) > spec.maxRPM`). The existing rev limiter cuts drive torque at the rev ceiling and the solver cuts fuel above it.
- **R** engages the first-gear reduction in reverse and drives the vehicle backwards (`speed < 0`) with full traction, rolling and braking dynamics, limited to **20 km/h**. Reverse cannot be selected while rolling forward (>0.3 m/s) and D/M cannot be selected while reversing (UI guard).
- `integrateLongitudinal()` preserves its exact stop-without-reversal behaviour for forward motion and now allows negative velocity only when a reverse drive force is applied from standstill.

## 6. Torque converter model

`transmission.js converterCoupling(speedRatio)` replaces the fixed linear multiplier:

```
torqueRatio(SR) = 1 + (1.85 − 1)·(1 − SR / 0.88)^1.5   for SR < 0.88, else 1
efficiency(SR)  = SR · torqueRatio(SR)                  (≤ 1)
multiplier      = lock + (1 − lock)·torqueRatio(SR)
efficiency      = lock + (1 − lock)·efficiency(SR)
```

Slip heat is `pump power × (1 − efficiency)` (bounded by available engine work) and raises transmission-fluid temperature. The duplicated multiplier in `vehicle.js` was removed; vehicles use the coupling state from `transmission.js`. Clutch/DCT profiles keep multiplier = efficiency = 1. Re-fitting the BMW/Mustang launch calibration was not needed (0–60 within 0.3% / 5.7% of their comparison values).

## 7. Brakes: ABS proxy, fade hysteresis and aerodynamic downforce

- `traction.js absBrakeForce()`: when the requested brake force exceeds the tire-grip limit (`road.mu × normal load`), ABS modulates to the grip limit with a small loss (4% of the excess) and a slip index of 0.12–0.32; with ABS off the wheel locks at a lower sliding coefficient (22% of the excess, slip 0.35–1.0). `tune.abs` toggles ABS in the Road & Traction panel.
- `advanceBrakeFade()`: fade builds quickly (τ = 5 s) above 320 °C, **holds** while the discs are between 250–320 °C and only recovers slowly (τ = 30 s) below 250 °C.
- **Aerodynamic downforce** (`0.5·ρ·A_df·v²`) adds tire normal load for traction and braking (`calibration.downforceArea`: M340i 1.05 m², Chiron 1.0 m²; other profiles 0 because their published brake fixtures are single-speed).
- Chiron calibration refit to its published 0–100/200/300/400 acceleration and 100/200/300/400 braking series: `grip 1.22 → 1.30`, `shiftSeconds 0.09 → 0.18`, `shiftTransfer 0.65 → 0.0` (full torque interruption during a dual-clutch shift), `highSpeedCrr 0.058 → 0.050`, `airBrakeLiftArea 0.7 → 0.85`, `brakePowerLimitKW 1300 → 1200`. These are the same kind of fit parameters as v3.1.0 (launch RPM, shift time, grip, brake μ, rollout); no per-vehicle branch exists in the solver.

## 8. Hybrid step de-duplication

`simulation.js stepOnce()` previously called `tunedOutput()` three times and `hybridPower()` up to three times per hybrid step. v3.2.0:

- evaluates the engine capability once (`tunedOutput` with an uncapped shaft term) and applies the generator shaft load with `shaftLimitedOutput()` after the single authoritative bus settlement;
- queries only `hybridMotorAvailableKW()` before the vehicle step (motor capability without battery accounting);
- calls `hybridPower()` once per step for the settled SOC/generator/battery/motor values.

A regression test replays the v3.1.0 double-call sequence next to the new step for three hybrid profiles over 3.2 s of traction and braking: SOC, RPM, motor/engine power, crank output, speed, distance and fuel flow agree to tighter than 1e-6.

## 9. Generic engines

All 31 generic engines keep identical warm dyno results (peak kW/Nm, efficiency) in v3.2.0 — the LPG knock margin does not reduce the `lpg4` full-load envelope at its default calibration.

## 10. Test coverage (v3.2.0 additions)

`tests/v320-improvements.test.js` (12 tests):

1. ambient temperature → density ratio, drag and fuel flow (25 °C exact identity);
2. LPG knock margin ordering and value;
3. grade-biased shifting (uphill hold, downhill engine-braking downshift, live climb);
4. manual mode (hold, queued shifts, over-rev refusal, rev-limiter fuel cut, stationary shift);
5. reverse mode (negative motion, 20 km/h limit, braking to rest);
6. torque converter torque ratio/efficiency, slip heat, clutch identity;
7. ABS proxy, wet-surface ABS vs locked stop, fade hysteresis;
8. downforce contribution to braking force;
9. 75 mph economy improvement ranges;
10. Chiron acceleration/braking error bounds and BMW 100–0 mph;
11. hybrid single-settlement equivalence to the v3.1 double-call sequence;
12. pre-traction motor capability equals settled `motorAvailableKW`.

Limitations unchanged from v3.1.0: all models are reduced-order educational approximations, no real-device test was run, the browser smoke suite runs in CI (headless Chromium), and Chiron aero/brake constants remain fit targets rather than measured brake maps.
