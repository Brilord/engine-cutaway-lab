import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {dirname, resolve} from 'node:path';
import {PEDAL_TIMING, PEDAL_MILESTONES, clampPedal, pressCurve, releaseCurve, idlePedal, retargetPedal, pressPedal, releasePedal, dragPedal, stepPedal, crossedMilestones, isFullDetent} from '../src/ui/accelPedal.js';
import {HAPTICS_PATTERN, HAPTICS_MIN_GAP_MS, hapticsSupported, vibratePattern, createHaptics} from '../src/platform/haptics.js';
import {HAPTICS_STORAGE_KEY, readHapticsEnabled, writeHapticsEnabled} from '../src/ui/prefs.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {readSrc,readRoot} from './source-reader.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root=p=>readRoot(p);
const src=p=>readSrc(p);
const run = (state, ms, dt = 16) => { let s = state; for (let t = 0; t < ms; t += dt) s = stepPedal(s, dt); return s; };

// ===================== progressive accelerator ramp =====================
test('v3.15 press ramp is monotonic, quick at tip-in, reaches 100 % within the target time and never overshoots', () => {
  assert.ok(PEDAL_TIMING.pressMs >= 550 && PEDAL_TIMING.pressMs <= 850, 'press time in the 0.55–0.85 s window: ' + PEDAL_TIMING.pressMs);
  assert.ok(PEDAL_TIMING.releaseMs >= 180 && PEDAL_TIMING.releaseMs <= 350, 'release time in the 0.2–0.35 s window: ' + PEDAL_TIMING.releaseMs);
  // curves are monotonic 0→1 and bounded
  let prev = 0;
  for (let i = 0; i <= 100; i++) {
    const p = i / 100, a = pressCurve(p), b = 1 - releaseCurve(p);
    assert.ok(a >= prev - 1e-12 && a >= 0 && a <= 1, 'pressCurve monotonic bounded at ' + p + ': ' + a);
    assert.ok(b >= 0 && b <= 1 && Number.isFinite(b), 'release curve bounded at ' + p);
    prev = a;
  }
  assert.equal(pressCurve(0), 0); assert.equal(pressCurve(1), 1);
  // full press: step through frame by frame
  let s = pressPedal(idlePedal(0));
  assert.equal(s.phase, 'moving');
  let last = 0, reachedAt = null;
  for (let t = 16; t <= 1400; t += 16) {
    s = stepPedal(s, 16);
    assert.ok(Number.isFinite(s.value) && s.value >= 0 && s.value <= 1, 'value stays in range: ' + s.value);
    assert.ok(s.value >= last - 1e-9, 'throttle must not dip while holding: ' + last + ' → ' + s.value);
    last = s.value;
    if (reachedAt === null && s.value >= 1) reachedAt = t;
  }
  assert.ok(reachedAt !== null && reachedAt <= PEDAL_TIMING.pressMs + 32, 'reached 100 % at ' + reachedAt + ' ms');
  assert.equal(s.value, 1); assert.equal(s.phase, 'hold');
  // quick tip-in: a short tap gets moving right away, but is clearly still partial at 100 ms and 50 % time
  const at100 = run(pressPedal(idlePedal(0)), 104, 4);
  assert.ok(at100.value > 0.2 && at100.value < 0.55, 'responsive tip-in at ~100 ms: ' + at100.value);
  const mid = run(pressPedal(idlePedal(0)), Math.round(PEDAL_TIMING.pressMs * 0.5), 4);
  assert.ok(mid.value > 0.6 && mid.value < 0.95, 'mid-throttle at half time: ' + mid.value);
  // a background tab / long stall cannot skip the ramp (dt clamped to maxStepMs)
  const afterGlitch = stepPedal(pressPedal(idlePedal(0)), 5000);
  assert.ok(afterGlitch.value > 0 && afterGlitch.value < 0.95, 'long stall is clamped, not teleported to full: ' + afterGlitch.value);
  assert.ok(afterGlitch.value <= pressCurve(PEDAL_TIMING.maxStepMs / PEDAL_TIMING.pressMs) + 1e-9, 'only maxStepMs integrated');
});

