# Engine Cutaway Lab v3.10.0 — Maximum graphics default, mobile-first UI/UX, hybrid auto-charge, natural engine sound

## 1. Graphics: maximum from first load

| Item | v3.9.0 default | v3.10.0 default (Maximum) |
|---|---|---|
| Quality preset | `adaptive` (auto) | `high` (Maximum) |
| Pixel ratio | adaptive 0.75–1.75 (measured 1.099 on Pixel 7: 420×664) | DPR up to **2.0** (measured 2.00 on Pixel 7: 764×1180), area cap 4.4 MP |
| Antialias | on | on |
| Shadows | off | PCF soft, 1024 map (512 adaptive / off eco) |
| Environment / reflections | off | PMREM RoomEnvironment, intensity 1.15 |
| Tone mapping exposure | 1.35 | 1.45 (ACES) |
| Frame pacing | adaptive 15.5 ms | uncapped (0 ms); adaptive 15.5 ms, eco 32 ms |
| Combustion / smoke FX budget | adaptive | max (240 smoke, 150 embers, 120 intake, 20 bursts) |

Source: `src/graphicsModel.js` (pure, unit-tested) + `src/scene.js`.

**Storage policy**
- `engine-lab-graphics` holds the active preset (`high` / `adaptive` / `eco`).
- `engine-lab-graphics-choice = 'user'` exists only after the user changes the preset in Workspace settings or uses Reset to defaults.
- Fresh load (empty storage) → `high`.
- Legacy cache from ≤ v3.9.0 without the marker (old auto `adaptive`/`eco`) → upgraded once to `high`.
- Explicit user choice survives reloads; **Reset to defaults** sets `high` and clears the marker.
- Safety kept: pixel-ratio cap (DPR ≤ 2.0, sqrt(4.4 MP / css area), floor to 0.01, ≥ 0.5), `webglcontextlost/restored` handlers, WebGL fallback message.

**Camera framing**: bounding-box fit from opaque meshes (ignores transparent glass), direction (0.62, 0.40, 0.88), ×1.05 padding. Portrait fits the tighter side; landscape/desktop fill the height within a ×1.6 horizontal cone so very wide engines never clip. Auto-refits on ResizeObserver until the user orbits (`userAdjusted`).

## 2. Mobile-first UI/UX

Measured with Playwright (fresh load, headless Chromium, Korean), before (v3.9.0) → after (v3.10.0):

| Viewport | 3D cutaway (css) | Cluster | Footer buttons | Cockpit bar | Canvas buffer |
|---|---|---|---|---|---|
| Desktop 1280×800 | 411 → 411 px | 163 px | 24–26 → 26 px (desktop unchanged) | 64 px | 1250×411 (1.00) → same |
| Pixel 7 412×915 | 604 (clipped top) → **590 px** (full, centered) | 46 px | 34–36 → **44 px** | 120 → 120 px | 420×664 (1.10) → **764×1180 (2.00)** |
| Small 360×800 | 489 → 475 px | 42–46 px | **44 px** (32 px only ≤600 px tall) | 120 px | 660×950 (2.00) |
| Landscape 844×390 | 134 px → **220 px** (two-column: 3D left 537, cluster+status right 277) | 46 → 166 px side column | **44 px** | 64 px | 1072×440 (2.00) |
| Landscape Pro expanded | 3D collapsed (35 px) → **269×183** beside 320 px workspace panel | side column | 44 px | 100 px (2 rows) | — |

