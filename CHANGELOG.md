# Changelog

## v3.8.0 — Instrument cluster style collection (8 live styles)
- **Eight cluster styles** (`src/InstrumentCluster.jsx`, all fed by the same live telemetry): **Classic Analog** (original twin dials preserved), **Digital Bar** (S2000-style 28-segment RPM arc + monospace speed/gear), **F1 Shift-Light** (15-LED green→amber→red strip that flashes at the limiter + huge italic gear + Δ 0–100 + bars), **Sport GT** (Porsche-style central tach flanked by a compact speed dial and boost/oil/temp ring dials), **JDM Retro Amber** (amber backlit 90s dials with redline glow and tick mini-meters), **Cyber Neon Arc** (glowing cyan RPM + magenta speed arcs with a digital centre), **Minimal Clean** (thin EV-style ring with large light numbers), **Track Telemetry** (dual concentric rings, power/0–100/trip tiles, boost/oil/temp bars and throttle/brake load bars).
- **Easy switching**: a compact **cluster pill** in the cluster footer (gauge icon + current style) opens a visual picker sheet with 8 miniature SVG swatches and one-line descriptions; its **⇄** half cycles to the next style in one tap. The choice persists in `localStorage` (`engine-lab-cluster-style`) and survives reload.
- **Mobile Simple kept live**: instead of hiding the cluster on phones, every style has its own **compact view** (42–52 px tall) — Pixel 7 3D stage stays 602 px and 320×480 stays 180 px — while Pro shows the full style layout at reduced sizes. Short-landscape track gets a single-row layout so the 3D stage does not collapse.
- **Shared test IDs & i18n**: `analog-rpm`, `vehicle-speed`, `vehicle-gear` and `cluster-gear` are present and accurate in all 8 styles; every style name, short chip label, description and gauge label is in KO and EN.
- **Tests**: 245 Node tests (5 new in `tests/v380-improvements.test.js` covering catalogue, validation/persistence/cycling, shift-light/bar/ring/arc/gear math, source-level coverage of all 8 styles and pickers, version bump), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone (picker, swatches, cycling, reload persistence, compact phone views, Pro layouts, offline switching). Version 3.8.0 / subtitle V3.8; details in `docs/cluster-styles-v380.md`.

## v3.7.0 — UI/UX research and focus simplification (quiet status, Lab sheet, 3 core controls)
- **Research first**: measured the v3.6.0 first screen (desktop 30 buttons / 6 badges / 80 text nodes / 400 px 3D; Pixel 7 27 buttons / 207 px bottom bar; 320×480 24 buttons / 192 px bar / 109 px 3D) and documented every duplicated control, jargon label and journey tap count in `docs/ui-ux-research-v370.md`.
- **Slim HUD**: header is brand + one **⋯ More** menu (Pro/Simple mode, Quick guide, Language, Workspace settings, Install/download, version). Duplicate header/bottom/settings toggles for Sound, language, mode, Compare and Switch engine are gone. Header 56→48 px desktop, 46→40 px phone.
- **Three core controls at the thumb**: bottom **engine chip** (tap → picker which now opens on the 7 stock vehicles; **⇄** switches to the next vehicle in one tap) · **Start** (now also starts engine sound unless the user muted it) + Sound mute + Brake/Accelerator pedals · **Lab** sheet with **Cutaway · Compare · Drag race · Faults** tabs (remembers last tab). Phones use a compact **gear chip (D ⌄)** with a 44 px popover; every phone bar button is ≥44 px; bottom bar 207→123 px (Pixel 7) and 192→123 px (320×480).
- **Quiet status**: `statusSummary()` folds the five status badges into one `● All normal` chip (tap for all five readings with values); warn/danger badges and an actively boosting badge surface clearly when they matter. The diagnostics chip is hidden while healthy, appears in warn/danger colour when a fault is active and opens Lab → Faults. The unlabelled `L/h · %` metric is Pro-only.
- **Simple cutaway & parts**: Simple desktop cluster drops the mini meters and data-page switch (dials 204→150 px), stage tools/legend/fuel metric are Pro-only, and tapping a part in 3D in Simple opens a **Component sheet** (name, plain-language description, live values, part chips) instead of a dead-end tag. Cutaway playback, pause, 15° step, explode, orbit, reset camera and housing opacity are reachable in Simple via Lab → Cutaway.
- **Dialogs as bottom sheets on phones** (Lab, Component, More, settings, Install); `CompareDialog` and `FaultDialog` became `ComparePanel` / `FaultPanel` rendered inside the Lab sheet.
- **Preserved**: all physics, 7 vehicles / 38 configurations, procedural audio and exhaust tuning, comparison, drag race, fault/diagnostics, Pro mode (all sliders, dyno, tests, systems, part tag → Engineering, inline Fault section), KO/EN, offline standalone.
- **Numbers (same harness)**: desktop Simple 30→16 buttons, 80→51 text nodes, 3D 400→511 px; Pixel 7 Simple 27→10 buttons, 207→123 px bar, 3D 525→602 px; 320×480 Simple 24→10 buttons, 109→180 px 3D.
- **Tests**: 240 Node tests (10 new in `tests/v370-improvements.test.js`), rebuilt Playwright smoke (desktop, Pixel 7, 320×480, landscape, offline) covering quiet status, Lab tabs, part sheet, 1-tap engine switch, More menu, auto-sound on ignition, gear popover and Korean. Version 3.7.0 / header V3.7.

