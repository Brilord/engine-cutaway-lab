# Engine Cutaway Lab

A mobile-first React + Three.js interactive four-stroke engine simulator, inspired by transparent mechanical cutaway educational videos. Original procedural 3D geometry, no external vehicle photographs or proprietary models.

## Run locally

Requires Node.js 20 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. `npm test` checks firing intervals, four-stroke phases, slider-crank geometry and V8 crank layout. `npm run build` outputs `dist/` for static hosting; `npm run preview` serves the build. GitHub Actions runs tests and build on pushes and pull requests. Vercel can import this repository with the Vite preset, build command `npm run build`, output directory `dist`.

## Features

- Single, inline 2/3/4/5/6, even-fire V6, crossplane and flat-plane V8.
- Transparent cylinder housing, rotating crankshaft/flywheel, articulated connecting rods, piston rings, valve movement and colored combustion chambers.
- 600–9000 RPM, pulse frequency, firing order, tachometer, slow motion, pause and 15-degree stepping.
- Orbit and zoom, individual piston close-up, up to 100× slow motion, exploded housing, adjustable opacity, live four-stroke visualization.
- Stereo procedural exhaust pulse synthesis using Web Audio; opt in via Sound off button. Slow motion affects visuals only. Sound muted while paused.
- Responsive design and capped renderer pixel ratio for mobile devices.

## Model limitations

This is an educational kinematic visualization rather than manufacturer CAD or a combustion/thermodynamic solver. Crank throw, connecting rod and piston travel follow the slider-crank equation. All modeled engines are four-stroke and even-fire globally; V8 bank timings differ. Some crankshaft details (including V6 split pins), valve timing, clearances, casing and audio are simplified. Audio is synthesized, not a recording of a real engine. At high RPM real-time animation can alias; use slow motion for inspection. WebGL is needed for the 3D view. The dependency lockfile is included as of v2.5.

The engine visualizer is the sole application. Driving, clutch, road and gearbox modules were removed in v1.3.0; earlier releases remain in Git history.

## Hybrid and ignition (v1.4)

Choose Hybrid inline four for an illustrative series-hybrid engine bench: the crank drives a generator, which supplies a separate electric motor and a 1.5 kWh battery. Auto mode starts the engine for high demand or low SOC and stops it with sufficient charge and light demand; EV mode uses battery energy only; Charge mode runs the engine to generate electricity. Ignition starts with cranking, then ramps to target RPM; switching off coasts down. Animation pause freezes the bench; ignition is independent of pause. Energy flows are simplified, no regenerative braking or vehicle dynamics. The motor/generator geometry is illustrative, not a proprietary hybrid architecture. Mobile taskbar provides quick ignition, pause, engine selection, RPM, camera and cycle access; eco mode lowers render resolution and frame rate.

## Accelerator (v1.5)

Start ignition and hold the accelerator pedal to rev; drag vertically or use the momentary slider for partial throttle. Release to return to 800 RPM idle. The RPM slider sets the rev ceiling (up to 9000, or 6500 for hybrid). The bottom mobile taskbar includes an always-accessible accelerator; Space also revs when focus is outside interactive controls. Pedal releases on cancellation, loss of focus, pause and ignition changes. In hybrid mode accelerator input temporarily increases motor demand above the base electrical demand slider; Auto may start the engine at high demand and stop it again at low demand, while EV remains electric. RPM response is an illustrative bounded ramp and not a manufacturer-calibrated throttle model.

Visual playback defaults to real-time (1×). Optional slow-motion modes remain in View settings; at high RPM individual rotations may appear aliased due to display refresh rate.

## Installable app (v1.6)

Open the website on Android Chrome or Windows Chrome/Edge and tap Install; the browser menu can also install the standalone PWA. A generated service worker precaches the production HTML, JavaScript, CSS and icons; after first load and worker activation it can run offline. Native Android debug APK and Windows x64 portable EXE builds use Capacitor and Electron respectively, via the Android and Windows packages GitHub Actions workflow. Successful builds are published to GitHub Releases; the APK uses a debug signing key and Windows is unsigned, so OS warnings are possible. No app-store distribution or release signing is configured. The mobile cockpit uses dynamic viewport height, an always-accessible taskbar and compact control drawers. Small or accessibility-scaled viewports may scroll within a settings drawer, but the main page stays fixed. Real-time playback remains the default.

## Engine presets and fuel lab (v1.7)

14 illustrative configurations include gasoline singles, twins, inline 3–6, V6 and V8, series hybrid, inline four and heavy-duty inline six diesel, E100 ethanol and propane LPG. Displacement is computed from bore × stroke × cylinder count; compression ratios and RPM limits are representative design parameters, not manufacturer specifications. 3D engine geometry remains normalized for visualization; diesel shows a simplified injector and combustion plume. Fuel flow is estimated from displacement, four-stroke intake volume, RPM, sea-level air density, throttle-dependent filling and fuel-specific stoichiometry. Oxygen mass consumed is estimated from complete combustion of octane, dodecane, ethanol or propane surrogates. Diesel runs lean. LPG volume is liquid-equivalent. Intake air, fuel, oxygen and lubricant-loss totals integrate over active simulation time; resetting or changing engine clears totals. Lubricant loss is a demonstration assumption (0.1% of fuel volume), not actual oil consumption or wear data. No actual sensors, dyno calibration or boosted engine airflow model. Mobile Power → Fuel / O₂ opens the compact instrument panel; the main cockpit stays fixed. Native builds rerun on changes to application sources.

## Live monitoring (v1.8)

High graphics and 1× real-time playback are the defaults on all devices; Eco remains optional. The Monitor panel opens by default on mobile and is available from the taskbar or the fuel readout in the 3D view. It displays RPM, throttle, estimated fuel, oxygen, air and oil rates and totals, hybrid power readings, and a bounded 60-sample trend history (approximately 30 seconds at 2 Hz). Reset totals or change engine to clear history. Pausing freezes the trend history. The mobile cockpit remains fixed; especially short screens can scroll within the monitoring panel only. High mode targets display refresh, not guaranteed FPS.

## Turbo and performance (v1.9)

Select naturally aspirated, single or twin turbo via Power → Turbo or Monitor → Turbo. Single turbo defaults to 1 bar gauge boost; adjustable limits up to 1.5 bar single / 2 bar twin. Turbo spool and wastegate response are simplified, and boost increases intake density (with a small temperature penalty), fuel flow and oxygen consumption. Estimated brake horsepower (mechanical hp), kW and torque are calculated from fuel thermal energy, assumed efficiency, friction and crankshaft RPM. Hybrid ICE output is limited by modeled generator shaft demand, rather than adding electric motor power. The 3D turbo wheels are visually slowed to remain legible; shaft RPM is estimated independently. These are illustrative calculations, not calibrated engine maps or dynamometer measurements. Mobile Monitor shows live output and horsepower history. High graphics and real-time playback remain default.

## Engineering Lab (v2.0)

25 generic architectures, including boxer, V10, V12, W16, twin rotary, two-stroke, commercial and marine diesel, radial and hydrogen. Rotary, radial, W-bank and ported two-stroke geometry is illustrative rather than CAD; piston dimensions remain normalized. Added forced induction choices, animated cooling/oil/intake/exhaust circuits, inline camshafts, procedural turbo whistle, torque/inertia/brake RPM response for non-hybrids, thermal and lubrication estimates, condition loss, simulated dyno sweep and naturally aspirated comparison, timing/mixture/intercooler tuning, local setup saving and telemetry CSV export. Hybrid retains generator control. Pressure, heat, oil, emissions and performance are educational approximations. Mobile Monitor → Lab opens the four compact engineering tabs. Adaptive graphics is optional; High stays default. Supercharger geometry is a generic rotating-machine representation, not exact rotor profiles. Native CSV export depends on WebView download support.

Custom piston-engine bore/stroke, compression and RPM builder with local setup saving; per-cylinder phase-pressure estimates; comparison sweeps for NA, turbo and supercharger. Hydrogen consumption is reported by mass in the monitor; 2-stroke oil ratio is a 2% illustrative mix. Per-cylinder pressure, normalized geometry, cooling and wear are demonstrations, not predictive engineering validation.

