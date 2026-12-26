# Changelog

## v3.5.0 — two new real cars, side-by-side comparison, exhaust tuning and fuel-model recheck
- **New stock vehicles** (7 total, 38 configurations): **2022 Porsche 911 GT3 PDK (992)** — 4.0 L boxer6, 9,000 rpm, 375 kW/470 Nm, 7-speed PDK, 0–100 km/h 3.4 s, 318 km/h; **2022 Genesis G70 3.3T AWD** — 3.3 L twin-turbo V6, 365 hp/376 lb-ft, 8-speed automatic, 0–60 mph 4.5 s. Both cite public sources (Porsche technical data, Car and Driver tests, Genesis/CarSpecs ratios) and join every physics validation loop plus new targeted tests in `tests/v350-improvements.test.js`.
- **Overlay comparison** (`src/compare.js`, `src/CompareDialog.jsx`): compare any two of the 38 powertrains — overlaid power (kW) and torque (Nm) curves, peak output, acceleration (0–100 km/h / 0–60 mph from the live solver), top speed and 75 mph fuel economy with a B − A column. Opens from the desktop header **Compare** button or the Simple phone quick bar; full KO/EN text; generic engines show "no road model".
- **Exhaust tuning** (`audioModel.js`): pure `exhaustTuning()` with Stock/Sport/Track presets plus Pop & bang intensity and Exhaust ↔ mechanical balance sliders in Workspace settings; default values are exact identity with the v3.3.0 sound. Persisted in `localStorage` (`engine-lab-exhaust-tuning`).
- **75 mph fuel-model recheck** (physics-based, no per-car mpg fudge): part-load indicated-efficiency loss now scales with compression ratio `(CR/10)^3`. Prius +9.8% → +4.5%, M340i +0.8% → +0.5%, Mustang −0.8% → −4.1% (trade-off), Elantra N −17.5% → −17.1% (documented as a theoretical ceiling: even zero part-load loss caps this model near 33 mpg against a 37 mpg related-year reference). Mean |error| 7.21% → 6.53% — see `docs/validation-v350.md`.
- **UI details**: placeholder art for the two added vehicles in the Garage; 6-button Simple phone quick bar (Start · Sound · language · Compare · Pro · Pause); comparison dialog fits 320×480 and landscape.
- **Tests**: 221 Node tests (18 new: 4 exhaust tuning in `tests/audio-model.test.js`, 8 in `tests/v350-improvements.test.js`, updated counts) and Playwright smoke (desktop + Pixel 7 + 320×480 + landscape + offline) now open the comparison dialog, switch presets/sliders and verify saved tuning.
- Docs: `docs/validation-v350.md`; header/version 3.5.0 (V3.5).

## v3.4.0 — simple/pro UI, Korean toggle and a calmer cockpit
- **Simple and Pro modes**: the app now opens in Simple mode — a single large 3D stage, a compact digital speed/RPM/power strip on phones, the pedals, P/R/N/D/M, sound and one-tap quick toggles. Pro mode brings back the five workspaces, mode rail and inspector panel. The choice persists in `localStorage` (`engine-lab-ui-mode`).
- **Korean / English toggle**: one-tap `한`/`EN` switch in the header (desktop and Pro phones) or the quick bar (Simple phones), stored in `localStorage` (`engine-lab-ui-lang`); first visit follows the browser language (`ko*` → Korean, otherwise English). Headers, pedals, gauges, workspaces, picker, settings, install and main panels are translated.
- **Plain-language help**: dotted-underline glossary terms (`Term`) explain BSFC, manifold, AFR, knock, brake fade, torque converter, misfire, BMEP, fuel cut, boost, torque and rev limit; a glossary section lives in Engineering.
- **Status badges**: five colour-coded badges (normal / caution / danger) for temperature, knock, fuel cut, brake fade and boost replace the plain warning list; tap a badge for its meaning. Driven by pure `statusBadges()`.
- **Quick guide**: a dismissible four-line Quick start card (re-openable from the header `?` button or settings).
- **Touch and mobile layout**: Simple phones use a full-width 5-position gear row, larger brake/accelerator pedals and a 5-button quick bar (Start · Sound · language · Pro · Pause); Pro phones widen the gear selector; the status strip scrolls instead of widening the stage; 320×480 and landscape layouts verified.
- **Quick actions**: Sound on/off, Reset view (home), Switch engine, language and Simple/Pro toggles are one tap away.
- **Tests**: `tests/ui-ux.test.js` (10 new, 203 total) covers preferences, dictionary parity, interpolation, glossary and badge thresholds/sanitisation; Playwright smoke now checks Simple/Pro, Korean labels, sound, guide, badges, header fit and 320×480 / landscape / offline.
- Docs: `docs/ui-ux-v340.md`; header/version 3.4.0 (V3.4).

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
