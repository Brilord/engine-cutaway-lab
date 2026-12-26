# Engine Cutaway Lab v3.4.0 — simple UI, Korean toggle and clearer feedback

v3.4.0 makes the simulator approachable on first open without removing anything from v3.2.0 physics or v3.3.0 procedural sound.

## Simple mode (default) and Pro mode

| | Simple (default) | Pro |
|---|---|---|
| Layout | one full-width 3D stage | mode rail + stage + resizable workspace panel |
| Workspaces | hidden | Drive / Engineering / Dyno / Testing / Systems |
| Phones | compact digital strip (gear · speed · RPM · hp), full-width P/R/N/D/M row, tall pedals, 5-button quick bar | existing compact cockpit with a wider gear selector and 7-button navigation |
| Quick toggles | Sound · language · Pro mode · Reset view · Switch engine | same toggles in the header |

- Switch any time with the **Pro mode / Simple mode** button (header on desktop and Pro phones, bottom quick bar on Simple phones). The selection is saved in `localStorage` (`engine-lab-ui-mode`) and restored on the next visit.
- The quick-start guide appears once inside the 3D view and can be dismissed with ×; re-open it with the header **?** button (desktop) or **Quick tips** in settings.
- Nothing was removed: Pro mode exposes every v3.2/v3.3 control, gauge, graph and test.

## Korean ↔ English

- Tap `한` (English UI) or `EN` (Korean UI) in the header or quick bar. `localStorage` key: `engine-lab-ui-lang`.
- First visit: `navigator.language` beginning with `ko` starts in Korean, otherwise English — so existing English smoke tests and English browsers stay in English.
- Translated: header, quick toggles, pedals, gear selector, drive readouts, instrument labels, stage hints, workspace names/subtitles, engine spec, cooling, traction, combustion, monitor, bench tabs and main buttons, dyno buttons, testing, picker dialog, settings dialog, install dialog and the recovery screen.
- `translate(lang,key,params)` falls back to English and then to the key; a unit test enforces identical key sets in both dictionaries.

## Plain-language explanations

Dotted-underline `Term` labels (tap/focus or hover) explain:

| Term | One-line explanation (English) |
|---|---|
| BSFC | grams of fuel per kWh of useful work — lower is more efficient |
| Manifold pressure | absolute intake pressure; boost pushes it above 1 bar |
| AFR | air-to-fuel ratio; ≈14.7:1 is chemically ideal for gasoline |
| Knock | fuel ignites early by itself; heat, lean mixture and boost raise risk |
| Brake fade | overheated brakes lose grip — the pedal feels the same but stopping gets longer |
| Torque converter | fluid coupling that multiplies torque at low speed and slips until lock-up |
| Misfire | a cylinder fails to burn its charge |
| BMEP | average push per cycle expressed as a pressure |
| Fuel cut | the ECU briefly stops injection at the rev limit or on overrun |
| Boost | extra intake pressure from a turbo/supercharger |
| Torque | turning force at the crankshaft (Nm) |
| Rev limit | maximum safe engine speed; the limiter cuts fuel above it |

A **Plain-language glossary** section in Engineering lists all terms with their explanations.

## Status badges

Five badges in the cluster foot replace the old warning text:

| Badge | Normal | Caution | Danger |
|---|---|---|---|
| Temp (coolant, or metal on air-cooled engines) | below 110 °C (180 °C air) | 110–125 °C (180–205 °C air) | ≥125 °C (≥205 °C air) or thermal shutdown |
| Knock | < 55 % risk | 55–80 % | ≥ 80 % (N/A for diesel/rotary) |
| Fuel | flowing | fuel cut active (rev limiter / overrun) | — |
| Brakes | fade < 25 % | 25–60 % | ≥ 60 % |
| Boost | idle | spooling ≥ 30 % of limit | ≥ 85 % of limit |

Each badge has a severity colour, a 2 px level bar, and opens a plain-language popover when tapped. Logic is the pure function `statusBadges(state)` in `src/uiPrefs.js`.

## Phone layout (Simple mode)

- The workspace panel is not rendered, so the 3D view gets the full column: 497 px tall on a Pixel 7 (v3.3: ~345 px), 153 px on 320×480 (v3.3: ~95 px before dismissing nothing — the old header, stage header, analog clusters and two-row bar now collapse into: 42 px header, a single-line stage header, the 3D view, a 46 px digital strip and the badge foot).
- Cockpit bar is three comfortable rows: full-width P/R/N/D/M (40 px tall, ≥ 54 px wide at 320 px), brake + accelerator side by side (52 px tall; − / + paddles appear in M mode), and Start · Sound · language · Pro mode · Pause.
- In Pro mode on phones the previous compact cockpit is kept, with the gear selector widened (≈22 px per key at 320 px, ≈29 px on a Pixel 7 — small screens are meant for Simple mode).
- Landscape: the quick buttons sit in the right-hand console column; the gear row stays full-width.
- A single constrained grid column (`.workbench.engineApp{grid-template-columns:minmax(0,1fr)}`) makes the badge strip scroll horizontally instead of widening the page.

## Verification

- `npm test` — **203/203** Node tests (10 new in `tests/ui-ux.test.js`): preference defaults/sanitising/persistence, en/ko key parity, interpolation and fallbacks, glossary coverage, quick tips, badge ids/severities/thresholds (liquid/air cooling, knock, fuel cut, brake fade, boost) and non-finite telemetry.
- `npm run build` — production bundle plus single-file `dist/downloads/Engine-Lab-Full.html` (V3.4 embedded).
- `node scripts/smoke.mjs` (Playwright Chromium) — desktop 1366×900 (Simple → Pro, Korean toggle, sound on/off, guide show/hide, badge popover, picker, vehicles, dyno, thermal, benchmarks, download), Pixel 7 portrait, 320×480, 915×412 landscape (header fit, 12-button Simple and 14-button Pro cockpits, Korean labels, workspace panels) and the offline single-file build.
- Not verified: physical devices, native APK/EXE installation and audible sound quality (headless CI has no audio output device).

## Files

- New: `src/uiPrefs.js`, `src/UiContext.jsx`, `src/UiWidgets.jsx`, `tests/ui-ux.test.js`, `docs/ui-ux-v340.md`.
- Changed: `src/Workbench.jsx`, `src/EngineStage.jsx`, `src/DriveControls.jsx`, `src/EngineControls.jsx`, `src/Monitor.jsx`, `src/BenchPanel.jsx`, `src/CoolingPanel.jsx`, `src/CombustionPanel.jsx`, `src/RealismDrivePanel.jsx`, `src/ComponentInspector.jsx`, `src/PhysicsTestsPanel.jsx`, `src/VehicleProfilePanel.jsx`, `src/TransmissionPanel.jsx`, `src/Showroom.jsx`, `src/InstallControl.jsx`, `src/AppRecovery.jsx`, `src/main.jsx`, `src/workbench.css`, `scripts/smoke.mjs`, `package.json`, `CHANGELOG.md`, `README.md`, `docs/architecture.md`.
