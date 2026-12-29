import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';
import {ENGINES, cylinders, cylinderState} from '../src/core/engine/engine.js';
import {getSpec, consumption} from '../src/core/sim/consumption.js';
import {dynoSweep, initialBench, advanceBench, defaultTune, tunedOutput} from '../src/core/sim/bench.js';
import {initialSimulation, stepSimulation} from '../src/core/sim/simulation.js';
import {airCharge, knockRisk} from '../src/core/engine/combustion.js';
import {initialTurbo, advanceTurbo} from '../src/core/engine/turbo.js';
import {vehicleEngine, VEHICLE_PROFILES} from '../src/core/data/vehicleProfiles.js';
import {baselineInduction} from '../src/core/data/engineOperatingProfiles.js';
import {
  TUNING_DEFAULTS, TUNING_LIMITS, TUNING_PRESETS, TUNING_PRESET_IDS, CAM_PROFILES, EXHAUST_FLOW,
  normalizeTuning, matchTuningPreset, boostFactor, boostTarget, boostSpoolScale, camProfile,
  camVeFactor, exhaustFlowParams, exhaustFlowFactor, idleRpmScale, timingTorqueTrim,
  tuningTorqueFactor, tuningHeatOffset, tuningPopFactor, applyTuningToTune, estimateTuningHealth,
} from '../src/core/engine/tuning.js';
import {TUNING_STORAGE_KEY, readTuningStore, writeTuningStore, tuningForEngine, readEngineTuning, writeEngineTuning} from '../src/ui/tuningPrefs.js';
import {popRatePerSecond, combustionFxState} from '../src/fxModel.js';
import {audioParams, audioTelemetryInput} from '../src/audio/model/params.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = p => readFileSync(resolve(rootDir, p), 'utf8');
const src = p => readFileSync(resolve(rootDir, 'src', p), 'utf8');
const i4 = ENGINES.find(e => e.id === 'i4'), spec = getSpec(i4);
const T = (over = {}, ex = { preset: 'stock', popIntensity: .35, balance: .5 }) => applyTuningToTune(defaultTune(), { preset: 'custom', boostPct: 0, cam: 'stock', timing: 0, ...over }, ex);
const peak = (pts, key) => Math.max(...pts.map(p => p[key]));
const nearRpm = (pts, rpm) => pts.reduce((a, b) => Math.abs(b.rpm - rpm) < Math.abs(a.rpm - rpm) ? b : a);
const memory = (initial = {}) => { const data = { ...initial }; return { data, getItem: k => Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null, setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; } }; };

// ===================== pure tuning model =====================
test('v3.16 tuning defaults, bounds and normalization sanitise every input safely', () => {
  assert.deepEqual(TUNING_DEFAULTS, { preset: 'stock', boostPct: 0, cam: 'stock', timing: 0 });
  assert.deepEqual(TUNING_LIMITS.boostPct, { min: -30, max: 40, step: 5 });
  assert.deepEqual(TUNING_LIMITS.timing, { min: -15, max: 15, step: 1 });
  assert.equal(boostFactor(0), 1); assert.equal(boostSpoolScale(0), 1); assert.equal(timingTorqueTrim(0), 1);
  assert.equal(camVeFactor('stock', .2), 1); assert.equal(exhaustFlowFactor('stock', .9), 1);
  assert.equal(tuningTorqueFactor({}, .8, 0), 1); assert.equal(tuningHeatOffset({}), 0); assert.equal(tuningPopFactor({}), 1);
  assert.deepEqual(normalizeTuning({}), { preset: 'custom', boostPct: 0, cam: 'stock', timing: 0 });
  assert.deepEqual(normalizeTuning({ preset: 'track' }), { preset: 'track', boostPct: 22, cam: 'track', timing: 5 });
  assert.deepEqual(normalizeTuning({ preset: 'stock' }), { preset: 'stock', boostPct: 0, cam: 'stock', timing: 0 });
  const clamped = normalizeTuning({ preset: 'custom', boostPct: 999, cam: 'race', timing: -99 });
  assert.deepEqual(clamped, { preset: 'custom', boostPct: 40, cam: 'race', timing: -15 });
  const garbage = normalizeTuning({ preset: 'nuclear', boostPct: 'x', cam: 'bogus', timing: NaN });
  assert.deepEqual(garbage, { preset: 'custom', boostPct: 0, cam: 'stock', timing: 0 });
  for (const bad of [NaN, Infinity, 'n', null, undefined]) {
    assert.ok(Number.isFinite(boom(bad)), 'boost ' + bad);
    assert.ok(Number.isFinite(boostFactor(bad)) && Number.isFinite(boostSpoolScale(bad)) && Number.isFinite(timingTorqueTrim(bad)));
  }
  function boom(v) { return boostTarget(1.2, v); }
  assert.equal(boostFactor(-999), .7); assert.equal(boostFactor(999), 1.4);
  assert.ok(boostSpoolScale(30) > 1 && boostSpoolScale(-30) < 1, 'more boost spools slower, less boost quicker');
  assert.ok(normalizeTuning({ preset: 'custom', cam: 'race' }).cam === 'race');
});

