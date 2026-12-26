# Instrument cluster style collection — v3.8.0

Eight live instrument cluster styles driven by the same solver telemetry (`rpm`, `maxRPM`, `speed`, `gear`, `selector`, `shiftTime`, `hp`, `torque`, `boost`, `boostLimit`, `oilPressure`, `coolant` / metal temp, `trip`, `zeroTo100`, `fuelL`, `throttle`, `brake`, `paused`, `hybrid`).

## Styles

| # | id | Name (KO / EN) | Look |
|---|----|----------------|------|
| 1 | `classic` | 클래식 아날로그 / Classic Analog | Original twin analog dials (`Gauge` + `SpeedGauge` from `AnalogCluster.jsx`), red needles, centre power/gear block. Unchanged markup and CSS. |
| 2 | `digital-bar` | 디지털 바 / Digital Bar | Honda S2000-inspired 28-segment RPM bar arc (cool → amber → red), monospace speed, gear and stat strip. |
| 3 | `f1-shift` | F1 시프트 라이트 / F1 Shift-Light | 15-LED shift strip (green → amber → red, all red LEDs flash at ≥97 % of the rev ceiling), huge italic gear digit, speed, RPM, Δ 0–100, boost/oil/temp bars. |
| 4 | `sport-gt` | 스포츠 GT / Sport GT | Porsche-inspired centre hero tachometer (numbered 0–9 ×1000, orange needle, redline arc, digital RPM window) flanked by a compact speed dial + gear and three mini ring dials (boost, oil, temp) with power figure. |
| 5 | `jdm-amber` | JDM 레트로 앰버 / JDM Retro Amber | Warm amber backlit 90s Japanese dials: custom tick dials with amber needles, redline glow, amber digital readouts, and analog-feel boost/oil/temp mini tick meters. |
| 6 | `cyber-neon` | 사이버 네온 아크 / Cyber Neon Arc | Glowing cyan (RPM) and magenta (speed) 280° arcs with a bold digital centre: gear, power/torque, boost, oil, temp. |
| 7 | `minimal` | 미니멀 클린 / Minimal Clean | Thin EV-inspired progress ring (RPM) with a large light-weight speed number, big RPM and power numbers, one quiet data row. |
| 8 | `track` | 트랙 텔레메트리 / Track Telemetry | Circuit telemetry: dual concentric rings (RPM outer, speed inner), tiles for power/torque, 0–100, trip & fuel, live boost/oil/temp bars and throttle/brake load bars. |

## Switching & persistence

- **Cluster pill** in the cluster footer: `계기판` / `Cluster` + current style short name (gauge icon). Tap the main half to open the visual picker sheet; tap **⇄** (`clusterStyleNext`) to cycle to the next style in one tap (wraps `classic → … → track → classic`).
- **Picker** (`ClusterControls.jsx`): a `<dialog class="workDialog clusterDialog">` (bottom sheet on phones) with 8 options, each with a miniature SVG swatch from `ClusterPreview` and a one-line description. Selecting applies immediately, persists and closes.
- **Persistence**: `engine-lab-cluster-style` in `localStorage` via `readClusterStyle` / `writeClusterStyle` / `normalizeClusterStyle` / `nextClusterStyle` (`src/clusterStyles.js`, re-exported from `src/uiPrefs.js`). Invalid values fall back to `classic`; storage errors are swallowed.
- **UiContext** exposes `clusterStyle`, `setClusterStyle(id)` and `cycleClusterStyle(step)`.

## Shared test IDs & accessibility

Every style keeps `data-testid="analog-rpm"`, `data-testid="vehicle-speed"`, `data-testid="vehicle-gear"` and `data-testid="cluster-gear"` present and accurate:

- `analog-rpm`: rounded RPM with thousands separator (e.g. `5,842`).
- `vehicle-speed`: km/h to 1 decimal (`65.9`); the track cluster also labels `km/h` after it.
- `vehicle-gear`: gear + drive-mode suffix (`D3 · GEAR`, `M1 · MANUAL`, `R · REVERSE`, `D · E-DRIVE`, `D3 · SHIFT`).
- `cluster-gear`: central cluster gear (`D3`, `N` on a stationary bench, hybrid `D`/`M`).

In the compact phone-Simple views the `vehicle-gear` node is visually clipped (still in the DOM and accessibility tree) so the single visible gear digit is not duplicated. All 8 styles and all picker strings exist in KO and EN under `STRINGS` (`cluster.style.<id>`, `cluster.style.<id>.short`, `cluster.style.<id>.desc`, `cluster.*`).

## Responsive behaviour

- **Desktop Simple & Pro**: full cluster layout; desktop uses the full-width stage (max content widths 800–980 px, centred).
- **Phone/tablet Simple** (`max-width:900px`, coarse pointer): `InstrumentCluster` detects phone layout (`matchMedia`, same query as CSS) and renders the style's **compact** view instead of the large dials. Height stays 42–52 px so the 3D stage keeps its room (measured: Pixel 7 602 px, 320×480 180 px, landscape unchanged).
- **Phone/tablet Pro**: full style layout at reduced sizes (Pixel 7 cluster 97–176 px, 320×480 61–103 px, 915×412 landscape 83–101 px; stage stays ≥ 76 px with an open panel).
- **Small portrait 320×480 / short landscape 915×412**: dedicated media rules shrink dials, fonts and hide non-essential sub-rows; short-landscape track switches to a single-row ring + tiles + bars layout so the 3D stage is not collapsed.

## Pure helpers tested in Node (`tests/v380-improvements.test.js`)

`clamp01`, `rpmRatio`, `shiftLightState`, `segmentedRpmBar`, `ringProgress`, `polarPoint`, `arcPath`, `temperatureGauge`, `boostGauge`, `oilGauge`, `pedalLoad`, `gearTexts`, `formatRpm`, `formatSpeed`.

## Verification

- `npm test`: 245/245 (5 new v3.8 tests in `tests/v380-improvements.test.js`; v3.6/v3.7 version assertions updated to V3.8).
- `npm run build`: production bundle + `Engine-Lab-Full.html` (1307 KiB).
- `node scripts/smoke.mjs`: PASS desktop, Android portrait (Pixel 7), small portrait (320×480), Android landscape (915×412), offline standalone — including picker (8 options/swatches), all four shared test IDs per style, one-tap cycling, reload persistence, compact phone views keeping the 3D stage generous, Pro full layouts, and offline cluster switching.
