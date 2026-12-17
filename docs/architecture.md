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
