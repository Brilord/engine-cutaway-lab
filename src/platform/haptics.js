// 모듈: platform/haptics — 책임: 진동 피드백(웹 Vibration API / Android WebView VIBRATE 권한)의 안전한 래퍼와 리듬·스로틀. 의존: 없음. 공개: 이 파일. 테스트: tests/v3150-accel-haptics.test.js
// v3.15.0: one tiny controller for tactile feedback. navigator.vibrate() is feature-detected and wrapped in
// try/catch (desktop browsers, iOS and some WebViews simply lack it); calls are rate-limited so a 60 fps
// throttle ramp can never buzz continuously or block the main thread. In the Android APK the Capacitor
// WebView uses the same navigator.vibrate() path, which needs <uses-permission android:name="VIBRATE" />
// in the generated AndroidManifest.xml (added by scripts/android-permissions.mjs in CI). No native plugin.

export const HAPTICS_PATTERN = {
  press: 14,     // ms — light tap when the pedal is first pressed
  milestone: 8,  // ms — soft tick at 25 / 50 / 75 %
  detent: 28,    // ms — firmer click at full throttle (100 %)
  release: 10,   // ms — light tap when the pedal is let go
  shift: 8,      // ms — manual gearshift paddle
  kickdown: 20,  // ms — firmer micro-detent when the accelerator passes ~90 %
  grind: 38,     // ms — rejected clutchless gear change (synchro grind cue)
};

// Minimum spacing between ordinary haptic calls; the 100 % detent may fire even right after a milestone.
export const HAPTICS_MIN_GAP_MS = 45;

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

// createHaptics({nav, now, enabled}) → controller
//   enabled (default true) gates every call; setEnabled(false) also cancels a vibration in flight.
//   tap/step/detent/release/shift return true when a vibration was actually requested.
//   now is injectable (ms clock) so the rate limiter is unit-testable without timers.
export function createHaptics({ nav = defaultNavigator(), now = () => Date.now(), enabled = true } = {}) {
  let on = enabled !== false;
  let lastAt = -Infinity;
  const fire = (ms, force = false) => {
    if (!on) return false;
    const t = now();
    if (!force && t - lastAt < HAPTICS_MIN_GAP_MS) return false;
    const ok = vibratePattern(nav, ms);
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
    cancel() { try { if (nav && typeof nav.vibrate === 'function') nav.vibrate(0); } catch { /* unsupported or blocked */ } },
    get lastAt() { return lastAt; },
  };
  return controller;
}