test('v3.15 release decays smoothly and faster than press, and re-press/drag continue from the current level without jumps', () => {
  const full = run(pressPedal(idlePedal(0)), 900, 8);
  assert.equal(full.value, 1);
  // release from full
  let s = releasePedal(full), last = 1, zeroAt = null;
  for (let t = 8; t <= 800; t += 8) {
    s = stepPedal(s, 8);
    assert.ok(s.value <= last + 1e-9 && s.value >= 0, 'monotonic decay: ' + last + ' → ' + s.value);
    last = s.value;
    if (zeroAt === null && s.value === 0) zeroAt = t;
  }
  assert.ok(zeroAt !== null && zeroAt <= PEDAL_TIMING.releaseMs + 16 && zeroAt < PEDAL_TIMING.pressMs, 'release reaches idle faster than press: ' + zeroAt + ' ms');
  assert.equal(s.value, 0); assert.equal(s.phase, 'idle');
  // release from a partial level takes proportionally less time and starts from that level (no 0 jump)
  const partial = run(pressPedal(idlePedal(0)), 200, 4);
  assert.ok(partial.value > 0.2 && partial.value < 0.9);
  const r0 = releasePedal(partial);
  assert.equal(r0.value, partial.value, 'release starts from the current throttle');
  assert.ok(r0.duration < PEDAL_TIMING.releaseMs && r0.duration >= PEDAL_TIMING.minMs);
  const r1 = stepPedal(r0, 16);
  assert.ok(r1.value < partial.value && r1.value > partial.value - 0.2, 'first release frame is a smooth step');
  // re-press mid-decay continues upward from the decaying value
  const back = pressPedal(r1);
  assert.ok(Math.abs(back.value - r1.value) < 1e-12, 're-press does not jump back to 0');
  assert.ok(stepPedal(back, 16).value > r1.value, 'and climbs from there');
  // drag down retargets a partial throttle (hold phase), drag to 0 returns to idle
  let d = run(pressPedal(idlePedal(0)), 300, 4);
  d = dragPedal(d, 0.3);
  assert.equal(d.value, d.from, 'drag starts from the current value');
  d = run(d, 900, 8);
  assert.ok(Math.abs(d.value - 0.3) < 1e-9 && d.phase === 'hold', 'drag settles at the dragged level: ' + d.value);
  d = dragPedal(d, 0);
  d = run(d, 900, 8);
  assert.equal(d.value, 0); assert.equal(d.phase, 'idle');
  // retarget to the same level is a no-op
  assert.equal(retargetPedal(idlePedal(0), 0).phase, 'idle');
  assert.equal(retargetPedal(idlePedal(0.5), 0.5).phase, 'hold');
});

test('v3.15 pedal model rejects NaN/out-of-range input safely', () => {
  for (const bad of [NaN, undefined, 'x', Infinity, -3, 9]) {
    const c = clampPedal(bad);
    assert.ok(Number.isFinite(c) && c >= 0 && c <= 1, 'clampPedal ' + bad + ' → ' + c);
  }
  assert.equal(clampPedal(NaN), 0); assert.equal(clampPedal(9), 1); assert.equal(clampPedal(-3), 0);
  const p = retargetPedal(idlePedal(0), NaN);
  assert.equal(p.phase, 'idle'); assert.equal(p.value, 0);
  const stepped = stepPedal(pressPedal(idlePedal(0)), NaN);
  assert.ok(Number.isFinite(stepped.value));
  assert.equal(stepPedal(pressPedal(idlePedal(0)), -50).value, 0, 'negative dt does not advance');
  assert.equal(pressCurve(NaN), 0); assert.equal(pressCurve(Infinity), 0); assert.equal(releaseCurve(NaN), 1); assert.equal(releaseCurve(-5), 1);
  // idle state never gets stuck moving
  const done = run(pressPedal(idlePedal(1)), 200);
  assert.equal(done.phase, 'hold');
});

