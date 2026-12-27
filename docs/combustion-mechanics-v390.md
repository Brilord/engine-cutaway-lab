# Engine Cutaway Lab v3.9.0 — cinematic combustion / smoke and concrete engine mechanics

v3.9.0 answers two requests in one release: `"이거 연소랑 연기 구현좀 화려하게 구현해봐"` and
`"엔진을 더 구체적으로 설계해봐 진짜 엔진이 작동되는 것처럼"`. All physics, gauges (8 cluster styles),
fault modes, audio and the simplified first screen (v3.7.0/v3.8.0) are preserved.

## 1. Combustion, gas flow, smoke and afterfire (`src/fxModel.js` + `src/combustionFx.js`)

**Pure model (`fxModel.js`, Node-tested)**
- `combustionFxState()` turns live telemetry (power phase/fuel cut, rpm, throttle, turbo boost, lambda,
  bench exhaust temperature, faults, exhaust preset, pop intensity) into every visual parameter.
- `flamePalette()` — fuel/mixture colour temperatures: normal gasoline white → yellow → orange,
  lean / high-boost and LPG / Hydrogen cool cyan-blue, Ethanol teal, Diesel deep amber.
- `flamePhase()` — same ignition timing envelope as `burnActivity()` (4-stroke and 2-stroke), plus
  `spark` (ignition arc window) and flame-front progress `f`.
- `misfireFlame()` — weaker flickering flame and skipped firings while the misfire fault is active.
- `popRatePerSecond()` — afterfire events/sec from overrun fuel cut, throttle lift on Sport/Track and
  misfire backfires (`POP_PRESET_SCALE` stock .5 / sport 1.4 / track 2.6).
- `fxBudget(quality)` — particle budgets follow the existing Rendering quality (high / adaptive / eco).
- Effect mode: `enhanced` (default, cinematic) or `basic`; persisted in
  `localStorage['engine-lab-combustion-fx']` (`readFxMode/writeFxMode`).

**Renderer (`combustionFx.js`, Three.js point-sprite shader + procedural canvas textures)**
- One custom `ShaderMaterial` for all particle systems (per-particle size, rotation, alpha, colour;
  `tonemapping_fragment` + `colorspace_fragment` for the ACES pipeline) with textures generated at runtime on
  a canvas: soft flame blob, glow, star spark, and a fbm-noise smoke puff (256 px).
- **Per-cylinder volumetric flame**: white-hot core → yellow/orange body → outer glow, travelling down the
  chamber with the burn front, a short combustion **afterglow** (so flames stay visible at 6,000+ rpm), a
  bright blue-white **spark arc** at the plug tip, and misfire flicker/skip.
- **Intake**: helical cool-cyan air stream into each cylinder while the intake valve is open
  (density/speed follow throttle, RPM and boost) plus **fuel-injector mist** synced to the intake stroke
  (port injection) or near TDC (direct injection, diesel).
- **Exhaust**: hot gas wisps leaving each exhaust valve, a full exhaust header **behind** the block
  (collector + tailpipe, so the cutaway chamber stays clear) with heat emissive (cherry red → orange) and a
  halo glow; the turbo turbine housing shares the same heat glow (`turboScene.js` `hotMat.emissive`).
- **Smoke plume** from the tailpipe: state-driven `haze` (thin steam/heat haze) → `soot` (dense
  blue-grey at full throttle/high RPM) → `diesel` (thick black soot) → `unburned` (intermittent dark puffs
  on misfire) plus **white steam** from the head when the overheat fault is hot.
- **Afterfire / pop & bang**: chained blue-core → orange flame tongue out of the tailpipe, ember sparks
  with gravity/drag, and a dark exhaust puff. Spawns on overrun fuel cut, throttle lift with Sport/Track,
  and misfire backfires.
- A single extra point-sprite pass adds soft halos (tailpipe heat, header glow, turbo glow, chamber bloom).
- Toggle: Workspace settings → **연소·연기 효과 / Combustion & smoke effects** (Simple + Pro; default
  cinematic). `basic` hides the FX group and restores the old simple chamber glow.

## 2. Concrete engine mechanics (`src/mechanicalModel.js` + `src/mechanicalDetail.js`)

**Per cylinder**
- Piston: crown bowl, 3 ring grooves (existing), gudgeon pin ends, connecting-rod big-end cap bolts.
- DOHC valvetrain: camshaft segment with an eccentric lobe rotating at exactly **half crank speed**
  (`camAngle`), phase-locked so the lobe tip points at the lifter at the valve event centre
  (`camLobePhaseOffset`, valve-timing aware); bucket lifter + retainer riding with the valve; **coil valve
  spring** (helical tube) compressing with valve lift (`valveSpringScale`). The valve sides were swapped so
  intake faces the front (+Z) and exhaust faces the rear (−Z), matching the plenum/header.
- Fuel & ignition hardware: port injector body + nozzle (spark engines), spark plug ceramic + metal hex;
  diesel gets a direct injector + glow plug.
- Semi-transparent **water jacket** around the sleeve, tinted by coolant temperature
  (`jacketColor`: blue → teal → amber → red). The old global camshafts in `systemsScene.js` were removed.

**Engine level**
- Flywheel **ring gear**: 36-tooth `InstancedMesh` + ring, turning with the crank; **starter motor +
  pinion** that spins while cranking.
- **Main bearing caps** with bolts at every crank web (`mainCapPositions`), **oil pan** (sump tray, walls
  and an amber oil surface whose sheen follows oil pressure) and an **oil pickup** tube.
- **Intake plenum + throttle body** with a **butterfly disc** that rotates with throttle
  (`butterflyAngle`).
- **Timing drive** (inline engines): crank sprocket (crank speed), two cam sprockets (half speed), a closed
  timing **belt with a scrolling tooth texture** (`beltOffset`), plus an **accessory pulley** driving an
  alternator with its own small belt.
- **Turbo**: turbine heat glow, and a **charge pipe** running from the compressor outlet back to the plenum.

## 3. Verification
- `npm test`: **255/255** (10 new tests in `tests/v390-improvements.test.js`: FX mode persistence & strings,
  palettes, flame phase vs `burnActivity`, misfire flicker/skips, pop rates, telemetry→FX mapping for
  cruise/full-throttle/diesel/overheat/misfire/fuel-cut/off, budgets, cam/spring/throttle/belt/jacket/cap
  math, source wiring of FX + mechanics + UI toggle, version 3.9.0).
- `npm run build` OK (`Engine-Lab-Full.html` ≈ 1346 KiB).
- `node scripts/smoke.mjs`: PASS desktop · Android portrait (Pixel 7) · 320×480 · Android landscape · offline
  standalone, including the new FX-mode default & settings toggle.
- Screenshots (Korean UI) in `downloads/ecl-v3.9.0-*.png` — combustion peak, afterfire pop, full-throttle
  smoke plume, idle, zoomed mechanics, valvetrain close-ups, diesel black smoke, overheat heat glow,
  Pixel 7 Simple, settings dialog with the FX option, and the basic FX mode.