## v3.6.0 — fault & diagnostics mode and 0→100 km/h / 400 m drag race battle
- **Fault & diagnostics mode** (`src/faults.js`, pure model): three user-injected faults with 0–100 % intensity, all **off (0) by default** so existing physics and validation numbers are bit-identical. **Misfire** (average torque −34 %, ±24 % torque pulsation, ±3.5 % RPM flutter, irregular low-frequency exhaust pops, 3D vibration), **Boost leak** (turbo/supercharger reach only `1 − 0.82·i` of commanded boost; inactive with a notice on naturally aspirated engines), **Overheat / cooling fault** (heat rejection reduced by 85 % at full intensity, knock-risk bonus when hot, **limp mode** limiting torque up to 62 % between 112–124 °C coolant / 180–200 °C metal). The live solver (`simulation.js`, `turbo.js`, `cooling.js`, `combustion.js`) and audio model (`audioModel.js`, `audio.js`) consume the faults; `diagnoseFaults()` reports active faults, symptom, cause, estimated output loss % and limp state.
- **Fault UI**: a diagnostics badge in the instrument-cluster footer (distinct from the five status badges) opens a Fault & diagnostics dialog — Simple mode gets On/Off toggles, Pro mode gets 0–100 % sliders; the Pro Drive workspace also shows an inline Fault & diagnostics section. KO/EN strings and glossary terms (`boostleak`, `limp`).
- **0→100 km/h & 400 m (¼ mile) drag race battle** (`src/drag.js`, `src/DragRace.jsx`): runs the same 100 Hz longitudinal/transmission/traction solver from a standing start for the seven stock vehicles. Solves 0–100 km/h, 0–60 mph, 400 m time, trap speed (last 20.1 m average), peak speed and 50 ms telemetry. New **Compare | Drag race** tab inside the Compare dialog: pick A/B vehicles, watch a 3-2-1-GO countdown, two live lanes with progress bar and speedometer, finish, winner badge, Δs and Δ km/h, full metrics table and Race again. Generic bench engines are not selectable and show a notice.
- **Tests & docs**: `tests/v360-improvements.test.js` (9 new, **230 total**), Playwright smoke extended (desktop full drag race, fault dialog, Pro sliders, Korean labels, 320×480 / Pixel 7 / landscape fit, offline standalone), `docs/fault-drag-v360.md`; version 3.6.0 / header V3.6.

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
