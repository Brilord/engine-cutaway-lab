// Module: features/engine/Accelerator — v4.2.0 tactile high-quality finger accelerator pedal.
// Press-and-hold ramps smoothly (useProgressivePedal onPress), sliding the finger up/down the pad
// sets the throttle directly (onDrag), release eases back on a spring-damper (onRelease). The pad
// is drawn as a ribbed brushed-metal/rubber pedal with a hinge, travel detent marks and a 90–100 %
// kickdown zone; pointer capture keeps tracking outside the pad, and haptics fire from usePedalRamp.
import React,{useEffect,useRef,useState} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {useProgressivePedal} from '../../ui/useProgressivePedal.js';
import {springStep} from '../../ui/pedalSpring.js';
import {PEDAL_ZONES,PEDAL_KICKDOWN} from '../../ui/accelPedal.js';
export function Accelerator({value,onChange,onPress,onDrag,onRelease,onCancel,disabled,compact=false,ev=false}){
 const handlers=useProgressivePedal({disabled,onPress,onDrag,onRelease,onCancel});const {t}=useUi();
 const v=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0,pct=Math.round(v*100);
 // Visual press depth: follows the finger while pressed, then springs back like a real return spring.
 const visRef=useRef({value:0,velocity:0}),[press,setPress]=useState(0);
 useEffect(()=>{
  let raf=0,last=typeof performance!=='undefined'?performance.now():0;
  const tick=now=>{const dt=Math.max(0,Math.min(40,now-last));last=now;
   if(v>0){const cur=visRef.current.value+(v-visRef.current.value)*Math.min(1,dt/36);visRef.current={value:cur,velocity:(cur-visRef.current.value)/(Math.max(1,dt)/1000)};}
   else visRef.current=springStep(visRef.current,dt,{target:0});
   setPress(visRef.current.value);
   if(Math.abs(visRef.current.value-v)>.003||Math.abs(visRef.current.velocity)>.05)raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf);
 },[v]);
 const kick=v>=PEDAL_KICKDOWN;
 return <div className={'accelerator hq '+(compact?'compact':'')+(disabled?' isDisabled':'')} style={{'--press':press.toFixed(3)}}>
  {!compact&&<div className="label"><span>{t('pedal.accel')}</span><b>{pct}%</b></div>}
  {!compact&&<input aria-label="Momentary accelerator position" type="range" min="0" max="1" step=".01" value={v} disabled={disabled} onChange={e=>onChange(+e.target.value)} onPointerUp={onCancel} onPointerCancel={onCancel} onKeyUp={onCancel} onBlur={onCancel}/>}
  <button type="button" className={'acceleratorPedal hqPedal '+(v>0?'pressed':'')+(kick?' kickdown':'')} disabled={disabled} aria-label={t('pedal.accelAria')} data-testid="accelerator-pedal" data-throttle={v.toFixed(2)} data-kickdown={kick?'true':'false'} style={{'--throttle':v.toFixed(3)}} {...handlers}>
   <i style={{width:pct+'%'}} aria-hidden="true"/>
   <span className="pedalPad" aria-hidden="true">
    <span className="pedalPadFace"><em/><em/><em/><em/><em/><em/></span>
    <span className="pedalHinge"/>
   </span>
   <span className="pedalTravel" aria-hidden="true">
    {PEDAL_ZONES.map(z=><em key={z} style={{bottom:(z*100)+'%'}} className={z>=PEDAL_KICKDOWN?'kick':''}/>)}
    <span className="travelFill" style={{height:(v*100)+'%'}}/>
   </span>
   <span className="pedalIcon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="7" y="2" width="10" height="20" rx="3" transform="rotate(15 12 12)"/><path d="m10 7 4 1m-5 3 4 1m-5 3 4 1"/></svg></span>
   <span className="pedalLabel">{disabled?t(ev?'pedal.powerToDrive':'pedal.startToRev'):compact?t('pedal.accel'):v>0?(kick?t('pedal.kickdown'):t('pedal.hold')):t('pedal.slideHint')}</span>
   <b className="pedalPct">{pct}%</b>
  </button>
 </div>;
}
