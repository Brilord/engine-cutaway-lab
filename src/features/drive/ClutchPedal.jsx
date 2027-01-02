// Module: features/drive/ClutchPedal — v4.2.0 finger clutch pedal for H-pattern manual cars.
// Press and hold to disengage (pointer capture), slide up to let the clutch out through its bite
// window, release to spring back smoothly. Value: 0 = released/engaged, 1 = fully depressed.
import React,{useEffect,useRef,useState} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {springStep} from '../../ui/pedalSpring.js';
import {clutchBitePoint,clutchReleasePoint} from '../../core/drivetrain/clutch.js';
export function ClutchPedal({value=0,onChange,disabled=false,compact=false}){
 const {t}=useUi();
 const active=useRef(false),target=useRef(0),val=useRef(value||0),raf=useRef(0),last=useRef(0),startY=useRef(0);
 const cb=useRef(onChange);cb.current=onChange;
 useEffect(()=>{if(!active.current)val.current=value||0;},[value]);
 const stop=()=>{if(raf.current){cancelAnimationFrame(raf.current);raf.current=0;}};
 const loop=now=>{
  const dt=Math.max(0,Math.min(40,now-last.current));last.current=now;
  // Pressed: foot springs down quickly toward the target. Released: spring returns to 0.
  const st=springStep({value:val.current,velocity:0},dt,{target:target.current,stiffness:active.current?420:230,damping:active.current?34:21});
  val.current=st.value;cb.current?.(+st.value.toFixed(3));
  const near=Math.abs(st.value-target.current)<.004&&Math.abs(st.velocity)<.05;
  if(near||(!active.current&&st.value<=0)){val.current=target.current;cb.current?.(+target.current.toFixed(3));raf.current=0;return;}
  raf.current=requestAnimationFrame(loop);
 };
 const kick=()=>{if(raf.current)return;last.current=typeof performance!=='undefined'?performance.now():0;raf.current=requestAnimationFrame(loop);};
 const down=e=>{if(disabled||e.button!==0||e.isPrimary===false)return;e.preventDefault();active.current=true;startY.current=e.clientY;target.current=1;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{/* optional */}
  kick();};
 const move=e=>{if(!active.current)return;const dy=startY.current-e.clientY;target.current=Math.max(0,Math.min(1,1-dy/150));};
 const up=e=>{if(!active.current)return;active.current=false;target.current=0;kick();};
 const cancel=()=>{if(!active.current&&target.current===0)return;active.current=false;target.current=0;if(!raf.current){val.current=0;cb.current?.(0);}};
 useEffect(()=>{const blur=()=>{if(active.current)cancel();};try{window.addEventListener('blur',blur);}catch{}return()=>{try{window.removeEventListener('blur',blur);}catch{}stop();if(active.current){active.current=false;target.current=0;cb.current?.(0);}};},[]);
 const v=Math.max(0,Math.min(1,Number(value)||0)),pct=Math.round(v*100);
 const bite=clutchBitePoint(),open=clutchReleasePoint();
 const state=v>=open?'open':v>bite?'bite':'engaged';
 return <button type="button" className={'clutchPedal hqPedal '+state+(v>0?' pressed':'')+(compact?' compact':'')} disabled={disabled} data-testid="clutch-pedal" data-clutch={v.toFixed(2)} aria-label={t('pedal.clutchAria')} style={{'--clutch':v.toFixed(3)}}
  onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel} onKeyDown={e=>{if(!disabled&&(e.code==='Space'||e.code==='Enter')&&!e.repeat){e.preventDefault();active.current=true;target.current=1;kick();}}} onKeyUp={e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();active.current=false;target.current=0;kick();}}} onBlur={cancel} onContextMenu={e=>e.preventDefault()}>
  <i style={{height:pct+'%'}} aria-hidden="true"/>
  <span className="clutchBite" aria-hidden="true" style={{bottom:(bite*100)+'%',height:((open-bite)*100)+'%'}}/>
  <span className="pedalLabel">{t('pedal.clutch')}</span>
  <b>{pct}%</b>
 </button>;
}