test('v3.16 one-tap presets, reset to stock and matching are complete', () => {
  assert.deepEqual(TUNING_PRESET_IDS, ['stock', 'street', 'track', 'drag']);
  for (const id of TUNING_PRESET_IDS) {
    const p = TUNING_PRESETS[id];
    assert.equal(p.id, id); assert.ok(CAM_PROFILES[p.cam], id + ' cam'); assert.ok(['stock', 'sport', 'track'].includes(p.exhaust.preset));
    assert.ok(p.boostPct >= TUNING_LIMITS.boostPct.min && p.boostPct <= TUNING_LIMITS.boostPct.max);
    assert.ok(p.timing >= TUNING_LIMITS.timing.min && p.timing <= TUNING_LIMITS.timing.max);
    assert.equal(matchTuningPreset({ preset: id, boostPct: p.boostPct, cam: p.cam, timing: p.timing }, p.exhaust), id);
  }
  assert.ok(TUNING_PRESETS.stock.boostPct === 0 && TUNING_PRESETS.stock.cam === 'stock' && TUNING_PRESETS.stock.timing === 0);
  assert.ok(TUNING_PRESETS.drag.boostPct > TUNING_PRESETS.track.boostPct && TUNING_PRESETS.track.boostPct > TUNING_PRESETS.street.boostPct);
  assert.equal(matchTuningPreset(TUNING_PRESETS.street, TUNING_PRESETS.street.exhaust), 'street');
  const tweaked = { ...TUNING_PRESETS.street, timing: 4 };
  assert.equal(matchTuningPreset(tweaked, TUNING_PRESETS.street.exhaust), 'custom');
  assert.equal(matchTuningPreset({ ...TUNING_PRESETS.street }, { ...TUNING_PRESETS.street.exhaust, popIntensity: .9 }), 'custom');
  // reset to Stock reproduces the default dyno sweep exactly
  const stock = dynoSweep(i4, 'single', 1.15, defaultTune(), initialBench(90));
  const reset = dynoSweep(i4, 'single', 1.15, T(TUNING_PRESETS.stock), initialBench(90));
  assert.deepEqual(reset.map(p => p.hp), stock.map(p => p.hp));
  assert.deepEqual(reset.map(p => p.torque), stock.map(p => p.torque));
});

// ===================== boost =====================
test('v3.16 boost trim raises intake density, torque/power and spool time, and is ignored on naturally aspirated engines', () => {
  const stock = dynoSweep(i4, 'single', 1.15, T(), initialBench(90));
  const boost = dynoSweep(i4, 'single', 1.15, T({ boostPct: 30 }), initialBench(90));
  assert.ok(peak(boost, 'hp') > peak(stock, 'hp') * 1.05, 'boost raises peak power: ' + peak(stock, 'hp') + '→' + peak(boost, 'hp'));
  assert.ok(peak(boost, 'torque') > peak(stock, 'torque') * 1.05);
  assert.ok(Math.max(...boost.map(p => p.boost)) > Math.max(...stock.map(p => p.boost)) * 1.2, 'boost target rises');
  // intake mass/air flow and manifold pressure rise
  const b0 = airCharge(spec, 4000, 1, 0, T()), b1 = airCharge(spec, 4000, 1, 1.5, T());
  assert.ok(b1.manifoldBar > b0.manifoldBar && b1.densityRatio > b0.densityRatio);
  // spool: after the same 200 ms the +30 % tune is at a higher boost (and lagging proportional target)
  let t0 = initialTurbo(), t1 = initialTurbo();
  for (let i = 0; i < 4; i++) {
    t0 = advanceTurbo(t0, { rpm: 4000, combustion: true }, 1, spec, 'single', boostTarget(1.15, 0), .05, 1, boostSpoolScale(0));
    t1 = advanceTurbo(t1, { rpm: 4000, combustion: true }, 1, spec, 'single', boostTarget(1.15, 30), .05, 1, boostSpoolScale(30));
  }
  assert.ok(t1.boost > t0.boost, 'boost spools toward a higher target');
  assert.ok(t1.boost / boostTarget(1.15, 30) < t0.boost / boostTarget(1.15, 0), 'higher boost trim spools proportionally slower');
  // naturally aspirated: boost trim has zero effect on dyno or simulation
  const na = dynoSweep(i4, 'none', 0, T(), initialBench(90));
  const naBoost = dynoSweep(i4, 'none', 0, T({ boostPct: 35 }), initialBench(90));
  assert.deepEqual(naBoost.map(p => p.hp), na.map(p => p.hp), 'NA boost trim ignored in dyno');
  const cfg = tune => ({ engine: i4, ignition: true, selector: 'N', targetRPM: 7000, throttle: 1, brake: 0, mode: 'auto', load: .2, turboType: 'none', boostLimit: 0, tune });
  let s0 = initialSimulation(i4), s1 = initialSimulation(i4);
  for (let i = 0; i < 100; i++) { s0 = stepSimulation(s0, cfg(T()), .01); s1 = stepSimulation(s1, cfg(T({ boostPct: 35 })), .01); }
  assert.equal(s1.turbo.boost, 0); assert.equal(s1.output.hp, s0.output.hp);
  // exhaust/manifold heat and knock margin react to boost
  const warm0 = runBench(T(), 900), warmBoost = runBench(T({ boostPct: 30 }), 900);
  assert.ok(warmBoost.exhaust > warm0.exhaust + 5, 'boost raises exhaust temperature');
  const h0 = estimateTuningHealth({ spec, tune: T(), boostLimit: 1.15 }), h1 = estimateTuningHealth({ spec, tune: T({ boostPct: 35 }), boostLimit: 1.15 });
  assert.ok(h1.knock > h0.knock, 'boost narrows knock margin');
});