## v2.0.1 startup recovery

Fixed the mobile Monitor missing its engineering bench state, which caused a render exception on initial load. Added a React recovery boundary, a visible loading fallback with an offline-cache refresh button, validation for saved setups, and service worker navigation/update handling. CI runs desktop and Android-viewport browser smoke checks in addition to unit tests and the production build.

## v2.1 Drivetrain and architecture

D is the default. P/N/D selector and two momentary pedals are visible in the mobile cockpit; P is blocked while moving. Neutral restores independent engine revving and dyno load. Space/Up accelerates and B/Down brakes on desktop. Brake overrides throttle; vehicle speed, trip distance, gear, wheel RPM and brake temperature are simulated on a flat virtual bench. Six forward gear ratios, speed/RPM-based automatic upshift and kickdown with a short shift torque reduction, simplified converter coupling, rolling/aero resistance, and service brakes. Series hybrid has a single-speed electric drive. There is no road, steering, reverse, GPS measurement, or calibrated vehicle model. Selecting a new engine resets vehicle speed. Source is split into pure simulation and vehicle modules, React lifecycle hook, desktop/mobile panels, stage, navigation and controls. CI checks pure models and browser startup/acceleration/braking.

## v2.2 physics audit

Transmission planning occurs once per physics step; shift hysteresis and cooldown prevent gear hunting. Drive rev ceiling is respected, throttle is applied once at the engine, converter RPM uses a bounded response, and longitudinal integration stops exactly within a step. Wheel work is constrained by available shaft energy, and brake heat comes from mechanical work. Coast fuel cut, improved neutral inertia/governor behavior, and a corrected 2-stroke oil ratio. Hybrid generator power is limited by estimated engine output and battery charge headroom; electrical accounting uses actual delivered motor work in Drive, with the bench load retained in Neutral. Shared momentary pedal input supports partial braking, touch/keyboard and cancellation. Separate transmission, longitudinal, hybrid, engine dynamics, runtime and pure simulation modules. Fixed 10 ms integration with a 250 ms catch-up cap; background simulation suspended. Models remain educational: approximate converter, engine maps, vehicle mass, tire grip and brake thermal properties; no calibrated road tests or drivetrain CAD.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the module map, layer rules, storage keys, change-type file table and migration history, and [docs/architecture.md](docs/architecture.md) for model invariants. Automated architecture checks (`npm test`, `npm run modules`) prevent physics/UI dependencies and circular domain imports.

## v2.2.1 mobile layout fix

The bottom cockpit now occupies an explicit grid row independent of the shrinking visualization/settings area. A single dedicated cockpit stylesheet replaces earlier competing taskbar rules. The visual viewport adapter handles changing browser chrome, and Android native builds reserve extra bottom clearance. Portrait and landscape use responsive pedal/navigation grids; only the settings drawer may scroll. Browser regression checks verify every control stays within the viewport at six screen sizes and with a native bottom clearance.

## v2.3 Hybrid Lab

Seven generic series-hybrid presets: standard I4, city I3, long-range 2.5 L I4, V6 range extender, diesel I4, performance V8 and truck diesel I6. `src/hybridPresets.js` is the single source of truth for combustion geometry, battery capacity, motor torque/power, generator and battery limits, automatic engine thresholds and vehicle gearing/mass. The electrical simulation and dashboard use these same ratings. Auto, EV-only and Charge modes remain available; drive mode uses a separate single-speed traction motor while Neutral offers the electrical test bench. Battery capacity also determines the illustrated battery cell count (not a real pack cell count). All presets model a series architecture, not parallel or planetary power-split hybrids. Ratings are illustrative, not OEM specifications. No plug-in charging or regenerative braking added in this release.

## v2.4 Engine-matched transmissions

Every engine preset selects a representative gearbox application in `transmissionPresets.js`: city 5-speed, motorcycle/twin 6-speed, compact 6-speed, touring/diesel 8-speed, sport/hypercar 7-speed, performance 8-speed, heavy-duty 10-speed, truck 12-speed, marine/aircraft fixed reduction, or profile-specific single-speed hybrid electric reduction. The final drive is calculated from engine redline, tire radius and a representative theoretical top-gear speed (custom RPM changes it); fixed marine/aircraft examples are shaft-reduction benches. Shift schedules and timing are profile-specific. The Drive panel displays gear count, active ratio, overall ratio, final drive and theoretical speed per gear at the selected rev limit. Actual speed still depends on available torque/power and resistance. No manufacturer-specific gearboxes or road calibration are claimed.

## v2.5 Realism Lab

- **Combustion:** RPM-dependent volumetric efficiency and absolute manifold pressure affect airflow and fuel use. Closed-throttle fuel cut still pumps air. A reduced-order slider-crank volume/polytropic pressure model with a prescribed finite-duration burn shows live crank-angle and pressure-volume traces in Lab → Cycle and the mobile Cycle tab. The same ignition timing drives visual burn activity. Representative smooth cam lift, valve overlap and intake timing advance affect the cutaway. Two-stroke port phases are distinguished; Wankel pressure traces are intentionally unavailable. BMEP, BSFC, peak pressure and a qualitative knock-risk index are shown in the lab; knock/temperature derate output and contribute to wear. Synthetic exhaust audio responds to load.
- **Drivetrain:** Existing application-specific gear sets remain unchanged. Torque-converter and launch-clutch profiles now have progressive coupling, slip/lock-up and modeled transmission heat; converter multiplication is bounded by available shaft work. These are reduced-order coupling targets, not detailed hydraulic, clutch-friction, or gear-tooth models.
- **Road experiment:** Drive → Road & Traction offers dry, wet, gravel and ice, forward-only road slopes from −15% to +15%, FWD/RWD/AWD load transfer, traction-control toggle, thermal friction-brake fade, a traction-demand slip index, and a launch-to-100 km/h timer. Fixed marine/aircraft benches do not use road surface/grade controls. No steering, reverse or independently rotating tire/ABS model.
- **Series hybrids:** Brake regeneration is limited by motor torque/power, traction, speed, battery charge rate and state-of-charge headroom; unrecovered braking uses friction brakes. Actual recovered energy enters battery accounting once, and the generator backs off to honor charge limits. All seven presets support it, with a toggle and recuperated energy monitor.
- **Tests:** Existing physics and architecture tests plus pressure/volume, airflow, valve overlap, knock, coupling, grade, axle traction, braking and regeneration invariants. Desktop and mobile smoke checks cover the new panels. This is still an educational simulation with representative parameters; no manufacturer calibration, predictive failure analysis or validated dynamometer measurements.

## v2.6 Real Vehicle Lab

Five separately selectable, versioned stock profiles (Engines → Vehicle configuration):
- 2025 Hyundai Elantra N DCT (US), 3,296 lb / approximately 1,495 kg manufacturer curb mass.
- 2025 BMW M340i xDrive EU specification (May 2024 data), 1,725 kg DIN mass (1,800 kg EU).
- 2024 Ford Mustang GT convertible, automatic, Performance package and active exhaust, 4,096 lb / approximately 1,858 kg as measured by MotorTrend.
- Standard Bugatti Chiron 1,500 PS, 1,995 kg DIN empty.
- 2024 Toyota Prius LE FWD (US), 3,097 lb / approximately 1,405 kg manufacturer curb mass.

Model-specific rated engine torque/power, mass, nominal tire radius, layout, wheelbase and transmission enter the actual 100 Hz solver. Driver/cargo changes physical mass (75 kg default for real profiles; adjustable while stopped). Hyundai's two distinct final drives are applied per gear; BMW and Ford use documented ratio sets; Chiron overall ratios are derived from manufacturer gear-speed figures, not claimed published internal gear ratios. BMW uses the ICE rating, without separate mild-hybrid assistance. Prius uses a reduced-order e-CVT traction model with a combined system power cap, limited finite battery assist, surplus engine charging and regenerative braking. It is not a planetary MG1/MG2 speed solver or Toyota's proprietary strategy. Generic series hybrid models remain unchanged. Fixed road-layout and stock induction controls prevent accidentally mislabeling a different configuration as a stock car. Generic motorcycle twin mass and heavy hybrid geometry defaults were corrected.

