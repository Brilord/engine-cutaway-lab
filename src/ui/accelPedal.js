// 모듈: ui/accelPedal — 책임: 가속 페달의 점진적 램프 곡선(누름·떼기·드래그 목표)과 햅틱 마일스톤(순수). 의존: 없음. 공개: 이 파일. 테스트: tests/v3150-accel-haptics.test.js
// v3.15.0: the accelerator no longer jumps 0↔100 %. A full press ramps 0→1 over PEDAL_TIMING.pressMs with an
// ease-out curve (quick tip-in, steady mid-throttle, soft landing at full), and a release returns to 0 faster
// like a pedal return spring. Moving between any two levels scales the duration with the distance, so a
// re-press mid-decay continues from the current throttle and never jumps. Pure numbers only: the hook
// (useEngineLab / ui/useProgressivePedal) runs stepPedal() on requestAnimationFrame.

export const PEDAL_TIMING = {
  pressMs: 680,      // 0 → 100 % while held (full travel)
  releaseMs: 240,    // 100 % → 0 after releasing (snappier return spring)
  pressCurve: 2.2,   // ease-out exponent: ~30 % in the first 100 ms, 100 % at pressMs
  releaseCurve: 1.6, // faster initial drop, gentle settle into idle
  minMs: 48,         // shortest transition for tiny drag adjustments
  maxStepMs: 250,    // largest elapsed time integrated per call (a background tab or a stalled frame cannot skip the ramp)
};

// Throttle levels (ascending) that produce a soft haptic tick while pressing.
export const PEDAL_MILESTONES = [0.25, 0.5, 0.75];
// v4.2.0: the last 10 % of travel is a firmer kickdown micro-detent.
export const PEDAL_KICKDOWN = 0.9;

export const clampPedal = v => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; };

// Progress → eased fraction (both take and return 0..1 and are strictly monotonic in p).
export function pressCurve(p) { const x = clampPedal(p); return 1 - Math.pow(1 - x, PEDAL_TIMING.pressCurve); }
export function releaseCurve(p) { const x = clampPedal(p); return Math.pow(1 - x, PEDAL_TIMING.releaseCurve); }

// State: {value, from, to, elapsed (ms), duration (ms), phase: 'idle' | 'hold' | 'moving'}.
// 'idle' = resting at 0; 'hold' = resting at a non-zero level; 'moving' = interpolating from → to.
export function idlePedal(value = 0) {
  const v = clampPedal(value);
  return { value: v, from: v, to: v, elapsed: 0, duration: 0, phase: v > 0 ? 'hold' : 'idle' };
}

// Start (or retarget) a smooth transition from the current value to `target` (0..1).
export function retargetPedal(state, target) {
  const from = clampPedal(state?.value ?? 0), to = clampPedal(target);
  if (to === from) return { value: to, from: to, to, elapsed: 0, duration: 0, phase: to > 0 ? 'hold' : 'idle' };
  const rising = to > from;
  const base = rising ? PEDAL_TIMING.pressMs : PEDAL_TIMING.releaseMs;
  const duration = Math.max(PEDAL_TIMING.minMs, base * Math.abs(to - from));
  return { value: from, from, to, elapsed: 0, duration, phase: 'moving' };
}

export const pressPedal = state => retargetPedal(state, 1);
export const releasePedal = state => retargetPedal(state, 0);
export const dragPedal = (state, target) => retargetPedal(state, target);

// Advance by elapsed time. dtMs is clamped to maxStepMs so a background tab or a long stall cannot skip the ramp.
export function stepPedal(state, dtMs) {
  if (!state || state.phase !== 'moving') return state;
  const dt = Number.isFinite(dtMs) ? Math.max(0, Math.min(PEDAL_TIMING.maxStepMs, dtMs)) : 0;
  const elapsed = Math.min(state.duration, Math.max(0, state.elapsed) + dt);
  const p = state.duration > 0 ? elapsed / state.duration : 1;
  const rising = state.to > state.from;
  const eased = rising ? pressCurve(p) : 1 - releaseCurve(p);
  const value = clampPedal(state.from + (state.to - state.from) * eased);
  if (p >= 1) return { ...state, value: state.to, elapsed: state.duration, phase: state.to > 0 ? 'hold' : 'idle' };
  return { ...state, value, elapsed };
}

// Milestones crossed strictly upward between two consecutive values (haptic ticks while pressing).
export function crossedMilestones(prev, next) {
  const a = clampPedal(prev), b = clampPedal(next);
  return b > a ? PEDAL_MILESTONES.filter(m => a < m && b >= m) : [];
}
// True once when the ramp first reaches full throttle (100 % detent click).
export function isFullDetent(prev, next) {
  const a = clampPedal(prev), b = clampPedal(next);
  return a < 1 && b >= 1;
}

// v4.2.0 kickdown micro-detent: fires once when the pedal crosses into the 90–100 % zone.
export function crossedKickdown(prev, next) {
  const a = clampPedal(prev), b = clampPedal(next);
  return a < PEDAL_KICKDOWN && b >= PEDAL_KICKDOWN;
}
// Direct finger travel: a pointer's vertical position inside the pad maps to throttle (top = idle, bottom = full).
export function pedalTravelFromPointer(clientY, rect) {
  const top = rect?.top ?? 0, h = Math.max(56, rect?.height || 70);
  return clampPedal((clientY - top) / h);
}
// Visual detent zones for the pedal pad (0..1) used by the UI markers.
export const PEDAL_ZONES = Object.freeze([0.25, 0.5, 0.75, PEDAL_KICKDOWN, 1]);