// ===================== cam =====================
test('v3.16 cam profile shifts torque to high RPM, changes valve lift/duration, idle and audio character', () => {
  assert.deepEqual(camProfile('missing'), CAM_PROFILES.stock);
  assert.ok(camVeFactor('street', .1) < camVeFactor('street', .95));
  assert.ok(camVeFactor('track', .95) > camVeFactor('street', .95));
  assert.ok(camVeFactor('race', .95) > camVeFactor('track', .95));
  assert.ok(camVeFactor('track', .1) < 1, 'aggressive cam loses low-end breathing');
  const stock = dynoSweep(i4, 'single', 1.15, T(), initialBench(90));
  const street = dynoSweep(i4, 'single', 1.15, T({ cam: 'street' }), initialBench(90));
  const track = dynoSweep(i4, 'single', 1.15, T({ cam: 'track' }), initialBench(90));
  const race = dynoSweep(i4, 'single', 1.15, T({ cam: 'race' }), initialBench(90));
  assert.ok(peak(race, 'hp') > peak(track, 'hp') && peak(track, 'hp') > peak(street, 'hp') && peak(street, 'hp') > peak(stock, 'hp'), 'higher cam raises top-end power');
  const hiRace = race.at(-1).torque, hiStock = stock.at(-1).torque;
  assert.ok(hiRace > hiStock * 1.04, 'race cam top-end torque rises');
  const loTrack = nearRpm(track, spec.maxRPM * .28).torque, loStock = nearRpm(stock, spec.maxRPM * .28).torque;
  assert.ok(loTrack < loStock, 'track cam loses low-end torque: ' + loTrack + ' vs ' + loStock);
  // valve lift & duration in the 3D mechanical model
  const cyl = cylinders(i4)[0], maxLift = cam => { let m = 0; for (let p = 0; p < 720; p += 2) m = Math.max(m, cylinderState(p * Math.PI / 180, cyl, 0, cam).intake); return m; };
  assert.equal(maxLift(camProfile('stock')), 1);
  assert.ok(maxLift(camProfile('street')) > 1 && maxLift(camProfile('race')) > maxLift(camProfile('track')));
  assert.ok(camProfile('race').duration > camProfile('track').duration && camProfile('race').lift > camProfile('street').lift);
  // idle: rpm target scale, rough-idle warning, and audible lope/howl/brightness
  assert.ok(idleRpmScale('race') > idleRpmScale('track') && idleRpmScale('track') > idleRpmScale('street') && idleRpmScale('street') > 1);
  const healthRace = estimateTuningHealth({ spec, tune: T({ cam: 'race' }), boostLimit: 1.15 });
  assert.equal(healthRace.roughIdle, true); assert.ok(healthRace.idleBumpPct > 0);
  assert.equal(estimateTuningHealth({ spec, tune: T(), boostLimit: 1.15 }).roughIdle, false);
  const aud = (camProfileId) => audioParams({ engine: i4, vehicleId: 'i4', rpm: 800, throttle: .05, load: .05, manifoldBar: .3, combustion: true, fuelCut: false, exhaustPreset: 'stock', popIntensity: .4, balance: .5, room: 'street', volumeBoost: 1, camProfile: camProfileId });
  const aStock = aud('stock'), aRace = aud('race');
  assert.ok(aRace.lopeDepth > aStock.lopeDepth, 'aggressive cam deepens idle lope');
  assert.ok(aRace.cutoffHz > aStock.cutoffHz && aRace.howlGain > aStock.howlGain, 'aggressive cam brightens/howl intake-exhaust note');
  // simulation idle holds a lumpier idle with the race cam (finite and different swing)
  const idleTick = tune => { const c = { engine: i4, ignition: true, selector: 'N', targetRPM: spec.maxRPM, throttle: 0, brake: 0, mode: 'auto', load: 0, turboType: 'single', boostLimit: 1.15, tune }; let s = initialSimulation(i4), min = Infinity, max = 0; for (let i = 0; i < 800; i++) { s = stepSimulation(s, c, .01); if (i > 500) { min = Math.min(min, s.power.rpm); max = Math.max(max, s.power.rpm); } } return { min, max, s }; };
  const idleStock = idleTick(T()), idleRace = idleTick(T({ cam: 'race' }));
  assert.ok(Number.isFinite(idleRace.s.power.rpm) && idleRace.s.power.combustion);
  assert.ok(idleRace.max - idleRace.min > idleStock.max - idleStock.min, 'race cam idles rougher');
});

