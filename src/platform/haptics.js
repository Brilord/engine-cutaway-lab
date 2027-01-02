// 모듈: platform/haptics — 책임: 진동 피드백(웹 Vibration API / Android WebView VIBRATE 권한)의 안전한 래퍼와 리듬·스로틀. 의존: 없음. 공개: 이 파일. 테스트: tests/v3150-accel-haptics.test.js
// v3.15.0: one tiny controller for tactile feedback. navigator.vibrate() is feature-detected and wrapped in
// try/catch (desktop browsers, iOS and some WebViews simply lack it); calls are rate-limited so a 60 fps
// throttle ramp can never buzz continuously or block the main thread. In the Android APK the Capacitor
// WebView uses the same navigator.vibrate() path, which needs <uses-permission android:name="VIBRATE" />
// in the generated AndroidManifest.xml (added by scripts/android-permissions.mjs in CI). No native plugin.
// v4.3.0: distinct gear-shift patterns (upshift thud, downshift double-pulse, paddle click, grind stutter)
// and slip/TCS traction pulses scaled by severity with their own cooldown so it feels crisp, not buzzing.
// v4.4.0: realistic multi-pulse pattern per gear-change path (normal/hard upshift, downshift blip, DCT/F1 paddle
// click-thump, motorcycle clunk-kick, H-pattern gate detent + clutch-bite thunk scaled by smoothness,
// Neutral/Reverse double-tick) with a dedicated rapid-shift gate so quick double downshifts both fire.

export const HAPTICS_PATTERN = {
  press: 14,     // ms — light tap when the pedal is first pressed
  milestone: 8,  // ms — soft tick at 25 / 50 / 75 %
  detent: 28,    // ms — firmer click at full throttle (100 %)
  release: 10,   // ms — light tap when the pedal is let go
  shift: 8,      // ms — legacy light tick (kept for compatibility)
  kickdown: 20,  // ms — firmer micro-detent when the accelerator passes ~90 %
  grind: 38,     // ms — rejected clutchless gear change (synchro grind cue)
  // v4.3.0 gear-shift + traction vocabulary
  upshift: 16,            // ms — subtle smooth clutch-hand-off thump on a normal upshift
  downshift: [14, 24, 20], // ms on/off/on — firmer double pulse on downshift
  paddle: 6,              // ms — legacy subtle F1 / motorcycle sequential paddle click
  shiftStutter: [10, 14, 10, 14, 12], // rough stutter on a missed/grinding shift
  tractionBase: 8,        // ms — shortest TCS / wheelspin pulse at the lightest slip
  tractionRange: 12,      // ms — extra pulse length at full slip (8 → 20 ms)
  // v4.4.0 physically distinct gear-change patterns
  upshiftHard: [22, 10, 12],       // WOT / redline punchy shift-snap thud
  downshiftBlip: [10, 16, 8, 14, 22], // rev-match blip + engagement double-pulse
  paddleShift: [6, 8, 14],         // DCT / F1 / paddle ultra-tight metallic click-thump
  motoShift: [12, 9, 18],          // motorcycle sequential crisp mechanical clunk-kick
  hGateDetent: 6,                  // H-pattern neutral-gate detent tick
  hPattern: [6, 14, 18],           // H-pattern neutral-gate detent + clutch-bite thunk (default mid smoothness)
  neutral: [8, 26, 8],             // soft double-tick detent for Neutral / drive engagement
  reverse: [8, 32, 8],             // slightly firmer gate gap for Reverse engagement
  test: [16, 40, 26],              // v4.5.0 settings-panel test vibration (strong → light double pulse)
};
// v4.5.0 haptic calibration: global intensity 0..1 scales every pulse length (gaps keep the rhythm).
export const HAPTICS_INTENSITY_DEFAULT = 1;
export const HAPTICS_INTENSITY_MIN = 0;
export const HAPTICS_INTENSITY_MAX = 1;
// Scale a pattern (number ms or vibrate/pause array) by intensity. Intensity 1 returns the pattern
// untouched; 0 returns null (nothing to vibrate). Pulse durations stay >= 1 ms so a tick is never lost.
export function scaleHapticPattern(pattern, intensity = 1) {
  const k = Number.isFinite(+intensity) ? Math.max(HAPTICS_INTENSITY_MIN, Math.min(HAPTICS_INTENSITY_MAX, +intensity)) : HAPTICS_INTENSITY_DEFAULT;
  if (k <= 0) return null;
  if (k >= 1) return pattern;
  if (Array.isArray(pattern)) return pattern.map((v, i) => (i % 2 === 0 ? Math.max(1, Math.round(v * k)) : v));
  return Math.max(1, Math.round(Number(pattern) * k));
}
export const HAPTICS_MIN_GAP_MS = 45;
export const SHIFT_MIN_GAP_MS = 12; // guard only against same-instant duplicates — rapid consecutive shifts both fire
export const TRACTION_HAPTIC = Object.freeze({threshold:.12,cooldownMs:150,minPulseMs:6,maxPulseMs:20,minGapMs:20,maxGapMs:38});
export const HPATTERN_HAPTIC = Object.freeze({tickMs:6,gapMinMs:12,gapMaxMs:16,thunkMinMs:10,thunkMaxMs:24});

