# v3.11.0 — Rich exhaust sound + lift-off cut-off fix + bug audit

## Why it sounded thin, and why the sound cut out on lift-off

1. **Fuel-cut silence (root cause of "악셀을 놓으면 소리가 끊김")**: `power.js` reports `combustion:false, fuelCut:true` during overrun/rev-limiter, because a fuel-cut engine is still spinning. The v3.10 `audioParams()` only accepted `fuelCut` when `input.combustion !== false`, so it computed `fuelCut = false`, `running = false` and **every exhaust layer dropped to zero**. No overrun rumble, no pops, no burbles — the exhaust simply went silent the instant the throttle closed above ~idle+450 rpm. Fixed by treating a fuel-cut request at `rpm > 0` as a turning engine.
2. **Master-volume collapse on release**: `useEngineLab.js` computed the master volume as `volume × (0.30 + 0.70·√throttle)` — releasing the pedal from 100 % to 0 % cut ~10.5 dB in ~60 ms on top of the layer loss. Now a `0.78–1.00` floor keeps the master steady while the model itself shapes idle / load / overrun.
3. **Stale hybrid gate in the volume effect**: the `useEffect` gate called `audioActive()` without `vehicle` telemetry, so power-split EV/regen could zero the volume the tick had just set; it now passes the same arguments/deps as the tick.
4. **No resume after mobile interruption**: `AudioContext` was never resumed after a WebView/OS interruption or tab switch. `resumeIfNeeded()` (throttled 600 ms) runs on update and on `visibilitychange`; `statechange` resets cached params.
5. **Burst sample offset past the 2 s noise buffer** (bursts up to 2.2 s): offset is now clamped to `2.0 − duration − 0.1`.
6. **Duplicate raw `localStorage.setItem('engine-lab-graphics')`** in an effect without try/catch (storage is already handled safely by `graphicsModel.writeQuality`); replaced with the guarded writer.
7. **Engine switch left stale timers/state**: `setEngine` now clears pop/burble/misfire timers and resets `lastState`/`lastParams` so blow-off / shift-cut events cannot fire across an engine change.
8. **Pedal hook**: `useMomentaryPedal` releases on unmount while pressed (no stuck throttle after a view/engine switch), ignores non-primary pointers, prevents the long-press context menu, and guards Enter/Space with an active flag.

## New exhaust engine

- **Rich pulse waveform** (`richExhaustSamples`, `richExhaustHarmonics`): asymmetric blow-down pulse (fast attack + long pressure tail), delayed quarter-wave tailpipe reflection, muffler Helmholtz ring, deterministic per-cylinder trim/timing lope, low backpressure throb and half-order rumble. Up to **128 harmonics**, with exhaust-muffler roll-off compensation so 500 Hz–3.5 kHz carry real energy.
- **Vehicle exhaust characters** (`EXHAUST_CHARACTERS`, `exhaustCharacter`): Elantra N (I4 turbo crackle & bang), M340i (I6 smooth metallic howl), Mustang GT (crossplane V8 deep rumble & burble), 911 GT3 (flat-6 9,000 rpm scream), Chiron (W16 colossal low + wastegate), G70 3.3T (V6 mid growl), Prius (quiet hybrid), plus architecture fallbacks (I4/I6/V8c/V8f/V6/boxer/W16/diesel/rotary/two-stroke).
- **Five parallel layers + overrun**: body low-pass, mid-bass formant (90–350 Hz), mid-growl (500–1800 Hz), new **60–220 Hz backpressure/low body** and **800–2400 Hz metallic howl/rasp**, plus an **overrun rumble path** that keeps the exhaust alive when fuel is cut on lift-off. Deceleration **burbles** at lower rpm join the existing overrun pops; **shift-cut / ignition-cut** transients use `shiftCutEvent()`.
- **Procedural room** (`EXHAUST_ROOMS`, ConvolverNode): Off / Street (default, subtle) / Tunnel (long flutter echo) / Dyno hall — synthesised stereo IR (damped noise + flutter taps), no recordings. **Volume boost** 100–200 % in Workspace settings, stored in `localStorage['engine-lab-exhaust-space']` (v3.5 tuning key untouched).
- **Dynamics**: 36 Hz sub-sonic HP → 4× oversampled tanh soft clipper → glue compressor → **2.05× makeup** → master. All parameter changes remain `setTargetAtTime`; layer gains use longer (0.085–0.11 s) time constants.

## Verification

- **286 Node tests** (278 existing + 8 in `tests/v3110-exhaust-bugs.test.js`), including a **continuous offline sweep** (`src/audioOffline.js`, renders the same frame stream a real `stepSimulation` drive produces: idle → WOT → lift-off → re-accel → brake → idle) for all 7 stock vehicles: 0 NaN, no silent 50 ms window while running, lift-off RMS ≥ 33 % of WOT (actual 42–79 %), no >14 dB envelope jump between adjacent 50 ms windows, max sample jump < 0.35.
- **FFT band shares (40–220 / 220–800 / 800–3500 Hz)** at steady 4,000 rpm WOT: GT3 0.05/0.16/0.78, M340i 0.19/0.22/0.59, Mustang 0.16/0.67/0.17, Chiron 0.23/0.43/0.34, Elantra 0.27/0.48/0.24, G70 0.40/0.32/0.28, Prius 0.62/0.28/0.10.
- **WAV samples** generated with `node scripts/exhaust-samples.mjs <dir>` (22.05 kHz 16-bit mono, 8.2 s each, ~361 KB): all 7 stock vehicles.
- Playwright smoke on desktop, Pixel 7, small phone, landscape and offline standalone passes; new settings controls (Exhaust space, Volume boost, character note) and lift-off sound persistence are checked.
- Limit: headless Chromium (SwiftShader) only — real phone speaker tone and loudness still need a real-device listen.
