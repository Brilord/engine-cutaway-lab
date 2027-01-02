// Module: features/drive/HShifter — v4.2.0 H-pattern manual gear gate (N + 1..n + R).
// Tap a gate slot or drag the knob along the H rails; the knob snaps to the nearest slot and
// releases onSelect(slotId). Slot ids: 0 = Neutral, -1 = Reverse, 1..n = forward gears.
import React,{useRef,useState} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {hPatternGate,nearestGateSlot} from '../../core/drivetrain/clutch.js';
export function HShifter({gears=6,current=0,onSelect,disabled=false,grind=false}){
 const {t}=useUi();
 const gate=hPatternGate(gears);
 const wrap=useRef(null),drag=useRef(null);
 const [hover,setHover]=useState(null);
 const pos=id=>gate.slots.find(s=>s.id===id)||gate.neutral;
 const cur=pos(current);
 const colX=s=>(s.col+.5)/gate.cols*100,rowY=s=>s.row===0?24:s.row===1?86:55;
 const hit=(clientX,clientY)=>{const r=wrap.current?.getBoundingClientRect?.();if(!r)return null;
  const x=(clientX-r.left)/r.width*gate.cols-0.5;
  const yy=Math.max(0,Math.min(1,((clientY-r.top)/r.height*100-24)/(86-24)));
  return nearestGateSlot(gate,x,yy);};
 const down=e=>{if(disabled||e.button!==0||e.isPrimary===false)return;e.preventDefault();drag.current={id:e.pointerId,y:e.clientY,moved:false,last:current,sx:e.clientX};try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}setHover(current);};
 const move=e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;if(!d.moved&&Math.hypot(e.clientX-d.sx,e.clientY-d.y)<6)return;d.moved=true;const s=hit(e.clientX,e.clientY);if(s){d.last=s.id;setHover(s.id);}};
 const up=e=>{if(!drag.current||drag.current.id!==e.pointerId)return;const moved=drag.current.moved,last=drag.current.last;drag.current=null;
  if(moved&&Number.isFinite(last)){onSelect?.(last);}else{onSelect?.(current);}setHover(null);};
 const cancel=()=>{drag.current=null;setHover(null);};
 const show=hover!=null?pos(hover):cur;
 return <div className={'hShifter'+(disabled?' disabled':'')+(grind?' grinding':'')} ref={wrap} data-testid="h-shifter" role="group" aria-label={t('gear.hPatternAria')}>
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
   <path d={`M ${colX(gate.slots[0])} 24 V 86`} className="rail"/>
   {Array.from({length:gate.cols-1},(_,c)=>{const x0=(c+.5)/gate.cols*100,x1=(c+1.5)/gate.cols*100;return <g key={c}><path d={`M ${x0} ${rowY({row:0})} H ${x1}`} className="rail"/><path d={`M ${x0} ${rowY({row:1})} H ${x1}`} className="rail"/><path d={`M ${colX(gate.slots[0])} ${rowY({row:0})} H ${x1}`} className="rail mid"/><path d={`M ${colX(gate.slots[0])} ${rowY({row:1})} H ${x1}`} className="rail mid"/></g>;})}
  </svg>
  {gate.slots.map(s=>{const activeId=show.id;
   return <button key={s.id} type="button" className={'gateSlot '+s.kind+((hover==null?cur.id===s.id:hover===s.id)?' selected':'')} style={{left:colX(s)+'%',top:rowY(s)+'%'}} disabled={disabled} data-testid={'gate-'+(s.kind==='reverse'?'R':s.label)} aria-label={t('gear.gateAria',{g:s.label})} aria-pressed={current===s.id} onClick={()=>{if(disabled)return;onSelect?.(s.id);}}>{s.label}</button>;})}
  <div className={'gateKnob'+(drag.current?' dragging':'')+(grind?' grind':'')} style={{left:colX(show)+'%',top:rowY(show)+'%'}} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onLostPointerCapture={cancel} onContextMenu={e=>e.preventDefault()} aria-hidden="true"/>
  <span className="gateCaption">{t('gear.hPattern')}</span>
 </div>;
}
