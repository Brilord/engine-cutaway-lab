# Engine Cutaway Lab 3.0 — cockpit redesign

## Workspaces
- Drive: live power, torque, fuel and road telemetry; road surface, grade, axle, gearing, payload and Chiron aero modes. Hold the pedals (drag down for partial force), or use Space / ↑ and B / ↓. P / N / D remain visible in all five workspaces.
- Engineering: tap selectable 3D components, inspect live model estimates, slow the visual cycle, explode the housing, change housing opacity, and view the firing sequence and pressure diagram.
- Dyno: overlay warm full-RPM power and torque sweeps for the current and a stock or representative generic powertrain. Axes are distinct; tap the plot or set the probe slider. Tune and Data pages include setup saving and CSV export.
- Testing: test one or all 36 reference configurations, with published vehicle comparisons and explicit calibration/related-trim distinctions.
- Systems: temperature and cooling controls; toggle qualitative thermal coloring and schematic plumbing. The thermal colors use lumped block/oil temperature estimates, not CFD or physical hardware readings.

## Layout and accessibility
Desktop: left mode rail, resizable inspector (drag the divider or use arrow keys), independently scrollable workspace, and persistent analog instruments and pedals. 1–5 selects a workspace. On phones, the 3D stage starts expanded; the bottom mode bar reveals the workspace, which can be collapsed again. Landscape uses side-by-side panels. The central instrument display switches between boost/oil/coolant and trip/0–100/fuel using the page button or a horizontal swipe. Native safe-area offsets are preserved. Reduced-motion preferences disable decorative transitions.

Settings retain desktop inspector width and rendering quality locally. Adaptive rendering adjusts resolution from recent frame timing; High follows the display/browser refresh rate; Efficiency targets around 30 rendered frames/s. The solver timestep is independent of these options. No device-temperature sensor is used, and high-refresh support is not a guaranteed FPS.

## Art and offline
The original showroom illustrations are generated assets, not licensed OEM photography or exact geometry. Image generation prompt: photorealistic automotive showroom contact sheet, 3 × 2 even tiles, blue Hyundai Elantra N, gray BMW M340i, red Mustang GT convertible, navy standard Bugatti Chiron, silver Prius LE, and a cutaway engine on a stand; dark studio floor, front three-quarter view, no text. Six crops are optimized as WebP in `src/assets/showroom/`. Vehicle specs come from the independent profile datasets, not the artwork.

The full offline HTML is generated at `dist/downloads/Engine-Lab-Full.html` by `npm run build`. Includes all 3D, audio, gauges, vehicle illustrations and reference data. Requires WebGL and a browser that runs local HTML. Android APK and Windows executable remain independently built by GitHub Actions.

## Model validation
The v3 UI preserves the v2.10 physics audit: see [physics validation v2.10](physics-validation-v210.md). Run `npm test` for solver tests. Build and run `node scripts/smoke.mjs` with Playwright Chromium for desktop, phone-sized portrait and landscape, small viewport and fully offline HTML checks. Browser emulation does not certify physical Galaxy devices, native packages, or actual automotive behavior.

## V3.1 model picker
A prominent Switch engine action is visible in the app header even on narrow phones, and Change appears alongside the current model name. The picker starts with the current powertrain category and offers Engines, Vehicles and All. Search automatically searches both catalogs; e.g. V8, inline 4, diesel, boxer, Chiron. The engine-family filter and recently used items are accessible in the same dialog; recents are stored locally. Keyboard shortcut: E opens the picker, Escape closes it. Changing to a different model keeps the current workspace and resets the simulation; reselecting the active model does not reset it.


## V3.4 UI/UX overhaul
Simple/Pro modes, Korean toggle, glossary terms, status badges and phone ergonomics are documented in [ui-ux-v340.md](ui-ux-v340.md).