// ===================== ignition timing =====================
test('v3.16 ignition timing: advance raises knock risk, retard cuts torque and heats exhaust / afterfire pops', () => {
  assert.ok(timingTorqueTrim(-10) < timingTorqueTrim(0) && timingTorqueTrim(0) === 1);
  assert.ok(timingTorqueTrim(3) > 1 && timingTorqueTrim(15) < 1, 'mild advance adds torque, over-advance fades');
  const charge = airCharge(spec, 4000, 1, 1.2, T());
  const k0 = knockRisk(spec, charge, T(), 95), kAdv = knockRisk(spec, charge, T({ timing: 12 }), 95), kRet = knockRisk(spec, charge, T({ timing: -10 }), 95);
  assert.ok(kAdv > k0 && kRet < k0, 'advance raises and retard lowers knock risk');
  const stock = dynoSweep(i4, 'single', 1.15, T(), initialBench(90));
  const retard = dynoSweep(i4, 'single', 1.15, T({ timing: -10 }), initialBench(90));
  const overAdvance = dynoSweep(i4, 'single', 1.15, T({ timing: 15 }), initialBench(90));
  assert.ok(peak(retard, 'torque') < peak(stock, 'torque') * .97, 'retard lowers peak torque');
  assert.ok(peak(overAdvance, 'torque') < peak(stock, 'torque'), 'over-advance knock derates torque');
  // exhaust gas temperature rises with retard (long warm-up so the exhaust tau settles)
  const warm = runBench(T(), 900), warmRetard = runBench(T({ timing: -10 }), 900);
  assert.ok(warmRetard.exhaust > warm.exhaust + 25, 'retard raises exhaust temp: ' + warm.exhaust + '→' + warmRetard.exhaust);
  // afterfire pop rate / strength and flame/heat visuals rise with retard; audio pop layers follow
  const popBase = { rpm: 6200, maxRPM: 7000, fuelCut: true, throttle: 0, preset: 'track', popIntensity: .7, misfire: 0 };
  assert.ok(popRatePerSecond({ ...popBase, timing: -10 }) > popRatePerSecond(popBase) * 1.3, 'retard increases afterfire pops');
  assert.ok(combustionFxState({ spec, power: { rpm: 6200, combustion: false, fuelCut: true, phase: 'running' }, turbo: { boost: 1 }, bench: { ...initialBench(90), exhaust: 600, thermal: { blockTemp: 90 }, coolant: 90 }, rates: {}, faults: {}, exhaust: { preset: 'track', popIntensity: .7, timing: -10 }, throttle: 0, boostLimit: 1.15 }).pop.rate > popRatePerSecond({ ...popBase, timing: 0 }));
  const audBase = { engine: i4, vehicleId: 'i4', rpm: 6000, throttle: 0, load: 0, manifoldBar: .3, combustion: true, fuelCut: true, exhaustPreset: 'track', popIntensity: .6, balance: .5, room: 'street', volumeBoost: 1 };
  const a0 = audioParams({ ...audBase, timing: 0 }), aRet = audioParams({ ...audBase, timing: -10 });
  assert.ok(aRet.popRateHz > a0.popRateHz && aRet.popGain > a0.popGain, 'retard boosts exhaust pop audio');
  // combustion cycle burn is scheduled by the timing offset
  const rates = consumption(i4, { rpm: 3500, combustion: true }, 1, .001, 1.2, T());
  const cyc0 = advanceBench(initialBench(90), { rpm: 3500, combustion: true, phase: 'running' }, rates, { kw: 60, torque: 150 }, spec, T(), .01).cycle;
  const cycRet = advanceBench(initialBench(90), { rpm: 3500, combustion: true, phase: 'running' }, rates, { kw: 60, torque: 150 }, spec, T({ timing: -10 }), .01).cycle;
  assert.ok(cycRet.advance < cyc0.advance, 'retarded timing advances burn later');
  assert.ok(tuningHeatOffset(T({ timing: -10 })) > tuningHeatOffset(T({ timing: 5 })));
});

