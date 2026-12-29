// 모듈: ui/useProgressivePedal — 책임: 가속 페달 버튼의 포인터·키 홀드 해석(누름/세로 드래그/떼기/취소)과 고착 방지 클린업. 의존: react. 테스트: smoke, tests/v3150-accel-haptics.test.js(정적)
// v3.15.0: the pedal button only interprets input. The ramp animation, throttle publication and haptics live
// in useEngineLab (shared with the ArrowUp/Space keyboard path) so touch, drag and keyboard feel identical.
// Hooks: onPress() starts the press ramp, onDrag(target 0..1) retargets while held (drag down = less throttle),
// onRelease() starts the smooth return to idle, onCancel() is a hard stop for pointercancel / lost capture /
// blur / visibilitychange / disabled / unmount so throttle can never stay stuck pressed.
import {useEffect, useRef} from 'react';

export function useProgressivePedal({disabled, onPress, onDrag, onRelease, onCancel}) {
  const active = useRef(null); // {id: pointerId | 'key', y}
  const cb = useRef({});
  cb.current = {onPress, onDrag, onRelease, onCancel};
  const hardCancel = () => { if (active.current === null) return; active.current = null; cb.current.onCancel?.(); };
  const softRelease = () => { if (active.current === null) return; active.current = null; cb.current.onRelease?.(); };

  // Disabling the pedal mid-hold (engine stopped, paused, dialog opened) must zero throttle at once.
  useEffect(() => { if (disabled && active.current !== null) hardCancel(); }, [disabled]);
  useEffect(() => {
    const winBlur = () => { if (active.current !== null) hardCancel(); };
    const vis = () => { if (typeof document !== 'undefined' && document.hidden) winBlur(); };
    try { window.addEventListener('blur', winBlur); } catch { /* non-DOM test environment */ }
    try { document.addEventListener('visibilitychange', vis); } catch { /* non-DOM test environment */ }
    return () => {
      try { window.removeEventListener('blur', winBlur); } catch { /* ignore */ }
      try { document.removeEventListener('visibilitychange', vis); } catch { /* ignore */ }
      if (active.current !== null) { active.current = null; cb.current.onCancel?.(); }
    };
  }, []);

  const down = e => {
    if (disabled || active.current !== null || e.button !== 0 || e.isPrimary === false) return;
    e.preventDefault();
    active.current = {id: e.pointerId, y: e.clientY};
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer capture is best-effort */ }
    cb.current.onPress?.();
  };
  const move = e => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    if (Math.abs(e.clientY - a.y) < 8) return; // dead-zone: a tiny thumb jitter keeps the full press/ramp
    // v3.17.0 phone ergonomics: absolute pedal position (lower thumb = more throttle, exactly like
    // pushing a pedal deeper). Sliding the thumb up eases off; the whole screen above the pad is
    // usable travel thanks to pointer capture, so a thumb pressed near the screen bottom can still
    // dial any throttle level instead of running out of downward room.
    const rect = e.currentTarget.getBoundingClientRect?.();
    const top = rect?.top ?? 0, h = Math.max(56, rect?.height || 70);
    cb.current.onDrag?.(Math.max(0, Math.min(1, (e.clientY - top) / h)));
  };
  const up = e => { if (active.current?.id === e.pointerId) softRelease(); };
  const cancel = e => { if (active.current?.id === e.pointerId) hardCancel(); };
  const keyDown = e => {
    if (!disabled && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      if (active.current === null) { active.current = {id: 'key', y: 0}; cb.current.onPress?.(); }
    }
  };
  const keyUp = e => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (active.current?.id === 'key') softRelease();
    }
  };
  const blur = () => { if (active.current !== null) hardCancel(); };
  const contextMenu = e => e.preventDefault();
  return {onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel, onLostPointerCapture: cancel, onKeyDown: keyDown, onKeyUp: keyUp, onBlur: blur, onContextMenu: contextMenu};
}
