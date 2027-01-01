// Module: features/engine/Accelerator — progressive accelerator pedal (press ramp, drag-to-reduce, smooth release).
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {useProgressivePedal} from '../../ui/useProgressivePedal.js';
// v3.15.0: progressive pedal. Press starts the ramp (onPress), dragging down retargets a partial throttle (onDrag),
// release returns smoothly to idle (onRelease); pointercancel/blur/visibility loss hard-zero it (onCancel).
export function Accelerator({value,onChange,onPress,onDrag,onRelease,onCancel,disabled,compact=false,ev=false}){
 const handlers=useProgressivePedal({disabled,onPress,onDrag,onRelease,onCancel});const {t}=useUi();
 const v=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0,pct=Math.round(v*100);
 return <div className={'accelerator '+(compact?'compact':'')}>
  {!compact&&<div className="label"><span>{t('pedal.accel')}</span><b>{pct}%</b></div>}
  {!compact&&<input aria-label="Momentary accelerator position" type="range" min="0" max="1" step=".01" value={v} disabled={disabled} onChange={e=>onChange(+e.target.value)} onPointerUp={onCancel} onPointerCancel={onCancel} onKeyUp={onCancel} onBlur={onCancel}/>}
  <button type="button" className={'acceleratorPedal '+(v>0?'pressed':'')} disabled={disabled} aria-label={t('pedal.accelAria')} data-throttle={v.toFixed(2)} style={{'--throttle':v.toFixed(3)}} {...handlers}>
   <i style={{width:pct+'%'}} aria-hidden="true"/><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="3" transform="rotate(15 12 12)"/><path d="m10 7 4 1m-5 3 4 1m-5 3 4 1"/></svg><span>{disabled?t(ev?'pedal.powerToDrive':'pedal.startToRev'):compact?t('pedal.accel'):t('pedal.hold')}</span><b>{pct}%</b>
  </button>
 </div>;
}
