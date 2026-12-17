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

This is an educational kinematic visualization rather than manufacturer CAD or a combustion/thermodynamic solver. Crank throw, connecting rod and piston travel follow the slider-crank equation. All modeled engines are four-stroke and even-fire globally; V8 bank timings differ. Some crankshaft details (including V6 split pins), valve timing, clearances, casing and audio are simplified. Audio is synthesized, not a recording of a real engine. At high RPM real-time animation can alias; use slow motion for inspection. WebGL is needed for the 3D view. The package deliberately omits a dependency lockfile until npm install can be run; commit the generated package-lock.json after installation.

## Manual Drive Lab

Default view is now a six-speed manual vehicle simulator. The original nine-engine cutaway remains in its own tab. The driving mode uses a fixed 120 Hz longitudinal physics model and a shared Three.js renderer for the road and clutch views. Press the clutch fully to select a gear, apply throttle and gradually release it. Sliders hold position; touch buttons temporarily apply a pedal. W/S/C operate throttle/brake/clutch when focus is outside controls. Switch between road and clutch visualizations without resetting the simulation; switching between the top-level engine and drive labs resets the current lab. Road surfaces include dry, wet, uphill and downhill. Clutch torque is capacity-limited, with slip heat and fade, static coupling, stall and manual restart. The illustrative model assumes ideal gearing and traction-limited force; it does not model steering, individual tire dynamics, drivetrain elasticity or real vehicle calibration. Mobile mode caps resolution and draw rate, and stops simulation when the page is hidden.