// ===================== exhaust =====================
test('v3.16 exhaust setup frees high-RPM breathing, adds low-end trade-off, flames/glow and pop/howl energy', () => {
  assert.equal(exhaustFlowFactor('stock', .5), 1);
  assert.ok(exhaustFlowFactor('track', .95) > exhaustFlowFactor('sport', .95) && exhaustFlowFactor('sport', .95) > 1);
  assert.ok(exhaustFlowFactor('track', .1) < 1, 'free-flow exhaust loses a touch low down');
  assert.ok(exhaustFlowParams('track').backpressure < exhaustFlowParams('sport').backpressure);
  const stock = dynoSweep(i4, 'single', 1.15, T(), initialBench(90));
  const sport = dynoSweep(i4, 'single', 1.15, T({}, { preset: 'sport', popIntensity: .45, balance: .5 }), initialBench(90));
  const track = dynoSweep(i4, 'single', 1.15, T({}, { preset: 'track', popIntensity: .65, balance: .55 }), initialBench(90));
  assert.ok(peak(track, 'hp') > peak(sport, 'hp') && peak(sport, 'hp') > peak(stock, 'hp'), 'track exhaust makes more top-end power');
  assert.ok(nearRpm(track, spec.maxRPM * .28).torque < nearRpm(stock, spec.maxRPM * .28).torque, 'exhaust trade-off on low-end torque');
  assert.ok(tuningHeatOffset(T({}, { preset: 'track', popIntensity: .65, balance: .55 })) > 0);
  // afterfire/flame strength grows with the exhaust preset
  const base = { spec, power: { rpm: 6000, combustion: false, fuelCut: true, phase: 'running' }, turbo: { boost: 1 }, bench: { ...initialBench(90), exhaust: 600, thermal: { blockTemp: 90 }, coolant: 90 }, rates: {}, faults: {}, throttle: 0, boostLimit: 1.15 };
  const fx = preset => combustionFxState({ ...base, exhaust: { preset, popIntensity: .7, balance: .5 } });
  assert.ok(fx('track').pop.strength > fx('sport').pop.strength && fx('sport').pop.strength > fx('stock').pop.strength);
  assert.ok(fx('track').pop.rate > fx('stock').pop.rate);
  assert.ok(fx('track').heat.target >= fx('stock').heat.target);
  // audio preset scales stay consistent (v3.5 existing sound presets unified in the same UI)
  const aStock = audioParams({ engine: i4, rpm: 6000, throttle: .8, load: .8, manifoldBar: 1.5, combustion: true, fuelCut: false, exhaustPreset: 'stock', popIntensity: .5, balance: .5 });
  const aTrack = audioParams({ engine: i4, rpm: 6000, throttle: .8, load: .8, manifoldBar: 1.5, combustion: true, fuelCut: false, exhaustPreset: 'track', popIntensity: .8, balance: .5 });
  assert.ok(aTrack.exhaustScale > aStock.exhaustScale && aTrack.howlGain > aStock.howlGain && aTrack.popScale > aStock.popScale);
  assert.deepEqual(EXHAUST_FLOW.stock, { id: 'stock', flow: 1, backpressure: 1, flame: 1 });
});

