# Engine Cutaway Lab v3.3.0 — physics-driven procedural engine sound

All engine audio is synthesised live in the browser with the Web Audio API from the
live simulation state. No recordings are used. The synthesis model lives in
`src/audioModel.js` (pure functions, unit-tested in Node); `src/audio.js` is only a
player that builds a bounded audio graph and applies the model's parameters.

## 1. Exhaust pulse synthesis from geometry

- **Firing frequency** (`firingFrequency(rpm, engine)`): `RPM · n / 120` for a
  four-stroke, `RPM · n / 60` for a two-stroke, and `RPM · n / 60` for the
  twin-rotor rotary (each rotor fires once per eccentric-shaft revolution, so
  2 events per rev). `cycleFrequency(rpm, engine)` is the fundamental of the
  repeating exhaust waveform: `RPM / 120` (four-stroke), `RPM / 60` (two-stroke,
  rotary). Every waveform fundamental and harmonic therefore tracks RPM exactly;
  the Web Audio oscillator receives the cycle frequency directly (no resampled
  buffer, no pitch aliasing).
- **Firing order and per-bank pulse trains** (`firingSchedule`, `bankPattern`):
  each cylinder's firing angle is `firing order index × cycle / n`, grouped by
  bank (left/right for V, W and boxer layouts). Each bank drives its own
  oscillator through a stereo panner, so the two exhaust manifolds are synthesised
  separately. Computed bank intervals (crank degrees):

  | Engine | Bank intervals | Character |
  |---|---|---|
  | I4 / I6 / I3 / I5 | 180 / 120 / 240 / 144 evenly | even-fire buzz; I3 & I5 keep half-order rumble |
  | V8 crossplane (`v8c`) | 270 · 180 · 90 · 180 per bank | uneven burble |
  | V8 flat-plane (`v8f`) | 180 · 180 · 180 · 180 per bank (banks alternate every 90°) | even high-rpm scream |
  | Boxer4 (`boxer4`) | 180 · 540 per bank | paired pulses + gap (boxer burble) |
  | Boxer6 (`boxer6`) | 480 · 120 · 120 per bank | uneven flat-six pulse |
  | V10 / V12 / W16 | individually uneven per bank | multi-cylinder texture |

- **Periodic waveforms** (`exhaustSamples`, `exhaustHarmonics`): each bank's
  pulse train (exponential combustion pulse with ring per architecture:
  diesel sharp/low, two-stroke sharp with expansion-chamber ring, rotary buzz) is
  sampled over one engine cycle, mean-removed, normalised, and Fourier-analysed
  into up to 40 harmonic coefficients passed to `OscillatorNode.setPeriodicWave`
  (browser band-limits the harmonics, so impulsive pulses do not alias).
  Odd-cylinder four-strokes, boxers and radials add a half-order (crankshaft-rate)
  rumble component that an even pulse train would cancel.

## 2. Live physics linkage (`audioParams`)

`audioParams(state)` maps the solver state to finite, clamped synthesis
parameters (never NaN):

| State | Sound |
|---|---|
| `rpm`, `throttle`/`load` | cycle/firing frequency, exhaust gain, low-pass cutoff (brightness), noise bed |
| `fuelCut` (rev limiter / overrun) | exhaust gain drops to 5 %, random pop/bang bursts at `popRateHz = (rpm−2000)/900` (≤ 9 Hz), bounded by 3 concurrent voices |
| `knock` (knock-risk index > 0.55) | high-frequency ping band (2.2–6.4 kHz) proportional to excess risk |
| `diesel` | low-mid combustion clatter noise (band-pass at 86 Hz + 6·n, load-scaled) |
| `twoStroke` | narrow expansion-chamber ring at 2× firing frequency |
| `rotary` | rotor buzz layer at 3× firing frequency |
| `boost`, `turboShaftRPM` | spool whistle frequency `300 + 0.018·shaftRPM` Hz, level from boost; **blow-off / wastegate flutter** noise burst when the throttle closes (or fuel cut starts) from ≥ 0.35 bar boost (`blowOffEvent`) |
| `motorKW`, `motorRPM`, `regenKW` | EV/inverter whine at `motorRPM/60 × 6` Hz (saw + 2.02× harmonic), level from motor/regen power, silent when the motor is off |

## 3. Audio graph, safety and UX

- AudioContext is created and resumed only from the Sound button gesture
  (`toggleAudio`); all nodes are built once in `EngineAudio.buildGraph()` and
  updated with `setTargetAtTime` smoothing — no node is created per frame.
- Transient voices (pops, blow-off, wastegate flutter) are capped
  (3 pops, 6 bursts) and clean themselves up on `ended`.
- Signal chain: mix → soft saturation wave-shaper (`tanh`) → dynamics compressor /
  limiter (−16 dB threshold, 12:1) → master gain → destination. The master gain
  curve is `clamp(volume)·intensity·0.5` (`masterGain`), so even full throttle
  with many layers cannot exceed the limiter's headroom.
- Volume slider and Sound on/off behave as before; audio only plays while the
  engine is running or in fuel cut (so limiter pops are audible); sound is muted
  when paused or when the app is hidden.
- Only ~14 persistent nodes exist regardless of engine type (2 exhaust bank
  oscillators, rumble, noise bed, diesel clatter, ring/buzz, knock, whistle,
  2 motor oscillators + filter, filter/bus/nodes), suitable for mobile.

## 4. Tests

`tests/audio-model.test.js` (8 tests, part of the 193-test Node suite):

1. firing/cycle frequency formulas for 4-stroke, 2-stroke and rotary;
2. per-bank interval patterns: crossplane uneven vs flat-plane even alternation,
   boxer pairing, firing schedule order;
3. harmonic spectra separate architectures (crossplane vs flat-plane, I4 4th
   order, I6 6th order, I3 half-order rumble + 3rd order, boxer burble);
4. every one of the 36 presets produces finite, DC-free, normalised waveforms
   and harmonics;
5. rpm/load/fuel-cut/knock/diesel/two-stroke/rotary/turbo parameter responses;
6. hybrid/EV motor whine vs motor speed, power, regen and standstill;
7. blow-off trigger only on throttle lift under boost (incl. limiter cut);
8. NaN/garbage telemetry sanitised and master gain bounded.

## 5. Limitations

The sound is procedural synthesis, not recordings or measured exhaust spectra.
Tone parameters (pulse decay, ring depth, half-order rumble weights, filter
cut-offs) are engineering estimates; final listening balance on real phone
speakers/headphones was not verified in this environment (no audio device in
the CI/headless browser), so volume/tone may need a device listening pass.