test('v3.15 haptic milestones: 25/50/75 ticks upward only, and a one-time 100 % detent', () => {
  assert.deepEqual(PEDAL_MILESTONES, [0.25, 0.5, 0.75]);
  assert.deepEqual(crossedMilestones(0, 1), [0.25, 0.5, 0.75]);
  assert.deepEqual(crossedMilestones(0.2, 0.3), [0.25]);
  assert.deepEqual(crossedMilestones(0.49, 0.51), [0.5]);
  assert.deepEqual(crossedMilestones(0.74, 1), [0.75]);
  assert.deepEqual(crossedMilestones(0.3, 0.7), [0.5]);
  assert.deepEqual(crossedMilestones(0.8, 0.4), [], 'releasing/dragging down never ticks');
  assert.deepEqual(crossedMilestones(0.25, 0.25), []);
  assert.deepEqual(crossedMilestones(NaN, 1), [0.25, 0.5, 0.75]);
  // walking a real ramp crosses each milestone exactly once
  const seen = []; let s = pressPedal(idlePedal(0));
  while (s.phase === 'moving') { const n = stepPedal(s, 8); seen.push(...crossedMilestones(s.value, n.value)); s = n; }
  assert.deepEqual(seen, [0.25, 0.5, 0.75]);
  assert.equal(isFullDetent(0.98, 1), true);
  assert.equal(isFullDetent(1, 1), false, 'detent fires only on the crossing');
  assert.equal(isFullDetent(0.5, 0.9), false);
  assert.equal(isFullDetent(1, 0.5), false);
});

// ===================== haptics helper =====================
function fakeNav({throwOn} = {}) {
  const calls = [];
  return {calls, vibrate(p) { calls.push(p); if (throwOn && p !== 0) throw new Error('blocked'); return true; }};
}
test('v3.15 haptics controller sends the press/milestone/detent/release pattern with rate limiting', () => {
  assert.equal(typeof HAPTICS_PATTERN.press, 'number');
  let t = 1000; const nav = fakeNav();
  const h = createHaptics({nav, now: () => t});
  assert.equal(h.enabled, true);
  assert.equal(h.tap(), true); assert.deepEqual(nav.calls, [HAPTICS_PATTERN.press]);
  assert.ok(HAPTICS_PATTERN.press >= 12 && HAPTICS_PATTERN.press <= 18, 'light press tap 12–18 ms');
  // a step tick right after is swallowed by the minimum gap (never buzzes continuously)
  t += 10; assert.equal(h.step(), false); assert.equal(nav.calls.length, 1);
  t += HAPTICS_MIN_GAP_MS; assert.equal(h.step(), true); assert.equal(nav.calls.at(-1), HAPTICS_PATTERN.milestone);
  t += 5; assert.equal(h.step(), false, 'second milestone inside the gap is rate-limited');
  // the 100 % detent is distinct and may fire even right after another tick
  assert.equal(h.detent(), true); assert.equal(nav.calls.at(-1), HAPTICS_PATTERN.detent);
  assert.ok(HAPTICS_PATTERN.detent > HAPTICS_PATTERN.milestone, 'detent is a firmer/longer click');
  t += HAPTICS_MIN_GAP_MS; assert.equal(h.release(), true); assert.equal(nav.calls.at(-1), HAPTICS_PATTERN.release);
  t += HAPTICS_MIN_GAP_MS; assert.equal(h.shift(), true); assert.equal(nav.calls.at(-1), HAPTICS_PATTERN.shift);
  // cancel stops any vibration in flight
  h.cancel(); assert.equal(nav.calls.at(-1), 0);
});

test('v3.15 haptics toggle off sends no vibration, and missing/throwing navigator is handled gracefully', () => {
  let t = 0; const nav = fakeNav();
  const h = createHaptics({nav, now: () => t});
  h.setEnabled(false);
  assert.equal(h.enabled, false);
  assert.equal(h.tap(), false); assert.equal(h.step(), false); assert.equal(h.detent(), false); assert.equal(h.release(), false);
  assert.equal(nav.calls.includes(0), true, 'disabling cancels any vibration in flight');
  assert.equal(nav.calls.filter(p => p > 0).length, 0, 'no vibration is sent while disabled');
  t += 1000; h.setEnabled(true); assert.equal(h.tap(), true, 're-enabling restores haptics');
  // default enabled=true when omitted
  assert.equal(createHaptics({nav: fakeNav()}).enabled, true);
  // no navigator at all (desktop / Node / iOS WebView)
  const none = createHaptics({nav: null, now: () => t});
  assert.doesNotThrow(() => { none.tap(); none.step(); none.detent(); none.release(); none.shift(); none.cancel(); });
  assert.equal(none.tap(), false); assert.equal(hapticsSupported(null), false); assert.equal(hapticsSupported(undefined), false);
  assert.equal(vibratePattern({}, 10), false); assert.equal(vibratePattern({vibrate: 'nope'}, 10), false);
  // a throwing vibrate() is swallowed and reported false
  const bad = createHaptics({nav: fakeNav({throwOn: true}), now: () => (t += 100)});
  assert.doesNotThrow(() => assert.equal(bad.tap(), false));
  assert.doesNotThrow(() => bad.cancel());
  // supported when vibrate exists
  assert.equal(hapticsSupported(fakeNav()), true);
  assert.equal(vibratePattern(fakeNav(), 14), true);
});

