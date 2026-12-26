# Changelog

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