- 44 px targets: header menu button, status/fault badges, cluster style pill & ⇄, cluster footer (52 px min height).
- `touch-action: pan-y` on scroll containers, `touch-action:none` on the 3D canvas, `-webkit-tap-highlight-color: transparent`, `user-select: none` on controls, safe-area insets + `100dvh`.
- Bottom sheets: grab handle (`::before`), 44 px close buttons, one-tap backdrop dismiss via `closeOnBackdropClick` (`src/dialogUtils.js`) wired to More, Lab, settings, install, part, cluster and showroom dialogs.
- Settings rows stay on one line on phones (label `max-content`, select 44 px); desktop-only panel-width row hidden on phones.
- Landscape short screens: `.workStagePanel` grid `1fr | clamp(220px,34%,300px)`, cluster styles compressed for the 220–300 px side column (dials, digital bar, F1, Sport GT, Neon, Track, Turbo, Classic).
- `tabular-nums` on live numbers; KO and EN both checked (no horizontal overflow at 412×915, 360×800, 844×390, 1280×800).

## 3. Hybrid charge-sustaining & auto-charge (v3.10)

### Bands (`HYBRID_SOC` in `src/hybrid.js`, overridable per profile)
| Name | Default | Meaning |
|---|---|---|
| low | **35 %** | Engine auto-starts at any load (P/N/D+brake standstill, low-speed driving) |
| hold | 45 % (of autoLoad ≈ 0.28) | Load hysteresis while running |
| target | **60 %** | Low-SOC charge cycle stops here |
| ceiling | **85 %** | Top guard: normal/auto charging, cruise surplus and regen stop here |
| manualCeiling | **90 %** | Manual CHG mode stop |
| taper | 8 % | Surplus charge tapers into the ceiling |

### Controller rules
- **Auto mode** — on: `soc ≤ 35` or `load ≥ autoLoad`; staying on: `load > autoLoad·0.45` or `soc < target`; top guard: only power demand above 85 %; off below threshold.
- **Chatter guard** — minimum 1.5 s on and 0.6 s off (`HYBRID_ENGINE_HOLD`), verified against 5 Hz threshold toggling (≤ 11 cycles / 20 s).
- **Surplus charging** — while the engine runs the generator supplies motor demand plus `chargeTargetKW × band × taper` (full up to 60 %, half to 75 %, trickle near 85 %); low-SOC charging holds generator speed higher (+10 % factor) until the target.
- **Regen** — brake regen (up to 65 % motor torque, charge-limit headroom vs ceiling, full above ~9 km/h, fades to zero at 1.8 km/h) **plus** lift-off/coast regen above 4.3 km/h (22–24 % motor torque, gentler cut-in). Capped by SOC headroom so SOC never exceeds 85 % (auto/EV) or 90 % (manual CHG); `tune.regen=false` disables.
- **EV mode** — engine stays off (reserve floor still protects the 1 % SOC minimum); **manual CHG** fills to 90 % and stops.
- **Power-split Prius** (`src/vehicle.js`, `PS_SOC` 30/65/80): latch starts auto-charging below 63 % (engine given a small charging throttle and higher e-CVT speed, even at a stop), stops at 68 %; surplus engine power charges up to the 80 % guard with taper; brake + coast regen; battery clamp 30–80 %.
- Non-hybrid vehicles: unchanged (all v3.9 tests pass bit-identically, including the v3.2 hybrid double-call equivalence test).

### UI
- **HybridHud** (`src/HybridHud.jsx`) overlay on the 3D view for the 7 series hybrid presets and Prius: state badge **EV / HYBRID / CHG / REGEN / READY / OFF**, SOC % with target (yellow) and ceiling (orange) marks, charge/discharge power with ▲/▼ arrows. Top-left (avoids legends/tools; moves below the quick guide when shown).
- **HybridPanel** (Pro Drive): state badge + flow, banded battery bar with 35/60/85 marks, localized auto-charge explanation.
- Test IDs: `hybrid-hud` (`data-hybrid-state`, `data-hybrid-soc`, `data-hybrid-flow`), `hybrid-hud-soc`, `hybrid-hud-flow`, `hybrid-panel`, `hybrid-panel-state`, `hybrid-panel-flow`, `hybrid-panel-soc`.

## 4. Engine sound v3.10 (`src/audioModel.js`, `src/audio.js`)

