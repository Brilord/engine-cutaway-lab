> **v3.12.0**: 모듈 경계·레이어 규칙·저장 키·경로 이력은 루트 [`ARCHITECTURE.md`](../ARCHITECTURE.md)로 이관했다. 이 문서는 v3.11까지의 경로 기준으로 쓰인 물리 모델 불변식 참고 자료로 남겨 둔다(파일 경로는 `src/core/…`로 이동되었고 `audioModel.js`·`uiPrefs.js`는 분할됨).

# Engine Lab architecture

## Dependency direction

- `main.jsx` composes the application; it does not implement physics or timers.
- View components (EngineStage, DesktopPanels, MobileConsole, Navigation, EngineControls, DriveControls, Monitor, BenchPanel) consume the controller's public state and actions.
- `useEngineLab.js` owns application controls, engine selection and renderer/audio lifecycle. `runtime.js` owns the fixed-step clock and keyboard bindings; `useMomentaryPedal.js` owns pointer/keyboard pedal interaction.
- `simulation.js` is a deterministic state transition. It plans the transmission once, computes crank motion, fuel/boost/output, reconciles hybrid power, integrates vehicle motion and updates thermal state and counters.
- `transmission.js` handles gear ratios, hysteresis, shaft RPM and converter target; `longitudinal.js` handles force/work/integration/heat; `vehicle.js` composes these. `engineDynamics.js` and `hybrid.js` isolate crank control and electrical balance. Existing engine, consumption, turbo and bench modules remain pure.
- `scene.js`, its visual submodules and `audio.js` are output adapters. Physics does not import them.

## Units and invariants

Internal road velocity m/s; distance m; torque Nm; angular speed rad/s (RPM at interfaces); power kW; brake energy J; fuel L or kg; time s. Display speed = velocity × 3.6. Wheel work ≤ available shaft energy × modeled driveline efficiency. Brakes cannot propel the vehicle or consume heat at rest. P is guarded by the UI; N decouples wheel speed from engine RPM. Hybrid DC bus: battery kW = motor kW / 0.90 + starter kW − generator kW. SOC reserve is 1%. Physics runs at 100 Hz with bounded catch-up; 3D playback speed changes only visuals.

## Tests

Run npm test for model and architecture checks, npm run build for the production bundle, and the browser smoke script after installing Playwright. CI runs desktop and Android-viewport startup/driving checks. These are engineering demonstrations; no OEM torque curves, converter maps, hydraulic brake hardware, tire-slip model, or road-test calibration is included. Approximate converter RPM is a bounded target, not a fully coupled clutch torque solver. Generic vehicle parameters are explicitly assumed.

## Engine-specific transmission profiles

`transmissionPresets.js` owns representative ratio sets, application-dependent RPM thresholds, shift durations and top-gear design speed. `vehicleSpec` resolves the selected engine's profile and computes a fixed final drive from redline and wheel circumference. `transmission.js` uses that profile for all gear kinematics. The UI reads the same data through `TransmissionPanel`; no separate display-only ratios. Hybrids use motor reduction; marine and radial engines use fixed shaft reduction and virtual bench speed. Design speed is not a guaranteed maximum road speed.

## Realism model boundaries (v2.5)

`combustion.js` owns normalized cylinder volume (cm³), estimated manifold pressure and airflow, absolute cylinder pressure (bar), burn activity and qualitative knock index. The pressure cycle is polytropic with a prescribed heat-addition envelope, not numerically integrated chemical kinetics. Output remains a separate reduced-order fuel-energy estimate, so the illustrated P–V loop is not an independently calibrated indicated-work calculation. No Wankel piston-pressure model is fabricated. `engine.js` owns illustrative cam profiles and two-stroke port phases; the scene uses the current tuning and burn activity.

`traction.js` owns road friction coefficients, longitudinal axle load-transfer, demanded-force grip limit and brake fade. Road grade is a signed opposing force; the road model remains forward-only. Slip index measures excess traction demand, not measured tire angular velocity. `transmission.js` provides progressive coupling and conditional multiplication; shaft power bounds longitudinal work. The converter/clutch model is quasi-static rather than a simultaneous shaft dynamics solver. Transmission temperature is approximate heat capacity and cooling.

