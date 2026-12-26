# Changelog

## v3.3.0 — physics-driven procedural engine sound
- New pure synthesis model `src/audioModel.js` (firing/cycle frequency, per-bank firing-order pulse trains, periodic-wave harmonics, tone profiles, state parameters, blow-off trigger, gain curve).
- Rewritten `src/audio.js`: per-bank PeriodicWave exhaust oscillators (stereo), half-order rumble, combustion noise bed, diesel clatter, two-stroke/rotary ring, knock band, turbo spool whistle, blow-off/wastegate flutter bursts, fuel-cut pops, hybrid/EV inverter whine; tanh drive + compressor/limiter; bounded transient voices; gesture-only AudioContext.
- `useEngineLab.js` feeds full physics state (manifold, knock, fuel cut, boost/turbo shaft, motor/regen power) to the audio model and keeps limiter/overrun pops audible.
- Preferences dialog notes the procedural synthesis; header/version 3.3.0.
- Tests: `tests/audio-model.test.js` (8 new, 193 total). Docs: `docs/audio-engine-v330.md`.

## v3.2.0 — physics accuracy, gearbox and braking upgrade
- Ambient air temperature drives intake charge density and aerodynamic drag (25 °C reference identity preserved).
- LPG anti-knock margin (0.14) in the knock-risk index.
- Physical part-load BSFC fuel model for stock vehicles (FMEP friction, pumping loss, load-dependent indicated efficiency): 75 mph economy mean |error| 12.1% → 7.2%.
- Chiron high-speed acceleration and braking refit + aerodynamic downforce model: 0–200 −6.4% → −0.8%, 0–300 −6.9% → −3.1%, 200–0 +4.5% → +0.2%, 300–0 +1.8% → −0.4%, BMW 100–0 mph +3.4% → +0.1%.
- Road-grade-aware automatic shifting with hysteresis (uphill hold, downhill engine-braking downshift).
- P/R/N/D/M selector, manual − / + paddles, over-rev downshift refusal, rev limiter; reverse dynamics limited to 20 km/h.
- Torque converter speed-ratio torque multiplication, efficiency loss and slip heat.
- ABS slip proxy tied to tire grip (toggleable), brake fade hysteresis (250/320 °C), aerodynamic downforce normal load.
- Series-hybrid step de-duplicated (single tunedOutput/hybridPower settlement per step) with equivalence regression test.
- 185 Node tests (12 new), updated smoke suite, docs/physics-validation-v320.md before/after comparison.

## v3.1.0 — quick powertrain switching
- Highlighted Switch engine button, one-tap engine/vehicle categories, filters and search across 36 powertrains, recent models.

## v3.0.0 — cockpit workbench
- Five workspaces (Drive, Engineering, Dyno, Testing, Systems), Garage, analog gauges, 3D component inspection, comparative dyno graphs.

Earlier versions: see README.md and docs/.