const defaultNavigator = () => { try { return typeof navigator !== 'undefined' ? navigator : null; } catch { return null; } };
export function hapticsSupported(nav = defaultNavigator()) {
  try { return !!nav && typeof nav.vibrate === 'function'; } catch { return false; }
}
// Low-level guarded call. Returns true only when the platform accepted the call without throwing.
export function vibratePattern(nav, pattern) {
  try {
    if (!nav || typeof nav.vibrate !== 'function') return false;
    nav.vibrate(pattern);
    return true;
  } catch { return false; }
}
// H-pattern shift: neutral-gate detent tick + clutch-bite thunk. smoothness 0..1 (1 = gentle clutch ease-in,
// 0 = dumped clutch). A smoother release gives a softer, shorter thunk; dumping the clutch gives a heavy thunk.
export function hPatternShiftPattern(smoothness = 1) {
  const s = Number.isFinite(+smoothness) ? Math.max(0, Math.min(1, +smoothness)) : 1;
  const gap = Math.round(HPATTERN_HAPTIC.gapMaxMs - (HPATTERN_HAPTIC.gapMaxMs - HPATTERN_HAPTIC.gapMinMs) * s);
  const thunk = Math.round(HPATTERN_HAPTIC.thunkMaxMs - (HPATTERN_HAPTIC.thunkMaxMs - HPATTERN_HAPTIC.thunkMinMs) * s);
  return [HPATTERN_HAPTIC.tickMs, gap, thunk];
}
// Slip severity (0..1) → pulsed vibration pattern: stronger slip pulse is longer and more urgent.
// Below the threshold (or non-finite) there is no vibration (returns null).
export function tractionPattern(severity){
  const s=Number(severity);
  if(!Number.isFinite(s)||s<=TRACTION_HAPTIC.threshold)return null;
  const k=Math.max(0,Math.min(1,(s-TRACTION_HAPTIC.threshold)/(1-TRACTION_HAPTIC.threshold)));
  const pulse=Math.round(TRACTION_HAPTIC.minPulseMs+(TRACTION_HAPTIC.maxPulseMs-TRACTION_HAPTIC.minPulseMs)*k);
  const gap=Math.round(TRACTION_HAPTIC.maxGapMs-(TRACTION_HAPTIC.maxGapMs-TRACTION_HAPTIC.minGapMs)*k);
  return [pulse,gap,pulse];
}
export function tractionCooldownFor(severity){
  const s=Number.isFinite(+severity)?Math.max(0,Math.min(1,+severity)):0;
  return Math.round(TRACTION_HAPTIC.cooldownMs*(1-.35*s));
}