// ===================== health/warnings, stock vehicle profile, integration =====================
test('v3.16 health warnings stay bounded, diesel/rotary knock is N/A, stock vehicle profiles receive tuning headroom', () => {
  for (const engine of ENGINES) {
    const s = getSpec(engine), ind = baselineInduction(engine);
    for (const id of TUNING_PRESET_IDS) {
      const p = TUNING_PRESETS[id], tune = applyTuningToTune(defaultTune(), { preset: id, boostPct: p.boostPct, cam: p.cam, timing: p.timing }, p.exhaust);
      const h = estimateTuningHealth({ spec: s, tune, boostLimit: ind.boost });
      assert.ok(h.knock >= 0 && h.knock <= 1 && Number.isFinite(h.knock), engine.id + ' knock bounds');
      assert.ok(Number.isFinite(h.heatOffset) && Math.abs(h.heatOffset) < 200, engine.id + ' heat bounds');
      assert.ok(['ok', 'caution', 'high', 'na'].includes(h.knockSev) && ['ok', 'caution', 'high'].includes(h.heatSev));
      if (s.fuel === 'Diesel' || s.rotary) assert.equal(h.knockNA, true); else assert.equal(h.knockNA, false);
    }
  }
  const i4Drag = estimateTuningHealth({ spec, tune: applyTuningToTune(defaultTune(), TUNING_PRESETS.drag, TUNING_PRESETS.drag.exhaust), boostLimit: 1.15 });
  assert.ok(['caution', 'high'].includes(i4Drag.knockSev) && i4Drag.heatSev === 'high' && i4Drag.roughIdle, 'drag preset warns');
  // stock vehicle profile: boost/cam/exhaust/timing create measured headroom vs stock, while Stock stays exact
  const m340 = vehicleEngine(VEHICLE_PROFILES.find(p => p.id === 'm340i')), mspec = getSpec(m340);
  const mi = baselineInduction(m340);
  const mStock = dynoSweep(m340, mi.type, mi.boost, defaultTune(), initialBench(90));
  const mDefault = dynoSweep(m340, mi.type, mi.boost, T(), initialBench(90));
  assert.deepEqual(mDefault.map(p => p.hp), mStock.map(p => p.hp), 'stock tuning is exact on stock vehicle profile');
  const mBoost = dynoSweep(m340, mi.type, mi.boost, T({ boostPct: 25 }), initialBench(90));
  assert.ok(peak(mBoost, 'hp') > peak(mStock, 'hp') * 1.05, 'boost adds headroom to stock vehicle calibration');
  // dyno sweep has no NaN for every powertrain under the drag preset
  for (const engine of ENGINES) {
    const s = getSpec(engine), ind = baselineInduction(engine), p = TUNING_PRESETS.drag;
    const pts = dynoSweep(engine, ind.type, ind.boost, applyTuningToTune(defaultTune(), p, p.exhaust), initialBench(90));
    assert.ok(pts.length > 10 && pts.every(q => Number.isFinite(q.hp) && Number.isFinite(q.torque) && Number.isFinite(q.boost)), 'drag sweep finite for ' + engine.id);
  }
});

test('v3.16 simulation integrates tuned boost/cam/timing without NaN and audio/fx telemetry carries tuning state', () => {
  const make = (tune, turboType = 'single', boostLimit = 1.15) => ({ engine: i4, ignition: true, selector: 'N', targetRPM: 7000, throttle: 1, brake: 0, mode: 'auto', load: .2, turboType, boostLimit, tune });
  const run = (tune, type = 'single', limit = 1.15, throttle = 1) => { const c = { ...make(tune, type, limit), throttle }; let s = initialSimulation(i4); for (let i = 0; i < 250; i++) s = stepSimulation(s, c, .01); return s; };
  const base = run(T()), boosted = run(T({ boostPct: 30 })), ret = run(T({ timing: -10 })), drag = run(applyTuningToTune(defaultTune(), TUNING_PRESETS.drag, TUNING_PRESETS.drag.exhaust));
  for (const s of [base, boosted, ret, drag]) assert.ok(Number.isFinite(s.output.hp) && Number.isFinite(s.bench.exhaust) && Number.isFinite(s.bench.coolant) && Number.isFinite(s.turbo.boost));
  assert.ok(boosted.turbo.boost > base.turbo.boost && boosted.output.hp > base.output.hp, 'boost trim live in simulation');
  assert.ok(ret.output.hp < base.output.hp && ret.bench.exhaust > base.bench.exhaust, 'retard live in simulation');
  assert.ok(drag.output.hp > base.output.hp && drag.bench.exhaust >= base.bench.exhaust, 'drag tune live in simulation');
  // telemetry maps the tune into audio params (cam/timing/boost trim)
  const state = run(T({ cam: 'race', timing: -6, boostPct: 20 }));
  const cfg = { ...make(T({ cam: 'race', timing: -6, boostPct: 20 })), vehicleId: '', exhaustPreset: 'track', popIntensity: .7, balance: .5, exhaustRoom: 'street', exhaustBoost: 1, faults: { misfire: 0, overheat: 0, boostLeak: 0 } };
  const tel = audioTelemetryInput(state, cfg, spec);
  assert.equal(tel.camProfile, 'race'); assert.equal(tel.timing, -6); assert.equal(tel.boostPct, 20);
  const ap = audioParams({ ...tel, engine: i4 });
  assert.ok(ap.popScale > 0 && Number.isFinite(ap.lopeDepth) && Number.isFinite(ap.turboWhistleGain));
});