The reference dashboard runs an independent reproducible acceleration experiment in the same simulation, on a dry level road with a warm engine, full throttle, user-selected payload and no rollout. It compares to a separately cited published 0–60 mph or 0–100 km/h figure (not interchanged), showing percentage time error, not an accuracy score. Published tests and simulated conditions may differ. No curve points or shift timings were fitted to the reference acceleration times. Torque curves between published peaks, rolling radius, boost, unverified aerodynamic area, tire friction, losses, CG height and some redlines are assumptions. Refer to in-app sources and model notes; not certified performance predictions.

See [vehicle data provenance](docs/vehicle-profiles.md), [v3.5 validation notes](docs/validation-v350.md) and [v3.6 fault & drag notes](docs/fault-drag-v360.md).

## v2.7 Calibrated Vehicle Lab

Real vehicle performance tests now compare optimized warm acceleration (with MotorTrend's one-foot rollout where applicable), additional published checkpoints, dry braking distances, a 75 mph steady-state fuel estimate and the rated ICE output anchors. All values are computed by the same solver or the shared road-load/fuel map. Profile-specific launch/shift coupling, road grip, brakes and airflow-dependent cooling now affect live driving. Braking references for BMW/Prius are related-trim proxies. Higher-speed comparisons are not fitted directly, and EPA/WLTP ratings are shown only as context, not as validation against a steady-speed estimate. See [model provenance and calibration protocol](docs/vehicle-profiles.md).

## v2.8 Thermal & Instrument Lab

- Original generated analog gauge face (optimized WebP), with live tachometer and speedometer needles, model-specific RPM scale/redline, numeric speed, gear and coolant temperature. Artwork is not a static readout; all markings and values are rendered from the simulation.
- Separate block and coolant thermal masses with an explicit coolant flow, thermostat, radiator inlet/outlet, automatic/manual fan, road airflow, ambient temperature, pump/thermostat fault modes, post-run cooling and gradual thermal derating. Severe overheat triggers a simulated protective shutdown; Repair / cool resets it. Cooling is a lumped educational estimate, not manufacturer cooling-system calibration.
- Click Install / Downloads → **Download full offline app (.html)**. The single file embeds every JS/CSS/3D/audio/image asset, requires no server, and opens in a WebGL-capable desktop browser with no internet. Some Android file viewers do not execute downloaded HTML; use the full Android APK or installed PWA in that case. Native Android/Windows builds are published when the respective CI jobs succeed.
- [Cooling model, analog cluster and offline build details](docs/thermal-and-instruments.md).

### V2.9 physics validation
Corrected premature redline torque cutting, selectable Chiron Top Speed / Road / Handling aero modes, model-specific governed speeds, stock ECU knock protection, and extended acceleration/high-speed stopping benchmarks. Open **Lab → Tests** to run all 36 model scenarios (including 31 generic presets), or use **Engines → Run performance tests** for a real vehicle. See [physics validation](docs/physics-validation.md) for assumptions, reference limits and test coverage.

### V2.10 powertrain accuracy audit
All 38 configurations tested, including 31 generic engine-specific warm dyno envelopes. Updated baseline induction, idle/VE/friction, marine and radial cooling, EPA Elantra road-load coefficients, Prius high-speed assist and Chiron braking. Additional quarter-mile trap, braking and related-trim highway comparisons appear in Lab → Tests and Vehicle performance tests. Full results, sources, limitations and reproduction instructions: [v2.10 physics audit](docs/physics-validation-v210.md).

## V3.0 — cockpit workbench
Five focused mode workspaces (Drive, Engineering, Dyno, Testing, Systems), a visual Garage with all seven stock vehicles and 31 searchable generic engines, live analog gauges and swipable data pages, interactive 3D component selection, thermal coloring, and comparative dyno graphs. Responsive portrait/landscape cockpit, resizeable desktop inspector, persistent pedals, and adaptive/high-refresh/efficiency graphics options. Select Testing to run the complete model validation suite; use Garage to switch vehicles. See [V3 design and controls](docs/ui-ux-v3.md). The physics audit from V2.10 remains included.

## V3.1 — quick powertrain switching
Use the highlighted **Switch engine** button in the top bar (or **Change** beside the current model, or press **E** on desktop). Engines and vehicles are now separate one-tap categories; each engine is directly selectable, with configuration filters and search across all 36 powertrains. Recently selected models are retained locally for quick switching. Switching to another preset stops and resets the simulation but keeps the selected workspace and panel layout. Selecting the current model dismisses the picker without resetting it.

## V3.2 — physics accuracy, gearbox and braking upgrade

- **Ambient temperature is now physical**: the cooling tune's ambient air temperature drives intake charge density (`combustion.js`) and aerodynamic drag (`longitudinal.js`) through an ideal-gas density ratio referenced to 25 °C, where every previous coefficient is reproduced exactly.
- **LPG anti-knock margin** (RON ≈ 105) added to the knock-risk index (0.14, between gasoline and ethanol).
- **Part-load fuel model**: the stock 75 mph fuel estimate now uses a shared physical BSFC model (FMEP friction + pumping loss + load-dependent indicated efficiency anchored to the rated peak efficiency) instead of an empirical idle-flow curve. Mean error against the four related-trim highway references falls from 12.1% to 7.2% (e.g. M340i 30.4 → 33.2 mpg, Mustang 21.5 → 23.8 mpg).
- **Chiron / M340i high-speed accuracy**: aerodynamic downforce load, ABS and a refitted Chiron acceleration series (shift torque interruption, grip, aero road-load coefficient, air-brake lift area, high-speed brake power limit) reduce the Chiron 0–200/0–300 errors from −6.4%/−6.9% to −0.8%/−3.1% and the 200–0/300–0 stopping-distance errors from +4.5%/+1.8% to +0.2%/−0.4%; the M340i 100–0 mph error falls from +3.4% to +0.1%. See [v3.2.0 physics validation](docs/physics-validation-v320.md).
- **Road-grade shift schedule**: `selectGear()` holds gears uphill and downshifts earlier for engine braking downhill, with grade-scaled hysteresis to prevent hunting.
- **Manual (M) and Reverse (R)**: the selector is now **P / R / N / D / M**. Manual mode holds the selected gear, shifts with the − / + paddles in the cockpit bar or Drive panel, refuses over-revving downshifts and relies on the rev limiter/fuel cut above the ceiling. Reverse drives backwards through the first-gear reduction with full traction/braking dynamics, limited to 20 km/h.
- **Torque converter**: speed-ratio torque multiplication (stall ratio 1.85, coupling point 0.88), efficiency = speed ratio × torque ratio, and slip heat that raises transmission-fluid temperature replace the previous fixed linear multiplier.
- **Brakes**: ABS slip/lock-up proxy tied to tire grip (`tune.abs` toggle in Road & Traction), thermal fade with cooling hysteresis (builds quickly, holds between 250–320 °C, recovers slowly), and aerodynamic downforce adding tire normal load for traction and braking.
- **Hybrid step cleanup**: the series-hybrid solver now evaluates the engine capability once and settles the electrical bus once per 10 ms step (previously `tunedOutput`/`hybridPower` were called twice in the step); equivalence with the v3.1 wiring is covered by a regression test.
- **Tests**: 185 Node tests (10 new in `tests/v320-improvements.test.js`), in-app system checks and the Playwright smoke suite updated for the 5-position selector and manual paddles.


## V3.3 — physics-driven procedural engine sound

Engine audio is now synthesised from the simulation itself (Web Audio API, no recordings). `src/audioModel.js` is a pure, unit-tested model that turns the engine geometry and live state into synthesis parameters; `src/audio.js` is the player.

- **Exhaust pulses from geometry**: firing frequency `RPM·n/120` (4-stroke), `RPM·n/60` (2-stroke) and per-rotor for the twin-rotor rotary; each exhaust bank gets its own periodic wave built from its firing-order pulse train, so a crossplane V8 (270/180/90/180° bank pulses), flat-plane V8 (even 180° pulses), boxer4 (180/540°), I3 (240° + half-order rumble), I5, I6, V10, V12, W16 and the rotary each sound structurally different.
- **Live physics linkage**: RPM/throttle brightness, overrun & rev-limiter **fuel-cut pops**, **knock ping** above the knock-risk threshold, **diesel clatter**, **two-stroke expansion-chamber ring**, **rotary buzz**, **turbo spool whistle** from turbine speed/boost with **blow-off / wastegate flutter** on throttle lift, and **hybrid/EV inverter whine** from motor speed and power (regen included).
- **Safety & UX**: AudioContext only starts from the Sound gesture, volume slider, tanh saturation + compressor/limiter, bounded voice counts (≤3 pops, ≤6 bursts), fixed ~14-node graph (no per-frame node creation), audio muted while paused/hidden.
- **Tests**: `tests/audio-model.test.js` (8 tests) covers firing frequency, bank intervals, architecture-distinct spectra, all 36 preset waveforms, state mappings, motor whine, blow-off and NaN/clipping safety — 193 Node tests in total. See [engine sound model](docs/audio-engine-v330.md).


## V3.4 — simple/pro UI, Korean toggle and clearer feedback

The default view is now **Simple mode**: one large 3D stage, the essentials only (engine/vehicle picker, brake and accelerator pedals, P/R/N/D/M, speed/RPM/gear/power, Sound) and one-tap quick toggles. **Pro mode** (the toggle in the header, or in the quick bar on a phone) restores the five workspaces, mode rail and inspector. The choice is stored locally.

- **Korean ↔ English**: tap `한` / `EN` in the header or quick bar. Korean browsers start in Korean, others in English; the language is remembered. Headers, pedals, gauges, workspaces, picker, settings and main panels are translated (`src/uiPrefs.js`).
- **Plain-language glossary**: dotted terms (BSFC, manifold, AFR, knock, brake fade, torque converter, misfire, BMEP, fuel cut, boost, torque, rev limit) open a one-sentence explanation; Engineering has a full glossary list.
- **Status badges**: temperature, knock, fuel cut, brake fade and boost are shown as colour-coded Normal / Caution / Danger badges with a level bar; tap one for its meaning.
- **Quick start guide** for first-time users (dismissible, and re-openable with the header `?` or from settings).
- **Phone ergonomics**: in Simple mode the gear selector gets its own full-width row, pedals are taller, the gauge cluster becomes a compact digital strip (speed · RPM · power · gear) and Sound / language / Pro / Pause live in the bottom quick bar. 320×480, Pixel 7 portrait and landscape are covered by the Playwright smoke suite.
- **Tests**: 203 Node tests (10 new in `tests/ui-ux.test.js`). See [V3.4 UI/UX notes](docs/ui-ux-v340.md).

## V3.5 — real-car comparison, exhaust tuning and fuel-model recheck

Two more stock cars join the lab — **2022 Porsche 911 GT3 PDK (992)** (4.0 L naturally aspirated boxer6, 9,000 rpm, 375 kW / 470 Nm, 7-speed PDK) and **2022 Genesis G70 3.3T AWD** (3.3 L twin-turbo V6, 365 hp / 376 lb-ft, 8-speed automatic). Both carry cited public sources and are validated against their published acceleration, braking, top-speed, dyno and 75 mph cruise figures; see [v3.5 validation notes](docs/validation-v350.md).

- **Compare two powertrains**: the **Compare** button (desktop header, or the Simple-mode phone quick bar) opens an overlay of power and torque curves, peak output, solved acceleration, top speed and 75 mph fuel economy for any two of the 38 configurations, with a B − A difference column. Generic engines report "no road model (engine bench)".
- **Exhaust tuning**: Workspace settings (or the gear icon) holds **Stock / Sport / Track** presets plus **Pop & bang intensity** and **Exhaust ↔ mechanical balance** sliders. All three are pure coefficients over the v3.3 synthesis model (`exhaustTuning()` in `src/audioModel.js`); defaults reproduce the v3.3.0 sound exactly and the choice is saved in `localStorage`.
- **Fuel-economy recheck**: the part-load indicated-efficiency penalty now scales with compression ratio (`(CR/10)^3`), a generic physics term rather than a per-car value. Prius moves from +9.8% to +4.5% at 75 mph, the mean error of the four reference cars falls from 7.21% to 6.53%; the Mustang trade-off and the Elantra N's remaining −17.1% (with its ~33 mpg theoretical ceiling) are documented honestly in `docs/validation-v350.md`.
- **Phone layout**: Simple-mode quick bar gains a Compare button (6 buttons: Start · Sound · language · Compare · Pro · Pause); 320×480, Pixel 7 and landscape smoke checks still pass, and the comparison dialog is scrollable within the viewport.

## V3.6 — fault & diagnostics mode and drag race battle

- **Fault & diagnostics**: inject **Misfire**, **Boost leak** and **Overheat / cooling fault** at 0–100 % strength and watch the live physics react — torque pulsation and RPM flutter, boost shortfall with an intake hiss (disabled with a notice on naturally aspirated engines), and coolant rise, knock-risk increase and **limp mode** above the protection temperature. Every fault defaults to 0 (healthy) and is an exact identity for the existing solver and benchmarks. The diagnostics badge next to the status badges opens a dialog (Simple: On/Off toggles; Pro: intensity sliders and an inline Drive section) with active faults, symptoms, causes and estimated output loss %. See [v3.6 notes](docs/fault-drag-v360.md).
- **Drag race battle**: a new **Compare | Drag race** tab in the Compare dialog solves 0→100 km/h, 0→60 mph, 400 m (¼ mile) time and trap speed for any two of the seven stock vehicles with the same 100 Hz solver. Press Start for a 3-2-1-GO countdown, live lanes with progress and speed, a winner badge, winning margin Δs, trap-speed Δ km/h, a full metrics table and Race again. Generic engines have no road model and are not selectable.
- **Tested**: 230 Node tests (9 new in `tests/v360-improvements.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.6.0 / header V3.6.

## V3.7 — UI/UX research and focus simplification

- **Research & diagnosis**: `docs/ui-ux-research-v370.md` measures the v3.6.0 first screen (buttons, badges, text/number counts, 3D height, bottom-bar height, journey taps) and lists the duplicated controls and jargon that made it feel busy.
- **Slim HUD, three core controls**: the header is brand + one **⋯ More** menu (mode, quick guide, language, settings, install). The bottom bar holds the **engine chip** (tap for the picker, which now opens on the 7 stock vehicles; **⇄** switches to the next vehicle in one tap), **Start** (ignition also starts engine sound unless muted), **Sound**, **Lab** and the pedals; phones get a compact **gear chip** popover and a 123 px bar (was 192–207 px) with ≥44 px targets.
- **Quiet status**: normal engines show one `● All normal` chip (tap for all five readings); warn/danger and active-boost badges appear only when relevant, and the diagnostics chip appears only while a fault is active (opens Lab → Faults).
- **Lab sheet**: one dialog with **Cutaway · Compare · Drag race · Faults** tabs (cutaway playback/pause/step/explode/orbit/reset/opacity are now in Simple too). Tapping a part in 3D in Simple opens a component sheet with description, values and part chips.
- **Phones**: dialogs become bottom sheets; 3D view grows from 109→180 px on 320×480 and 525→602 px on Pixel 7 in Simple; desktop 3D grows 400→511 px.
- **Tested**: 240 Node tests (10 new in `tests/v370-improvements.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.7.0 / header V3.7.

## V3.8 — instrument cluster style collection

- **Eight live cluster styles** (`src/InstrumentCluster.jsx` + `src/clusterStyles.js`): Classic Analog (original twin dials), Digital Bar (S2000-style segmented RPM arc), F1 Shift-Light (green→amber→red LED strip flashing at the limiter, huge gear, Δ 0–100), Sport GT (Porsche-style central tach with compact speed and boost/oil/temp ring dials), JDM Retro Amber (amber backlit 90s dials with redline glow), Cyber Neon Arc (cyan/magenta glowing arcs with digital centre), Minimal Clean (thin EV-style ring and large light numbers) and Track Telemetry (dual rings, power/0–100/trip tiles, boost/oil/temp bars, throttle/brake load bars).
- **Switching**: the cluster footer gains a compact pill (gauge icon + style name). Tap it for a visual picker sheet with 8 miniature SVG swatches and one-line descriptions, or tap **⇄** to cycle to the next style. The selection persists in `localStorage` (`engine-lab-cluster-style`).
- **Phones**: Simple mode shows each style's compact 42–52 px strip instead of hiding the cluster (Pixel 7 3D stage stays 602 px, 320×480 180 px); Pro shows the full layout scaled for the viewport. Shared `analog-rpm`, `vehicle-speed`, `vehicle-gear` and `cluster-gear` test IDs are kept accurate in every style.
- **Tested**: 245 Node tests (5 new in `tests/v380-improvements.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.8.0 / subtitle V3.8. Notes in `docs/cluster-styles-v380.md`.

## V3.9 — Cinematic combustion & smoke + concrete engine mechanics

- **Combustion FX** (`src/fxModel.js`, `src/combustionFx.js`): volumetric per-cylinder flames with ignition spark arc and afterglow, fuel/mixture colour palettes (gasoline, lean/boost cyan-blue, LPG, Ethanol, Hydrogen, Diesel amber), helical cyan intake stream + injector fuel mist, exhaust-valve gas wisps, exhaust header/tailpipe heat glow, turbo heat glow, state-driven smoke (haze → soot → diesel black → unburned misfire puffs → overheat steam) and afterfire pop & bang with flame tongue and ember sparks. Soft procedural canvas smoke/flame/spark textures on a custom additive point-sprite shader; budgets follow Rendering quality.
- **Mechanics** (`src/mechanicalModel.js`, `src/mechanicalDetail.js`): piston bowl/gudgeon pin/big-end bolts, half-speed DOHC camshafts with lobes, lifters and compressing valve springs, injectors & spark/glow plugs, temperature-tinted water jacket, flywheel ring gear + starter, main bearing caps, oil pan + pickup, intake plenum + throttle butterfly, timing belt drive with scrolling teeth + accessory pulley/alternator.
- **Option**: Workspace settings → Combustion & smoke effects: Cinematic (default) / Basic (`localStorage['engine-lab-combustion-fx']`). First-screen layout, cluster styles and physics are unchanged.
- **Tested**: 255 Node tests (10 new in `tests/v390-improvements.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.9.0 / subtitle V3.9. Notes in `docs/combustion-mechanics-v390.md`.

## V3.10 — Maximum graphics default, mobile-first UI, hybrid auto-charge & natural engine sound

- **Maximum graphics out of the box** (`src/graphicsModel.js`, `src/scene.js`): first load starts at Maximum — soft PCF shadows, PMREM environment reflections, exposure 1.45, full FX budget, DPR up to 2.0 (4.4 MP cap), uncapped frame pacing. Legacy cached `adaptive` upgrades once; only an explicit choice is kept, and Reset to defaults returns to Maximum. Adaptive/Eco stay available, with WebGL context-loss recovery and pixel caps.
- **Automatic camera fit**: the engine is box-fitted to the current aspect (portrait fits width, landscape/desktop fills height) and refits on rotation until the user moves the camera.
- **Mobile-first controls**: 44 px targets on phones, bottom-sheet grab handles, backdrop one-tap dismiss on every sheet, single-line settings, safe-area/`100dvh` handling and a two-column landscape stage (landscape 3D cutaway 134 → 220 px; Pixel 7 cutaway 590 px at 2× DPR; 360 px cutaway 475 px). KO/EN both clean.
- **Hybrid auto-charge** (`src/hybrid.js`, `src/power.js`, `src/vehicle.js`, `src/simulation.js`): low-SOC auto start below 35 % (even parked), charge to the 60 % target, 85 % top guard (90 % manual CHG), 1.5 s/0.6 s start-stop hysteresis, surplus cruise charging, lift-off + brake regen with low-speed cutoff; Prius power-split auto-charge latch (63↔68 %) and 80 % guard. New hybrid HUD (`src/HybridHud.jsx`): EV / HYBRID / CHG / REGEN, SOC % with target/ceiling marks and charge/discharge kW — works in Simple on phones.
- **Engine sound v3.10** (`src/audioModel.js`, `src/audio.js`): three-layer exhaust (body low-pass + 90–350 Hz mid-bass formant + 500–1800 Hz growl), intake honk, valvetrain tick, idle-lope LFOs, load-driven dynamics, 36 Hz sub-sonic high-pass, warm soft clipper and glue compressor, smooth `setTargetAtTime` ramps; EV mode plays only the inverter whine and ICE fades back in on restart.
- **Tested**: 278 Node tests (23 new in `tests/v3100-improvements.test.js` + `tests/v3100-hybrid-audio.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.10.0 / subtitle V3.10. Notes in `docs/graphics-mobile-hybrid-audio-v310.md`.

## V4.50 — Time attack & ghost lap, muffler EQ, EV battery current cutaway, auto 60 fps & calibration

- **Time attack & ghost lap**: arm the lap timer and move off on Flat strip / Mountain touge / Winding circuit — three sectors with ± deltas, live time/distance/speed gap against the locally saved best-lap 20 Hz ghost, a speed-trace mini graph, a result banner and lap/sector data on the PNG stats card. Best laps are stored per powertrain × track.
- **Muffler & sound EQ (Lab → Tuning)**: Stock / Sport / Titanium / Straight-pipe presets, low/mid/high EQ sliders, chamber resonance and pop & bang strength with saved user presets. Turbo engines keep the v4.4.0 warm high-frequency budget (high shelf trimmed, low-pass capped) and the electric motor stays ultra-quiet.
- **Battery & current cutaway (EV / hybrid)**: 3D charge particles along battery → inverter → motor (cyan discharge, green charge/regen), SOC + cell-temperature colouring, active coolant plate, battery cutaway camera toggle, a battery HUD (SOC, cell temp, heat, cooling, flow) and a parked DC fast-charge simulation toggle for pure EVs.
- **Auto 60 fps graphics & calibration**: graphics modes Auto / High / Balanced / Battery Saver (default High; Auto adapts to the measured frame time) with a live fps badge; settings adds haptic intensity (0–100 %) with a test vibration and accelerator dead zone / sensitivity / Linear·Comfort·Sport response curve, all stored locally.
- **Tested**: Node tests (units), `npm run modules` 0 violations, production build, offline HTML and Playwright smoke. Version 4.5.0 / subtitle V4.50.

## V4.40 — Twin-Turbo V12 & new engines, warmer turbo sound, realistic gear-shift haptics

- **New engine types**: flagship **Twin-Turbo V12 6.0** (`v12_tt`, 5,957 cc, 599 kW / 1,097 Nm, 7,200 rpm, 7-speed DCT, RWD) plus **Supercharged V8 6.2** (`v8_sc`, roots blower, 480 kW / 974 Nm), **Inline-5 Turbo 2.5** (`i5_turbo`, odd-fire warble, 308 kW / 492 Nm) and **VR6 3.2 narrow-angle** (`vr6_32`, 185 kW / 320 Nm). Full specs, gear ratios, tanks, dyno envelopes, search and EN/KO names/descriptions.
- **Turbo sound fix**: whistle ceiling ~3 kHz → ≤1,150 Hz with much lower gain, new warm spool-air whoosh, turbo exhaust low-pass ceiling 3,800 Hz, softer howl/sheen, faster high-harmonic roll-off and stronger low-mid body; warmer 720 Hz BOV whoosh/flutter. Electric motor noise unchanged (v4.2.0 quiet budget).
- **Gear-shift haptics on every change**: normal/hard upshift, downshift double-pulse / rev-match blip, DCT/F1 paddle click-thump, motorcycle clunk-kick, H-pattern gate detent + clutch-bite thunk, Neutral/Reverse double-tick, grind stutter; rapid consecutive shifts both fire; toggle and unsupported-device safe.
- **Tested**: Node tests, `npm run modules` 0 violations, production build, offline HTML and Playwright smoke. Version 4.4.0 / subtitle V4.40.

## V4.30 — Driving track, grade & grip, pops/anti-lag/BOV, Custom Engine Builder, diesel & 4WD, hybrid overhaul, shift & traction haptics

- **Track, grade & tire grip**: Flat strip / Mountain touge / Winding circuit with distance-based elevation grade and cornering curvature; gravity slope force, friction-ellipse cornering load, corner drag/slide, and live track HUD (grade %, lateral G, surface μ, slip state). Low-grip wet option added.
- **Exhaust pops & bangs, anti-lag, BOV**: pure trigger/gain model (`audio/model/pops.js`) + player scheduling — high-RPM lift-off pops/bangs, aggressive downshift bangs, rev-blip crackle, toggleable turbo anti-lag crackle loop, turbo BOV whoosh + flutter train. Electric motor noise stays at the v4.2.0 very quiet envelope.
- **Custom Engine Builder**: I4/I6/V6/V8/Flat-6/V12, displacement, NA/turbo/twin-turbo boost, redline, compression, gears/final drive, gasoline/diesel/hybrid; saved builds in `localStorage` (create/rename/duplicate/delete), load into the live simulator + 3D cutaway, compare curves / weight-to-power / est. 0–100 / top speed against stock presets.
- **Diesel & 4WD**: 3.0 L Inline-6 Turbo Diesel preset (16.8:1, glow-plug preheat HUD, 4,800 rpm, diesel clatter, compression-ignition tint) and a 4WD/AWD torque-vectoring 3D cutaway (transfer case, prop shafts, diffs, axles, four wheels) with live front/rear and left/right split.
- **Hybrid overhaul**: electric launch demand fixed (throttle-scaled motor request), continuous charge-share taper, min-off hold overrun by clear demand, ramped power-split charge throttle, shared shift torque-fill smoothing.
- **Haptics**: upshift thud, downshift double-pulse, sequential paddle click, grind stutter, and severity-scaled traction/TCS pulses with cooldown, all respecting the haptics toggle and unsupported devices.
- **Tested**: Node tests, `npm run modules` 0 violations, production build, offline HTML and Playwright smoke. Version 4.3.0 / subtitle V4.30.

## V4.20 — Manual clutch & H-pattern, F1 ERS/DRS, replay card, thermal cutaway & Boxer Flat-6

- **Manual gearbox**: switch to **M** for an H-pattern gate (N/1–6/R) and clutch pedal on cars, or paddles on F1, motorcycles and DCT/PDK cars. Clutch bite window, stall/bog, grind rejection and auto-clutch assist; the 3D gearbox cutaway mirrors the clutch plate.
- **F1 V6 Turbo Hybrid** is now a true parallel hybrid: 405 kW V6 + 120 kW MGU-K on the driveline through the 8-speed, 6 kWh ERS with Recharge/Balanced/Overtake, harvesting and a **DRS** flap (Overtake + DRS reaches ~339 km/h in 45 s).
- **Run replay & PNG stats card**: 20 Hz recording, play/pause, scrub, 0.25×–2× playback re-driving gauges/charts/3D, and a downloadable 1200×675 PNG stats card.
- **Thermal cutaway** toggle (coolant loop, radiator, fan, water-jacket rings, exhaust glow, temperature HUD) and a new dedicated **Boxer Flat-6 4.0** engine with a horizontally-opposed 3D scene (opposing banks, flat crank throws, mirrored pistons) and boxer exhaust character.
- **Tactile accelerator pedal**: ribbed metal/rubber pad, hinge depression, travel detents, spring-damper return, slide-or-hold finger control and 90–100 % kickdown micro-detent with haptics.
- **Quieter electric motor**: inverter/MGU-K whine cut another ~17 dB vs v3.18.0 (EV standby 0.0038, full-load ceiling 0.013, MGU-K assist 0.0022, triangle oscillator) — almost silent at low load, a faint whir at full load.
- Version 4.2.0 / subtitle V4.20.

## V4.10 — Fuel gauge, Formula 1 & motorcycle engines, animated transmission cutaway

- **Fuel gauge & live fuel consumption**: always-on Fuel HUD (tank %, litres left, L/h, fuel used, km/L, low/empty warning, **Refuel** button) plus a Fuel panel in the Drive workspace (average & instant economy, range, time to empty). Flow comes from the physics consumption map (RPM, load, displacement, BSFC/AFR, fuel cut); hybrids burn fuel only while the ICE runs, pure EVs show no fuel gauge at all. A dry tank starves the engine until you refuel.
- **Tank capacities**: cars 43–100 L, F1 V10 125 L, F1 V6 hybrid 100 L, motorcycles 14–16 L.
- **2 Formula 1 engines**: 3.0 L V10 NA (2000s, 19,000 rpm, 7-speed, ~640 kW, 605 kg F1 car) and 1.6 L V6 turbo hybrid (15,000 rpm limit, 8-speed, battery boost + regen through the hybrid bus, 798 kg).
- **3 motorcycle engines**: 998 cc inline-4 superbike (14,500 rpm), 1,198 cc 90° V-twin (10,500 rpm) and 890 cc CP3 inline triple (11,500 rpm) — all 6-speed sequential bike boxes, ~193–196 kg, distinctive exhaust characters.
- **Animated transmission cutaway**: cutaway casing, clutch, input shaft, layshaft, a gear pair per gear, sliding synchro sleeves, final drive, ring gear and differential. Shafts rotate at the real gear ratio speeds, the clutch opens and the sleeve slides during shifts, and the active power path glows. Tap **Gearbox** in the cluster footer to focus the camera and see the component legend; EVs show a single-speed reduction.
- **Tested**: 416 Node tests, `npm run modules` 0 violations, production build and Playwright smoke (desktop, Pixel 7, 320×480, landscape, offline). Version 4.1.0 / subtitle V4.10.

## V4.00 — Gear ratio audit, EV interface, mobile frame & memory optimization

- **Gear ratios corrected**: Elantra N 8DCT expressed as effective ratios on the 3.800 axle (no more 0.767→0.878 inversion; overall ratios unchanged), 911 GT3 PDK axle 4.19→4.54 (321 km/h at redline vs 318 claimed), G70 3.3T exact A8TR1 ratios with 3.538 final drive; Chiron, RX-7, 812, M340i, Mustang and both Teslas re-verified against published data.
- **Generic engine gearboxes** (`transmissionPresets.js`): progressive steps ≥ 1.19 with real overdrives (moto/twin/sport/performance/touring/diesel/truck/hybrid8) and per-engine design speeds so final drives stay realistic (2.6–4.7) with 100 km/h cruise at 22–67 % of redline.
- **EV UI**: Power on/Power off, TAP POWER TO DRIVE, POWER OFF/EV DRIVE states, EV quick-start tip and Temperature·Battery·Brakes badges replace combustion-only wording on pure EVs (694 i18n keys, EN = KO).
- **Optimization**: zero per-cylinder vector allocation in the EngineScene frame loop, rotary chamber geometry no longer allocates arrays or recomputes bounding spheres each frame, frozen FX budgets, `forceContextLoss()` on scene dispose.
- **Tested**: Node tests (388 + new), `npm run modules` 0 violations, production build, Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 4.0.0 / subtitle V4.00.

## V3.20 — Modular stages 2–4 (audio player · render adapters · UI/controller slices · all-layer guards)

- **Audio player** (`src/audio/player/*`): `EngineAudio` + graph mixins (`masterChain`, `exhaustSources`, `exhaustBus`, `noiseLayers`, `motorLayer`), `voices`, `roomImpulse`. Rotary wing/brap, V12 sheen, motor whine and every pop/burble voice are unchanged; offline renderer moved to `src/audio/offline/audioOffline.js`.
- **Render adapters** (`src/render/*`): `EngineScene` (+ `mechanics/sceneKit.js`, `sceneParts.js`), `fx/*` (combustion FX effects/textures/particles/manifold/popVoices with `disposeCombustionFx`), `mechanics/*` (mechanical detail → valvetrain/hardware), `model/*` (fxModel, mechanicalModel, quality), `assemblies/*` (hybrid/EV, systems, turbo, rotary).
- **UI & controller** (`src/features/*`, `src/app/*`): instrument cluster split into 8 style files + telemetry/parts/phone-layout hook; engine controls, drive controls, Workbench shell/workspaces/dialogs and the lab controller (`useEngineLab` → `useLabPrefs`/`usePedalRamp`/`useLabRuntime`/`sceneUpdate`) are separate modules with the same public contract and shortcuts; all storage goes through `platform/storage.js`; dead panels removed.
- **Guards**: `tests/architecture.test.js` + `npm run modules` enforce every layer, file-size caps, i18n 684-key parity, zero orphans and thin shims.
- **Tested**: **382 Node tests**, production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.20.0 / subtitle V3.20.

## V3.19 — Rotary Wankel 3D cutaway, high-rev V12 & Mazda RX-7 Spirit R

- **Rotary Wankel engine, done properly**: new **2002 Mazda RX-7 Spirit R Type A** (13B-REW twin-rotor, sequential twin turbo, 280 PS / 314 Nm, 1,270 kg, 5-speed manual) with its own 3D stage — epitrochoid housings, Reuleaux-triangle rotors orbiting the eccentric shaft, and **three live chambers per rotor** painted by intake · compression · power · exhaust phase with a spark at the top pinch.
- **High-rev naturally aspirated V12**: new **2018 Ferrari 812 Superfast** (6.5 L V12, 588 kW @ 8,500 rpm, 718 Nm @ 7,000 rpm, 8,900 rpm, 7-speed F1 DCT) reusing the generic V12 physics with its own calibration: 0–60 mph 2.72 s, ¼ mile 10.25 s, 339 km/h, 70–0 mph 43.2 m.
- **Sound**: rotary 2×/3× firing-order **wing** + idle **brap** flutter; V12 **24th-order harmonic sheen** over the 6th/12th-order per-bank waveform; new exhaust characters for the generic V12, the 812 and the RX-7 (684 i18n keys, EN = KO).
- **Tested**: **377 Node tests** (10 new in `tests/v3190-rotary-v12.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.19.0 / subtitle V3.19.

## V3.18 — Stepped hybrid gearboxes, Tesla-style EVs, quieter electric motor & smooth torque

- **Hybrids now have real gears**: the 7 series-hybrid presets move from a 1-speed electric reduction to **6-speed / 8-speed / 10-speed hybrid automatics** (design top speeds derived from motor redline) and the **Prius LE** replaces its e-CVT equivalent with a **6-speed stepped hybrid automatic** (0–60 mph 7.24 s vs 7.2 target). Clusters and drive readout show **D1→D2→… / M1…M6**, manual paddles and over-rev protection work on hybrids, R uses first gear.
- **Pure EVs (Tesla-style)**: **Model 3 Performance** (dual motor, 75 kWh, 380 kW, 0–100 3.29 s) and **Model S Plaid** (tri-motor, 100 kWh, 760 kW, 0–100 2.33 s, 322 km/h), both authentic **1-speed direct drive (EV)**. No fuel/combustion/exhaust, battery/motor power limits, strong regen (braking + lift-off), live SOC HUD, motor curve in Compare/Dyno, Wh/km cruise energy, and a dedicated 3D motor + inverter + battery stage with no combustion FX.
- **Quieter electric motor**: inverter hum cut **~16 dB** (0.028 standby / ≤0.10 loaded vs 0.18–0.52; combustion assist 0.085→0.016) with a darker filter and slower pitch smoothing — softly audible, never loud.
- **Smooth motor torque**: slew-limited launch ramp (160 ms), shift hand-off (90 ms) and lift-off regen fade-in (200 ms) remove abrupt torque jolts on hybrids and EVs (max acceleration step 0.25–2.35 m/s² per 10 ms).
- **Tested**: 361 Node tests (10 new in `tests/v3180-hybrid-gears-ev.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.18.0 / subtitle V3.18.

## V3.17 — Every engine audible, mobile analog cluster, hybrid punch & thumb pedals

- **All 38 powertrains audible**: hybrids in EV/auto-stop standby keep a 92 Hz inverter ready hum (were silent); rotary/two-stroke ring oscillators moved from sub-bass (50–85 Hz) into the audible band; 256 harmonics + single/diesel harmonic tilt + a 200–800 Hz phone-presence layer give slow engines (single, marine, truck, diesels) ≥ 33 % of their idle energy above 100 Hz where phone speakers can play it.
- **Classic Analog dials on phones**: Simple mode on portrait phones now shows the real twin round dials (were hidden by CSS) with the centre gear/power readout; the cluster style chip reads **Cluster · Classic / 계기판 · 클래식** and opens the 8-style picker in one tap.
- **Stronger hybrids**: all 7 series-hybrid presets get bigger motor/generator/battery ratings — 0–100 km/h 16.4 → **9.1 s** (hybrid), 18.6 → 9.3 s (i3), 10.9 → 7.7 s (i4_25), 8.8 → 6.6 s (v6), 12.9 → 8.5 s (diesel), 7.0 → 6.1 s (v8), truck 0–50 7.3 → 4.7 s — with energy conservation, SOC bands, auto-charge and regen unchanged.
- **Thumb pedals**: 80 px red Brake (left) and green Accel (right) pads with top-row %/label feedback, glow when pressed, and absolute thumb-position modulation (slide up to ease off) while keeping the v3.15 progressive ramp and haptics.
- **Tested**: 351 Node tests (15 new in `tests/v3170-audio-analog-cluster.test.js` and `tests/v3170-hybrid-pedals.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.17.0 / subtitle V3.17. Real-device speaker timbre, touch feel and frame rate are not verified in headless Chromium.

## V3.16 — Tuning Workshop (boost, cam, ignition timing & exhaust)

- **Lab → Tuning tab** (`src/TuningWorkshop.jsx`, `src/core/engine/tuning.js`, `src/ui/tuningPrefs.js`): Boost target trim (−30…+40 %), Cam profile (Stock/Street/Track/Race), Ignition timing (−15…+15°) and the unified exhaust setup (Stock/Sport/Track, pop & bang, balance, room, volume boost) in one place. Workspace settings and the Dyno tuning page now point here instead of duplicating controls; the main screen keeps its clean layout.
- **Presets & live deltas**: Stock / Street / Track / Drag one-tap presets and Reset to Stock. A warm 90 °C full-throttle dyno sweep shows peak hp/torque and low-RPM torque deltas vs Stock, with knock risk (N/A on diesel/rotary), exhaust heat and rough-idle warnings. Boost is marked N/A and disabled on naturally aspirated engines.
- **Physics**: boost trim changes turbo target/spool, intake density, torque, heat and knock margin; cam profiles shift volumetric efficiency to high RPM (with low-end trade-off), valve lift/duration and idle lope; ignition timing changes burn/torque/knock and exhaust temperature, with retard feeding afterfire pops/flames; exhaust flow adds high-RPM breathing and stronger pops/heat glow. Stock values are exact identities. Tuning persists per engine (`engine-lab-tuning`).
- **Tested**: 336 Node tests (11 new in `tests/v3160-tuning-workshop.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.16.0 / subtitle V3.16.

## V3.15 — Progressive accelerator pedal & haptic feedback

- **Progressive pedal** (`src/ui/accelPedal.js` + `src/ui/useProgressivePedal.js` + `src/useEngineLab.js`): holding the accelerator ramps smoothly from the current throttle to 100 % over 680 ms with a quick tip-in and steady mid-throttle; releasing returns to idle in 240 ms. Re-pressing mid-ramp continues from the current level, dragging down sets a partial throttle, and keyboard `Space`/`ArrowUp` shares the ramp. Pointer cancel, blur, `visibilitychange`, pause/brake/ignition-off and unmount hard-zero the throttle.
- **Visual feedback**: the pedal fills with a bright leading edge, glow, press depth and icon tilt proportional to throttle (`--throttle`, `data-throttle`), with touch selection/scroll/context-menu guarded.
- **Haptics** (`src/platform/haptics.js`): light press tap 14 ms, soft 25/50/75 % ticks (8 ms, 45 ms rate limit), firmer 100 % detent 28 ms, release tap 10 ms, gearshift tick 8 ms. Guarded `navigator.vibrate()`; the Android APK declares `VIBRATE` via `scripts/android-permissions.mjs` in CI (no native plugin). Haptics toggle (default on, `engine-lab-haptics`) lives in Workspace settings, EN/KO.
- **Tested**: 325 Node tests (10 new in `tests/v3150-accel-haptics.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.15.0 / subtitle V3.15. Physical vibration feel and real-device touch latency are not verified in headless Chromium.

## V3.14 — Deep bug audit, round 3 (mechanism timing, gauge arcs, misfire cadence)

- **Fixes**: cam lobes are phase-locked to each cylinder's firing offset (all inline/V/W/boxer engines); diesel cylinder hardware (direct injector + glow plug) is chosen by fuel, so `hybrid_diesel`, `hybrid_truck`, `truck13` and `marine100` are no longer drawn with a petrol spark plug; Digital Bar, Sport GT compact and Cyber Neon compact cluster arcs fit their viewBoxes (clipped arc ends removed); audio misfire pops follow `misfirePopHz` (1.6–6 Hz) instead of a fixed ~11 Hz retry; Compare uses the live custom engine build instead of the stock catalog engine; the smoke test keeps throttle on (keyboard) while tapping the boost badge so the Boost→Fuel Cut swap no longer detaches the click target, and waits for the async sound start and persisted settings (CI flake fix).
- **Tested**: 315 Node tests (7 new in `tests/v3140-bugs.test.js`), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.14.0 / subtitle V3.14.

## V3.13 — Deep bug audit & mechanical detail upgrade

- **Bug audit fixes**: Prius power-split EV/regen motor whine was silent because the audio telemetry mapping captured a mount-time `spec` (now pure `audioTelemetryInput(state, config, spec)` with the current engine spec); reverse speed showed 0.0 km/h in the speedometer/clusters and negative km/h in the drive readout (now magnitude via `displaySpeed`, gear `R` carries direction); Cyber Neon compact mini arcs and Sport GT compact progress arc were out of scale (new `progressArc`); V/W/boxer main-bearing caps clustered in pairs (new `journalPositions`: V8/W16 5 journals, V6 4, boxer4 3, boxer6 4); missing `common.dismiss` i18n key; blocked/iOS-interrupted `AudioContext` resume handled; GPU textures/env map/RoomEnvironment disposed and rebuilt after a WebGL context restore (env + FX sprite layer); ember budget counter fixed; overheat steam plume made bold enough to read.
- **Deep 3D mechanical detail** (`src/render/mechanics/` new module — `model.js` pure layout, `build.js`, `update.js`, `index.js`): counterweights per crank layout (crossplane heavy / flat-plane light), forged main-bearing arches, piston oil-ring pack + skirt + valve reliefs + oil-jet spray, valve collets / cam towers / valve-cover rails / cam sprocket bolts / idler + tensioner rollers / water-pump pulley & belt (true belt-speed scroll), plenum runners, fuel rail, injector bosses, COP coils, throttle flange, catalyst canister + O₂ bung + heat-discoloured exhaust tint, turbo downpipe flanges, intercooler core + fin pack + pipes, wastegate actuator, block ribs, head gasket/bolts, oil filter + oil cooler. Shared geometries + `InstancedMesh` keep draw calls low; cutaway readability kept (exhaust stays behind the block, glass unchanged).
- **Guards & docs**: `render/` layer added to `tests/architecture.test.js`, `scripts/module-report.mjs` enforces it; `ARCHITECTURE.md` module map updated; 308 Node tests (11 new in `tests/v3130-bugs-detail.test.js`), build, Playwright smoke (desktop / Pixel 7 / 320×480 / landscape / offline) and closeup screenshots of Elantra N, Mustang GT and 911 GT3. Version 3.13.0 / subtitle V3.13.

## V3.12 — Modular foundation (stage 1, zero behaviour change)

- **Split the "junk-drawer" modules** (pure moves + re-export shims kept for one release):
  - `src/uiPrefs.js` (440 lines / 69.6 KB) → `src/ui/i18n/{en,ko,index,terms,tips}.js`, `src/ui/prefs.js`, `src/ui/status.js`, `src/audio/prefs.js`
  - `src/audioModel.js` (493 lines / 33.6 KB) → `src/audio/model/{firing,waveform,character,events,mix,params}.js` + `index.js` barrel (33 public names)
  - `src/clusterStyles.js` → `src/features/cluster/{registry,clusterMath}.js` (storage stays in `src/ui/prefs.js`)
- **Core moved under `src/core/`**: 28 pure modules in `math/`, `engine/`, `drivetrain/`, `data/`, `sim/`, `analysis/` — file contents unchanged, only import paths updated.
- **Styles split**: `style.css` → `styles/base.css`; `workbench.css` (1,293 lines / 126 KB) → 8 ordered parts (`layout`, `picker`, `controls`, `panels`, `cockpit`, `clusters`, `clusters-styles`, `responsive`) imported through `styles/index.css`; built CSS hash is byte-identical to v3.11.0. Unused `src/cockpit.css` and `src/assets/showroom/engine.webp` removed.
- **Platform layer**: `platform/storage.js` (the only guarded `localStorage` access: `safeGet`/`safeSet`/`readJSON`/`writeJSON`), `platform/clock.js` + `keyboard.js` (from `runtime.js`), `platform/viewport.js`, `platform/install.js`, `platform/AppRecovery.jsx`, `app/dialogs/InstallDialog.jsx`.
- **Docs & guard**: `ARCHITECTURE.md` (layer table, module map, storage keys, change-type file table, migration history) and `AGENTS.md` added; `docs/architecture.md` absorbed as the invariants reference; `scripts/module-report.mjs` + `npm run modules` (warn mode for legacy, enforced for new module folders); `tests/architecture.test.js` extended with layer/cycle/size/storage/i18n/barrel/core-purity guards; new `tests/v3120-modules.test.js`.
- **Verified**: 297 Node tests pass (292 in the suite at cut, +5 module tests), `npm run build` succeeds, Playwright smoke passes on desktop, Pixel 7, 320×480, landscape and offline standalone, characterization snapshot identical, `exhaust-samples.mjs` WAVs byte-identical to v3.11.0 (summary stats identical). Version 3.12.0 / subtitle V3.12; details in `ARCHITECTURE.md`.

## V3.11 — Rich exhaust sound, lift-off cut-off fix & bug audit

- **Exhaust sound v3.11** (`src/audioModel.js`, `src/audio.js`, `src/audioOffline.js`): rich asymmetric pulses (blow-down tail, tailpipe reflection, Helmholtz ring, per-cylinder lope, low throb) up to 128 harmonics; new 60–220 Hz backpressure/low-body and 800–2400 Hz metallic howl/rasp layers beside body / mid-bass / growl; overrun rumble, decel burbles, shift-cut/ignition-cut transients; 2.05× makeup gain for phone loudness.
- **Per-vehicle exhaust characters** (`exhaustCharacter`, `richExhaustHarmonics`): Elantra N crackle & bang, M340i smooth metallic I6 howl, Mustang GT crossplane V8 rumble/burble, 911 GT3 flat-six scream, Chiron W16 low + wastegate, G70 3.3T V6 growl, Prius quiet hybrid, plus I4/I6/V8/V6/boxer/W16/diesel/rotary/two-stroke fallbacks.
- **Room & boost** (`EXHAUST_ROOMS`, ConvolverNode): Off / Street / Tunnel / Dyno hall procedural impulse responses, 100–200 % volume boost and a character note in Workspace settings → Exhaust sound (`localStorage['engine-lab-exhaust-space']`).
- **Lift-off cut-off bug fixed**: overrun fuel-cut no longer silences the exhaust (fuel-cut request at `rpm>0` counts as a turning engine), master volume keeps a 0.78 floor instead of collapsing on pedal release, the volume-effect gate passes vehicle telemetry, AudioContext resumes after mobile interruptions, burst offsets stay inside the noise buffer, engine switches clear timers/state, and `useMomentaryPedal` releases on unmount / blocks context menus.
- **Tested**: 286 Node tests (8 new in `tests/v3110-exhaust-bugs.test.js`, including a continuous idle→WOT→lift-off→re-accel→brake sweep render for all 7 stock vehicles with no NaN/drop-outs/clicks), production build and Playwright smoke on desktop, Pixel 7, 320×480, landscape and offline standalone; version 3.11.0 / subtitle V3.11. Notes in `docs/exhaust-bugs-v311.md`; comparison WAVs via `node scripts/exhaust-samples.mjs <dir>`.