test('v3.15 haptics preference persists on/off (default on) and survives missing or throwing storage', () => {
  assert.equal(HAPTICS_STORAGE_KEY, 'engine-lab-haptics');
  const store = {data: {}, getItem(k) { return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); }};
  assert.equal(readHapticsEnabled(store), true, 'default ON');
  assert.equal(writeHapticsEnabled(store, false), false); assert.equal(store.data[HAPTICS_STORAGE_KEY], 'off');
  assert.equal(readHapticsEnabled(store), false);
  assert.equal(writeHapticsEnabled(store, true), true); assert.equal(store.data[HAPTICS_STORAGE_KEY], 'on');
  assert.equal(readHapticsEnabled(store), true);
  store.data[HAPTICS_STORAGE_KEY] = 'garbage'; assert.equal(readHapticsEnabled(store), true);
  const bad = {getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }};
  assert.equal(readHapticsEnabled(bad), true); assert.doesNotThrow(() => writeHapticsEnabled(bad, false));
  assert.equal(readHapticsEnabled(null), true);
});

// ===================== wiring, i18n, Android permission, version =====================
test('v3.15 progressive pedal and haptics are wired through the architecture layers', () => {
  const lab = src('useEngineLab.js'), acc = src('EngineControls.jsx'), drive = src('DriveControls.jsx'), wb = src('Workbench.jsx');
  const hook = src('ui/useProgressivePedal.js'), haptics = src('platform/haptics.js'), css = src('styles/base.css');
  // useEngineLab advances the ramp on the fixed 25 ms simulation clock for touch, drag and keyboard alike
  for (const token of ['from \'../../platform/haptics.js\'', 'from \'../../ui/accelPedal.js\'', 'advancePedal(dt*1000)', 'const next=stepPedal(st,ms)', 'pedalRef.current=pressPedal(st)', 'pedalRef.current=dragPedal', 'pedalRef.current=releasePedal(st)', 'pressAccelerator', 'dragAccelerator', 'releaseAccelerator', 'crossedMilestones(st.value,next.value)', 'isFullDetent(st.value,next.value)', 'const hp=hapticsRef.current', 'hp.step()', 'hp.detent()', 'pressing.current=false', 'hapticsRef.current?.tap()', 'hapticsRef.current?.release()', 'selectorHapticEvent(prev,v)', 'dispatchHapticEvent(hapticsRef.current', 'hapticsRef.current?.cancel()', 'accelerate:v=>{if(v>0)pressAccelerator();}', 'releaseThrottle:releaseAccelerator'])
    assert.ok(lab.includes(token), 'useEngineLab missing ' + token);
  assert.ok(!lab.includes('requestAnimationFrame(step'), 'ramp does not depend on rAF pacing (headless/low-FPS devices still ramp in real time)');
  assert.ok(!lab.includes('navigator.vibrate'), 'old ad-hoc navigator.vibrate calls replaced by the haptics helper');
  assert.ok(lab.includes('hapticsOn') && lab.includes('setHaptics'));
  // the pedal component interprets pointer/key via the hook and exposes live visual feedback hooks
  for (const token of ['useProgressivePedal', 'data-throttle={v.toFixed(2)}', "'--throttle':v.toFixed(3)", 'onPointerUp={onCancel}', 'onContextMenu'])
    assert.ok((acc + hook).includes(token), 'pedal component/hook missing ' + token);
  for (const token of ['onPointerDown', 'onPointerMove', 'onPointerUp', 'onPointerCancel', 'onLostPointerCapture', 'onKeyDown', 'onKeyUp', 'onBlur', 'onContextMenu', "addEventListener('blur'", "addEventListener('visibilitychange'", 'setPointerCapture', 'e.isPrimary === false'])
    assert.ok(hook.includes(token), 'useProgressivePedal missing ' + token);
  assert.ok(drive.includes('onPress={pressAccelerator}') && drive.includes('onDrag={dragAccelerator}') && drive.includes('onRelease={releaseAccelerator}') && drive.includes('onCancel={releaseThrottle}'));
  assert.ok(wb.includes('onPress={lab.pressAccelerator}') && wb.includes('onRelease={lab.releaseAccelerator}'));
  // settings toggle: default-on state, persisted, no new top-level button
  assert.ok(wb.includes('aria-pressed={lab.hapticsOn}') && wb.includes('onClick={()=>lab.setHaptics(!lab.hapticsOn)}') && wb.includes("t('settings.haptics')"));
  assert.ok(!wb.includes('hapticsButton'), 'haptics setting stays inside the settings dialog');
  // visual feedback: fill, glow, press depth and icon tilt follow --throttle; touch selection/context guard
  assert.ok(css.includes('var(--throttle,0)') && css.includes('box-shadow:0 0 calc(var(--throttle,0)*18px)') && css.includes('transform:translateY(calc(var(--throttle,0)*2px))') && css.includes('.acceleratorPedal i::after') && css.includes('-webkit-touch-callout:none'));
  // haptics helper is self-contained (platform layer) and works off navigator.vibrate
  assert.ok(!/import\s/.test(haptics.replace(/\/\/.*$/gm, '')), 'haptics helper has no imports (platform layer)');
  assert.ok(haptics.includes('nav.vibrate(pattern)') && haptics.includes('try {') && haptics.includes('nav.vibrate(0)'));
  // Android CI injects the VIBRATE permission after cap add/sync (android/ is gitignored)
  const wf = root('.github/workflows/native.yml');
  assert.ok(wf.includes('npx cap add android && npx cap sync android') && wf.includes('node scripts/android-permissions.mjs') && wf.includes('VIBRATE android/app/src/main/AndroidManifest.xml'));
  assert.ok(root('scripts/android-permissions.mjs').includes('android.permission.VIBRATE'));
  // the script really adds the permission to a Capacitor-style manifest and is idempotent
  const dir = mkdtempSync(join(tmpdir(), 'ecl-manifest-'));
  try {
    const file = join(dir, 'AndroidManifest.xml');
    writeFileSync(file, '<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <application />\n    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>\n');
    execFileSync(process.execPath, [resolve(rootDir, 'scripts/android-permissions.mjs'), file], {stdio: 'pipe'});
    const once = readFileSync(file, 'utf8');
    assert.ok(once.includes('<uses-permission android:name="android.permission.VIBRATE" />'));
    assert.ok(once.indexOf('VIBRATE') < once.indexOf('</manifest>'));
    execFileSync(process.execPath, [resolve(rootDir, 'scripts/android-permissions.mjs'), file], {stdio: 'pipe'});
    assert.equal(readFileSync(file, 'utf8'), once, 'running twice does not duplicate the permission');
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('v3.15 i18n has the haptics strings in EN and KO with matching key sets', () => {
  const enKeys = Object.keys(EN), koKeys = Object.keys(KO);
  assert.equal(enKeys.length, 1012); assert.equal(koKeys.length, 1012);
  assert.deepEqual([...enKeys].sort(), [...koKeys].sort());
  for (const k of ['settings.haptics', 'settings.hapticsOn', 'settings.hapticsOff', 'settings.hapticsNote']) {
    assert.ok(EN[k] && EN[k].length > 1, 'EN ' + k); assert.ok(KO[k] && KO[k].length > 1, 'KO ' + k);
    assert.notEqual(EN[k], KO[k], k + ' is translated');
  }
  assert.ok(EN['app.subtitle'].includes('V4.50') && KO['app.subtitle'].includes('V4.50'));
  assert.ok(EN['app.subtitle'].includes('Maximum graphics') && KO['app.subtitle'].includes('최고 화질'));
});

test('v3.15 version metadata and docs are bumped', () => {
  const pkg = JSON.parse(root('package.json')); assert.equal(pkg.version, '4.5.0');
  const lock = JSON.parse(root('package-lock.json')); assert.equal(lock.version, '4.5.0'); assert.equal(lock.packages[''].version, '4.5.0');
  assert.ok(root('CHANGELOG.md').includes('## v3.15.0'));
  assert.ok(root('README.md').includes('## V3.15'));
  assert.ok(root('ARCHITECTURE.md').includes('v3.15.0'));
  assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V4.50')"));
});
