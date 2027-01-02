// 모듈: platform/haptics — 책임: 진동 피드백(웹 Vibration API / Android WebView VIBRATE 권한)의 안전한 래퍼와 리듬·스로틀. 의존: 없음. 공개: 이 파일. 테스트: tests/v3150-accel-haptics.test.js
// v3.15.0: one tiny controller for tactile feedback. navigator.vibrate() is feature-detected and wrapped in
// try/catch (desktop browsers, iOS and some WebViews simply lack it); calls are rate-limited so a 60 fps
// throttle ramp can never buzz continuously or block the main thread. In the Android APK the Capacitor
// WebView uses the same navigator.vibrate() path, which needs <uses-permission android:name="VIBRATE" />
// in the generated AndroidManifest.xml (added by scripts/android-permissions.mjs in CI). No native plugin.
// v4.3.0: distinct gear-shift patterns (upshift thud, downshift double-pulse, paddle click, grind stutter)
// and slip/TCS traction pulses scaled by severity with their own cooldown so it feels crisp, not buzzing.

export const HAPTICS_PATTERN = {
  press: 14,     // ms — light tap when the pedal is first pressed
  milestone: 8,  // ms — soft tick at 25 / 50 / 75 %
  detent: 28,    // ms — firmer click at full throttle (100 %)
  release: 10,   // ms — light tap when the pedal is let go
  shift: 8,      // ms — manual gearshift paddle (legacy light tick)
  kickdown: 20,  // ms — firmer micro-detent when the accelerator passes ~90 %
  grind: 38,     // ms — rejected clutchless gear change (synchro grind cue)
  // v4.3.0 gear-shift + traction vocabulary
  upshift: 16,            // ms — crisp short thud on a clean upshift
  downshift: [14, 24, 20], // ms on/off/on — firmer double pulse on downshift / rev-match
  paddle: 6,              // ms — subtle F1 / motorcycle sequential paddle click
  shiftStutter: [10, 14, 10, 14, 12], // rough stutter on a missed/grinding shift
  tractionBase: 8,        // ms — shortest TCS / wheelspin pulse at the lightest slip
  tractionRange: 12,      // ms — extra pulse length at full slip (8 → 20 ms)
};
export const HAPTICS_MIN_GAP_MS = 45;
export const TRACTION_HAPTIC = Object.freeze({threshold:.12,cooldownMs:150,minPulseMs:6,maxPulseMs:20,minGapMs:20,maxGapMs:38});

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
//   tap/step/detent/release/shift/upshift/downshift/paddle/grind/traction return true when a vibration was requested.
//   now is injectable (ms clock) so the rate limiter is unit-testable without timers.
export function createHaptics({ nav = defaultNavigator(), now = () => Date.now(), enabled = true } = {}) {
  let on = enabled !== false;
  let lastAt = -Infinity, lastTractionAt = -Infinity, lastTractionCooldown = TRACTION_HAPTIC.cooldownMs;
  const fire = (pattern, force = false) => {
    if (!on) return false;
    const t = now();
    if (!force && t - lastAt < HAPTICS_MIN_GAP_MS) return false;
    const ok = vibratePattern(nav, pattern);
    if (ok) lastAt = t;
    return ok;
  };
  const controller = {
    get enabled() { return on; },
    setEnabled(value) { on = value !== false; if (!on) controller.cancel(); },
    tap() { return fire(HAPTICS_PATTERN.press); },
    step() { return fire(HAPTICS_PATTERN.milestone); },
    detent() { return fire(HAPTICS_PATTERN.detent, true); },
    release() { return fire(HAPTICS_PATTERN.release); },
    shift() { return fire(HAPTICS_PATTERN.shift); },
    kickdown() { return fire(HAPTICS_PATTERN.kickdown, true); },
    grind() { return fire(HAPTICS_PATTERN.grind, true); },
    // v4.3.0 gear-shift feedback
    upshift() { return fire(HAPTICS_PATTERN.upshift, true); },
    downshift() { return fire(HAPTICS_PATTERN.downshift, true); },
    paddle() { return fire(HAPTICS_PATTERN.paddle); },
    // v4.3.0 traction / wheel-slip pulse: severity 0..1, own cooldown shrinks with severity.
    traction(severity) {
      if (!on) return false;
      const pattern = tractionPattern(severity);
      if (!pattern) return false;
      const t = now();
      if (t - lastTractionAt < lastTractionCooldown) return false;
      const ok = vibratePattern(nav, pattern);
      if (ok) { lastTractionAt = t; lastTractionCooldown = tractionCooldownFor(severity); }
      return ok;
    },
    cancel() { try { if (nav && typeof nav.vibrate === 'function') nav.vibrate(0); } catch { /* unsupported or blocked */ } },
    get lastAt() { return lastAt; },
    get lastTractionAt() { return lastTractionAt; },
  };
  return controller;
}