// createHaptics({nav, now, enabled}) → controller
//   enabled (default true) gates every call; setEnabled(false) also cancels a vibration in flight.
//   tap/step/detent/release/shift/upshift/.../traction return true when a vibration was requested.
//   now is injectable (ms clock) so the rate limiter is unit-testable without timers.
export function createHaptics({ nav = defaultNavigator(), now = () => Date.now(), enabled = true, intensity = HAPTICS_INTENSITY_DEFAULT } = {}) {
  let on = enabled !== false;
  let strength = Number.isFinite(+intensity) ? Math.max(HAPTICS_INTENSITY_MIN, Math.min(HAPTICS_INTENSITY_MAX, +intensity)) : HAPTICS_INTENSITY_DEFAULT;
  let lastAt = -Infinity, lastShiftAt = -Infinity, lastTractionAt = -Infinity, lastTractionCooldown = TRACTION_HAPTIC.cooldownMs;
  const fire = (pattern, force = false) => {
    if (!on) return false;
    const scaled = scaleHapticPattern(pattern, strength);
    if (scaled == null) return false;
    const t = now();
    if (!force && t - lastAt < HAPTICS_MIN_GAP_MS) return false;
    const ok = vibratePattern(nav, scaled);
    if (ok) lastAt = t;
    return ok;
  };
  // Gear-change family: every accepted shift fires even when the previous one is still fresh (>= 12 ms),
  // so a quick paddle double-downshift or rapid gate click is felt as two distinct shifts.
  const fireShift = (pattern) => {
    if (!on) return false;
    const scaled = scaleHapticPattern(pattern, strength);
    if (scaled == null) return false;
    const t = now();
    if (t - lastShiftAt < SHIFT_MIN_GAP_MS) return false;
    const ok = vibratePattern(nav, scaled);
    if (ok) { lastShiftAt = t; lastAt = t; }
    return ok;
  };
  const controller = {
    get enabled() { return on; },
    setEnabled(value) { on = value !== false; if (!on) controller.cancel(); },
    // v4.5.0 calibration: 0..1 intensity scales every pulse; test() plays a fixed double pulse regardless of cooldown.
    get intensity() { return strength; },
    setIntensity(value) { strength = Number.isFinite(+value) ? Math.max(HAPTICS_INTENSITY_MIN, Math.min(HAPTICS_INTENSITY_MAX, +value)) : HAPTICS_INTENSITY_DEFAULT; if (strength <= 0) controller.cancel(); },
    test() { return fire(HAPTICS_PATTERN.test, true); },
    tap() { return fire(HAPTICS_PATTERN.press); },
    step() { return fire(HAPTICS_PATTERN.milestone); },
    detent() { return fire(HAPTICS_PATTERN.detent, true); },
    release() { return fire(HAPTICS_PATTERN.release); },
    shift() { return fire(HAPTICS_PATTERN.shift); },
    kickdown() { return fire(HAPTICS_PATTERN.kickdown, true); },
    // v4.3.0/v4.4.0 gear-shift feedback — every path has a distinct physical pattern.
    upshift() { return fireShift(HAPTICS_PATTERN.upshift); },
    upshiftHard() { return fireShift(HAPTICS_PATTERN.upshiftHard); },
    downshift() { return fireShift(HAPTICS_PATTERN.downshift); },
    downshiftBlip() { return fireShift(HAPTICS_PATTERN.downshiftBlip); },
    paddle() { return fireShift(HAPTICS_PATTERN.paddle); }, // legacy subtle click (kept for tests/back-compat)
    paddleShift() { return fireShift(HAPTICS_PATTERN.paddleShift); },
    moto() { return fireShift(HAPTICS_PATTERN.motoShift); },
    hpattern(smoothness = 1) { return fireShift(hPatternShiftPattern(smoothness)); },
    neutral() { return fireShift(HAPTICS_PATTERN.neutral); },
    reverse() { return fireShift(HAPTICS_PATTERN.reverse); },
    grind() { return fireShift(HAPTICS_PATTERN.grind); },
    // v4.3.0 traction / wheel-slip pulse: severity 0..1, own cooldown shrinks with severity.
    traction(severity) {
      if (!on) return false;
      const pattern = scaleHapticPattern(tractionPattern(severity), strength);
      if (!pattern) return false;
      const t = now();
      if (t - lastTractionAt < lastTractionCooldown) return false;
      const ok = vibratePattern(nav, pattern);
      if (ok) { lastTractionAt = t; lastTractionCooldown = tractionCooldownFor(severity); }
      return ok;
    },
    cancel() { try { if (nav && typeof nav.vibrate === 'function') nav.vibrate(0); } catch { /* unsupported or blocked */ } },
    get lastAt() { return lastAt; },
    get lastShiftAt() { return lastShiftAt; },
    get lastTractionAt() { return lastTractionAt; },
  };
  return controller;
}