// ===================== storage/persistence =====================
test('v3.16 tuning prefs persist per engine through platform storage and survive bad data/throws', () => {
  assert.equal(TUNING_STORAGE_KEY, 'engine-lab-tuning');
  const st = memory();
  assert.deepEqual(readTuningStore(st), { version: 1, engines: {} });
  assert.deepEqual(readEngineTuning(st, 'm340i'), { preset: 'stock', boostPct: 0, cam: 'stock', timing: 0 });
  const saved = writeEngineTuning(st, 'm340i', { preset: 'track', boostPct: 22, cam: 'track', timing: 5 });
  assert.deepEqual(saved, { preset: 'track', boostPct: 22, cam: 'track', timing: 5 });
  assert.deepEqual(readEngineTuning(st, 'm340i'), { preset: 'track', boostPct: 22, cam: 'track', timing: 5 });
  assert.deepEqual(readEngineTuning(st, 'gt3-992'), { preset: 'stock', boostPct: 0, cam: 'stock', timing: 0 }, 'engine tuning is isolated');
  writeEngineTuning(st, 'gt3-992', { preset: 'custom', boostPct: 12, cam: 'street', timing: 3 });
  assert.equal(readEngineTuning(st, 'm340i').cam, 'track');
  assert.equal(readEngineTuning(st, 'gt3-992').cam, 'street');
  // malformed values are sanitised on read
  st.data[TUNING_STORAGE_KEY] = JSON.stringify({ version: 1, engines: { m340i: { boostPct: 999, cam: 'bad', timing: -99 }, bad: null } });
  assert.deepEqual(readEngineTuning(st, 'm340i'), { preset: 'custom', boostPct: 40, cam: 'stock', timing: -15 });
  st.data[TUNING_STORAGE_KEY] = '{not json';
  assert.deepEqual(readTuningStore(st), { version: 1, engines: {} });
  // missing/throwing storage never breaks the app
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.deepEqual(readTuningStore(bad), { version: 1, engines: {} });
  assert.deepEqual(readEngineTuning(bad, 'x'), { preset: 'stock', boostPct: 0, cam: 'stock', timing: 0 });
  assert.doesNotThrow(() => writeEngineTuning(bad, 'x', { preset: 'street', boostPct: 12, cam: 'street', timing: 3 }));
  assert.deepEqual(readEngineTuning(null, 'x'), { preset: 'stock', boostPct: 0, cam: 'stock', timing: 0 });
  assert.equal(tuningForEngine({ engines: {} }, '').preset, 'stock');
  // re-writing the same store keeps unwrapped structure
  const st2 = memory(); let store = readTuningStore(st2); store = { ...store, engines: { a: normalizeTuning({ boostPct: 5 }) } }; writeTuningStore(st2, store);
  assert.ok(JSON.parse(st2.data[TUNING_STORAGE_KEY]).engines.a);
});

// ===================== UI wiring, i18n, version/docs =====================
test('v3.16 Tuning Workshop is wired into the Lab tab; main screen stays clean and exhaust controls are unified', () => {
  const lab = src('LabDialog.jsx'), tw = src('TuningWorkshop.jsx'), wb = src('Workbench.jsx'), hook = src('useEngineLab.js'), bench = src('BenchPanel.jsx');
  assert.ok(lab.includes("LAB_TABS=['cutaway','tuning','compare','drag','fault']"), 'five Lab tabs');
  assert.ok(lab.includes("tab==='tuning'&&<TuningWorkshop lab={lab}/>") && lab.includes("from './TuningWorkshop.jsx'"));
  for (const token of ["data-testid=\"tuning-workshop\"", "TUNING_PRESET_IDS.map", "lab.applyTuningPreset(id)", 'data-testid="tuning-reset"', 'lab.setTuningField(\'boostPct\'', "lab.setTuningField('cam'", "lab.setTuningField('timing'", 'lab.setExhaustPreset(p)', 'lab.setPopIntensity', 'lab.setBalance', 'lab.setExhaustRoom', 'lab.setExhaustBoost', 'dynoSweep', 'estimateTuningHealth', 'tuning-delta-hp', 'tuning-knock', 'tuning-heat', 'tuning-rough-idle'])
    assert.ok(tw.includes(token), 'TuningWorkshop missing ' + token);
  assert.ok(tw.includes('boostApplicable') && tw.includes("lab.turboType!=='none'") && tw.includes('disabled={!boostApplicable}'), 'boost disabled on NA');
  // main screen has no new top-bar buttons and settings dialog no longer duplicates exhaust tuning
  assert.ok(!wb.includes('TuningWorkshop'), 'TuningWorkshop mounts only through Lab');
  assert.ok(!wb.includes('exhaustTuning'), 'exhaust controls moved out of the settings dialog');
  assert.ok(wb.includes("t('tuning.movedNote')"), 'settings dialog points to the Tuning tab');
  assert.ok(!bench.includes("t('bench.timing')") && !bench.includes("t('bench.valveTiming')") && bench.includes("t('tuning.movedNote')"), 'timing controls unified into Tuning Workshop');
  // hook wiring: per-engine persistence, effective tune merged into solver, presets update exhaust too
  for (const token of ["from './ui/tuningPrefs.js'", 'readTuningStore', 'tuningForEngine', 'applyTuningToTune', 'effectiveTune', 'setTuningField', 'applyTuningPreset', 'tuningPreset', 'TUNING_PRESETS', 'matchTuningPreset', 'writeTuningStore', 'turboType!==\'none\'&&boostLimit>0'])
    assert.ok(hook.includes(token), 'useEngineLab missing ' + token);
  assert.ok(hook.includes('tune:effectiveTune') && hook.includes("camProfile(effectiveTune.camProfile)") && hook.includes("timing:c.tune?.timing||0"));
  // renderer & audio carry cam/timing into valve motion and sound
  assert.ok(src('scene.js').includes('cylinderState(this.angle,p.c,s.systemState?.tune?.valveTiming||0,camProfile(s.systemState?.tune?.camProfile))'));
  assert.ok(src('core/engine/engine.js').includes('export function cylinderState(crank,cylinder,valveTiming=0,cam=null)'));
  assert.ok(src('audio/model/params.js').includes('const cam=camProfile(input.camProfile)') && src('audio/model/params.js').includes('camProfile:c?.tune?.camProfile||\'stock\''));
  // css has tuning styles and a five-column mobile-safe tab strip
  const css = ['panels.css', 'cockpit.css'].map(n => src('styles/' + n)).join('\n');
  assert.ok(css.includes('.tuningWorkshop') && css.includes('.tuningDeltaGrid') && css.includes('.tuningPreset') && css.includes('repeat(5,minmax(0,1fr))'));
});