### Diagnosis of v3.9 sound
- One/two static `PeriodicWave` oscillators through a single low-pass → buzzy "oscillator drone"; no formant/muffler resonance.
- Idle was perfectly periodic (no cyclic lope/cylinder variation).
- Load only moved gain and low-pass cutoff; no intake layer, no mid-bass punch, no growl opening with rpm.
- Most idle energy sat in 25–80 Hz harmonics — inaudible/inefficient on phone speakers.
- EV/hybrid: the volume gate only allowed `combustion || fuelCut`, so electric drive and regen were silent (inverter whine never heard).
- WaveShaper was 2× oversampled with fixed curve; no sub-sonic high-pass before it.

### What changed
- **Exhaust source** (bank PeriodicWaves) → shared bus → **three parallel layers**:
  - body low-pass (`cutoffHz`, existing behaviour),
  - **mid-bass formant** band-pass, 90–350 Hz (`midBassHz = 82 + firing·0.90 + rpm·0.010 + load·35`; diesel offset higher, Q 2.2/2.6) — the "punch" audible on phone speakers,
  - **mid-growl** band-pass 500–1800 Hz (`520 + rpm·0.10 + load·420`, Q 1.6) — opens with rpm/load.
- **Intake honk**: noise band-pass at `170 + rpm·0.075 + load·300` Hz, gated by load (silent at idle).
- **Valvetrain tick**: narrow noise band at `900 + rpm·0.22` Hz, subtle.
- **Idle lope**: three sine LFOs (0.55 + n·0.08 Hz ×1, ×2.37, ×5.1; depth 0.6/0.28/0.12) modulate the exhaust bus gain up to ±11 % at idle, fading to zero with revs/load (`idleLope` pure + deterministic).
- **Load dynamics**: punch/growl/intake gains follow `loadCurve = 0.18 + 0.82·√load`; cutoff, formants and lope all smoothed with `setTargetAtTime`.
- **Master chain**: 36 Hz sub-sonic high-pass → 4× oversampled warm tanh soft clipper (`softClip`, normalized ±1) → glue compressor (−18 dB, 12 dB knee, 10:1, 4 ms / 150 ms) → master gain (`masterGain ≤ 0.5`).
- **Pops/blow-off**: gains trimmed (pop ×0.72, peak cap 0.42), slightly wider spacing; only at fuel cut / boost lift as before.
- **Hybrid coupling**: `audioActive()` keeps volume open for electric motor/regen whine while ICE layers are silent in EV; ICE restart/CHG fades in via smoothed gains (exhaust, punch, growl, intake, lope all ramp). Power-split Prius feeds motor assist + regen and shaft speed to the inverter whine.
- **Offline verification** (`tests/v3100-hybrid-audio.test.js`): formant ranges/scaling, diesel vs gas, idle lope depth/zero at high rpm, soft clip bounds/monotonicity, `exhaustBandEnergy` phone balance (mid-bass + growl > sub-bass) and cross-plane vs flat-plane separation, EV silence of all ICE gains with whine alive, parameter bounds for every engine, audio graph source tokens.

### Limits of verification
- Headless Chromium was used for smoke tests; Web Audio in headless has no physical speaker. Timbre, loudness balance and perceived realism on an actual Android phone speaker were **not** auditioned — please listen on the device (and adjust volume/exhaust balance/preset if needed).

## 5. Tests & build
- 278 Node tests pass (`npm test`): 255 existing (version assertions bumped to 3.10.0) + 9 in `tests/v3100-improvements.test.js` + 14 in `tests/v3100-hybrid-audio.test.js`.
- `npm run build` → `dist/` + `Engine-Lab-Full.html` (1380 KiB).
- Playwright smoke passes: desktop 1366×900, Android portrait (Pixel 7), small portrait 320×480, Android landscape 915×412, offline standalone (fresh Maximum graphics, legacy migration, explicit eco persistence, 44 px targets, backdrop dismiss, hybrid HUD/panel EV·CHG, Prius HUD, 8 cluster styles, sound toggle with new audio graph).