Regeneration uses actual mechanical brake force × traveled distance × 0.82 divided by timestep for recovered DC kW; friction work alone heats brakes. The hybrid bus now subtracts recovered DC power in addition to generator power: battery kW = motor kW / 0.90 + starter kW − generator kW − regen kW. Battery charge headroom caps both generation and regenerative recovery; the remaining requested deceleration uses friction braking within tire grip. The 100 Hz pure simulation and existing engine-specific transmission catalog remain unchanged. New view panels consume these models without importing React into physics.

## v3.2 model additions

- `physicsMath.js airDensityRatio(ambientC)` is the single ideal-gas density ratio (25 °C reference) consumed by `combustion.js airCharge()` and `longitudinal.js resistance()`.
- `stockFuel.js` is a physical part-load BSFC model (FMEP + PMEP + load-dependent indicated efficiency anchored to the calibration peak efficiency) for the five stock vehicle profiles.
- `transmission.js` adds `converterCoupling()` (speed-ratio torque ratio and efficiency), `gradeShiftBias()` / grade-aware `selectGear()`, `planTransmission()` manual (M) request handling with over-rev refusal, `reverseRatio()` and `REVERSE_LIMIT_KMH`. `isDriving()` marks D/M/R.
- `traction.js` adds `absBrakeForce()` (ABS slip/lock proxy) and `advanceBrakeFade()` (thermal fade hysteresis, 250–320 °C band).
- `vehicle.js advanceVehicle()` handles signed road speed for reverse, aerodynamic downforce normal load, ABS, fade state and converter efficiency-based slip heat; `integrateLongitudinal()` holds at rest for forward motion and allows negative velocity only under reverse drive.
- `simulation.js` evaluates the hybrid engine capability once (`tunedOutput`), queries `hybridMotorAvailableKW()` before the wheel step and settles the bus once with `hybridPower()`; `bench.js shaftLimitedOutput()` applies the generator shaft cap.
- The selector set is P/R/N/D/M (`DriveControls.jsx SELECTORS`, `useEngineLab.js changeSelector/shiftManual`); bench engines allow only N.

## v3.3 audio model

- `audioModel.js` is pure (imports only `engine.js` geometry and `physicsMath.js` clamp): `firingFrequency`/`cycleFrequency`, `firingSchedule`/`bankPattern`, `toneProfile`, `exhaustSamples`/`exhaustHarmonics`/`harmonicSpectrum`, `audioParams(state)`, `blowOffEvent(prev,next)`, `masterGain(volume,intensity)`.
- `audio.js` (`EngineAudio`) builds one bounded Web Audio graph and applies `audioParams`: 2 bank oscillators (PeriodicWave), rumble, noise bed, diesel clatter, ring, knock band, turbo whistle, motor saw+harmonic, exhaust filter, tanh drive and compressor/limiter. `useEngineLab.js` passes the live solver state each tick; `tests/audio-model.test.js` covers the model in Node.


## v3.4 UI layer
- `uiPrefs.js` is pure (no React/DOM): `readUiPrefs`/`writeUiPref` (localStorage keys `engine-lab-ui-mode`, `engine-lab-ui-lang`, `engine-lab-ui-tips`), `detectLanguage`, `STRINGS` + `translate(lang,key,params)` (en/ko dictionaries with key parity), `TERMS`/`termInfo` glossary, `statusBadges(state)` (five badges with severity, value, pct), and `quickTips(lang)`.
- `UiContext.jsx` provides `UiProvider`/`useUi()` (mode, language, tips state), the `Term` tooltip span and the `Glossary` list. `UiWidgets.jsx` renders `StatusBadges` (in the stage cluster foot) and `QuickGuide` (inside the cutaway view).
- `Workbench.jsx` switches between Simple (stage only) and Pro (mode rail + workspace panel) from the same components; `EngineStage.jsx` adds the digital Simple cluster strip on phones. Playwright `scripts/smoke.mjs` verifies both modes, Korean labels and 320×480/landscape fit.