test('v3.16 i18n strings are complete in EN and KO and version/docs are bumped', () => {
  const enKeys = Object.keys(EN), koKeys = Object.keys(KO);
  assert.equal(enKeys.length, 672); assert.equal(koKeys.length, 672);
  assert.deepEqual([...enKeys].sort(), [...koKeys].sort());
  for (const k of ['lab.tab.tuning', 'tuning.title', 'tuning.sub', 'tuning.reset', 'tuning.boost', 'tuning.boost.na', 'tuning.cam', 'tuning.cam.race', 'tuning.cam.desc.race', 'tuning.timing', 'tuning.timing.retard', 'tuning.timing.advance', 'tuning.exhaust.note', 'tuning.delta.title', 'tuning.delta.hp', 'tuning.delta.torque', 'tuning.delta.low', 'tuning.health.knock', 'tuning.health.heat', 'tuning.health.roughIdle', 'tuning.preset.stock', 'tuning.preset.drag', 'tuning.saveNote', 'tuning.movedNote']) {
    assert.ok(EN[k] && EN[k].length > 1, 'EN ' + k); assert.ok(KO[k] && KO[k].length > 1, 'KO ' + k); assert.notEqual(EN[k], KO[k], k + ' translated');
  }
  assert.ok(EN['app.subtitle'].includes('V3.17') && KO['app.subtitle'].includes('V3.17'));
  assert.ok(EN['app.subtitle'].includes('Maximum graphics') && KO['app.subtitle'].includes('최고 화질'));
  assert.ok(EN['lab.aria'].includes('tuning') && KO['lab.aria'].includes('튜닝'));
  const pkg = JSON.parse(root('package.json')); assert.equal(pkg.version, '3.17.0');
  const lock = JSON.parse(root('package-lock.json')); assert.equal(lock.version, '3.17.0'); assert.equal(lock.packages[''].version, '3.17.0');
  assert.ok(root('CHANGELOG.md').includes('## v3.17.0')); assert.ok(root('README.md').includes('## V3.17')); assert.ok(root('ARCHITECTURE.md').includes('v3.16.0'));
  assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V3.17')"));
  assert.ok(root('ARCHITECTURE.md').includes('engine/engine/tuning.js') || root('ARCHITECTURE.md').includes('core/engine/tuning.js'));
});

// helper: warm exhaust for a given tune over 9 s (outlives the 3 s exhaust lag)
function runBench(tune, steps = 900) {
  const rates = consumption(i4, { rpm: 4000, combustion: true }, 1, .001, 1.0, tune);
  let b = initialBench(90);
  for (let i = 0; i < steps; i++) b = advanceBench(b, { rpm: 4000, combustion: true, phase: 'running' }, rates, { kw: 60, torque: 150 }, spec, tune, .01);
  return b;
}
