// Transmission kinematics. All road velocities are in m/s (magnitude; direction is a separate selector).
import {clamp} from '../math/physicsMath.js';
export const GEARS=Object.freeze([3.8,2.25,1.52,1.14,.86,.68]); // legacy fallback
export const gearCount=v=>(v.gears||GEARS).length;
// Shift schedule ceiling: series hybrids shift on their motor redline (the combustion
// generator speed is independent of road speed); combustion vehicles use engine redline.
export const shiftCeiling=(v,spec)=>v.hybrid?(v.motorMaxRPM??spec.maxRPM):spec.maxRPM;
export const wheelRPM=(speed,v)=>Math.max(0,speed)*60/(2*Math.PI*v.radius);
export const gearRatio=(gear,v)=>{const i=clamp(Math.round(gear)||1,1,gearCount(v))-1;return (v.gears||GEARS)[i]*(v.transmission?.finalDrives?.[i]??v.finalDrive);};
export const shaftRPM=(speed,gear,v)=>wheelRPM(speed,v)*gearRatio(gear,v);
export const speedAtRPM=(rpm,gear,v)=>rpm/gearRatio(gear,v)*(2*Math.PI*v.radius)*.06;
export const DRIVING=Object.freeze(['D','M','R']);
export const isDriving=selector=>selector==='D'||selector==='M'||selector==='R';
// Reverse uses the first-gear reduction (representative assumption) with a low speed limit.
export const reverseRatio=v=>gearRatio(1,v);
export const REVERSE_LIMIT_KMH=20;
export const MAX_ROAD_GRADE=15;
export function shiftThresholds(v,spec,throttle){
 const p=v.transmission||{},t=clamp(throttle,0,1),cap=shiftCeiling(v,spec);
 return {up:cap*((p.upLow??.53)+((p.upHigh??.87)-(p.upLow??.53))*t),down:cap*((p.downLow??.23)+((p.downHigh??.41)-(p.downLow??.23))*t)};
}
// Road grade modifies the automatic shift schedule. Uphill the engine must work
// against gravity, so the throttle-equivalent load rises (later upshifts, earlier
// kickdown). Downhill with a closed throttle the box downshifts early to supply
// engine braking and holds the gear, with a wider hysteresis band to stop hunting.
export function gradeShiftBias(speed,grade){
 const g=clamp(Number(grade)||0,-MAX_ROAD_GRADE,MAX_ROAD_GRADE)/100;
 return g*7*clamp(speed/35,.2,1);
}
export function selectGear(s,v,spec,throttle,grade=0){
 const count=gearCount(v),speed=Math.abs(s.speed);
 if(count===1||speed<.6)return 1;
 const gear=clamp(Math.round(s.gear)||1,1,count);
 if(s.shiftTime>0||s.shiftCooldown>0)return gear;
 const cap=shiftCeiling(v,spec),bias=gradeShiftBias(speed,grade);
 const {up,down}=shiftThresholds(v,spec,clamp(clamp(throttle,0,1)+Math.max(0,bias),0,1));
 let upAdj=up,downAdj=down;
 const margin=cap*.035*(1+2*Math.abs(bias));
 if(bias<0&&throttle<.2){
  // Engine-braking downshift and gear hold on a descent.
  const extra=Math.min(.3,Math.abs(bias)*.45)*cap;
  downAdj=clamp(down+extra,0,cap-margin);
  upAdj=Math.min(cap*.98,up+Math.min(.25,Math.abs(bias)*.35)*cap);
 }
 const rpm=shaftRPM(speed,gear,v);
 if(gear<count&&rpm>=upAdj&&shaftRPM(speed,gear+1,v)>downAdj+margin)return gear+1;
 if(gear>1&&rpm<downAdj&&shaftRPM(speed,gear-1,v)<upAdj-margin)return gear-1;
 return gear;
}
// selector 'D' (automatic), 'M' (manual: consumes one pending shiftRequest step),
// 'R' (reverse: first gear reduction) or 'N'/'P' (decoupled).
export function planTransmission(s,v,spec,throttle,selector,dt,grade=0){
 const count=gearCount(v),current=clamp(Math.round(s.gear)||1,1,count);
 let gear=current,request=Math.round(s.shiftRequest||0);
 if(selector==='D')gear=selectGear(s,v,spec,throttle,grade);
 else if(selector==='R')gear=1;
 else if(selector==='M'&&count>1&&!(s.shiftTime>0)&&!(s.shiftCooldown>0)){
  // v4.2.0 H-pattern gate: a direct gate/gear target accepted by the clutch/evaluateShift logic.
  const target=Number.isFinite(s.manualTarget)?Math.round(s.manualTarget):null;
  if(target!=null){
   if(target>=1&&target<=count&&target!==current){
    // Over-rev protection: refuse a downshift that would exceed the redline.
    if(target>current||shaftRPM(Math.abs(s.speed),target,v)<=shiftCeiling(v,spec))gear=target;
   }
   request=0;
  }else if(request!==0){
   // v4.4.0: consume one queued paddle press per gate opening so a quick double-downshift both land later.
   const step=Math.sign(request);
   if(request>0){if(current<count)gear=current+1;request=Math.max(0,request-1);}
   else if(current>1){
    // Over-rev protection: refuse a downshift that would exceed the redline.
    if(shaftRPM(Math.abs(s.speed),current-1,v)<=shiftCeiling(v,spec)){gear=current-1;}
    request=Math.min(0,request+1);
   }else request=0;
   void step;
  }
 }
 const changed=gear!==s.gear,p=v.transmission||{};
 return {gear,shiftTime:changed?(p.shiftSeconds??.22):Math.max(0,s.shiftTime-dt),shiftCooldown:changed?(p.cooldown??.7):Math.max(0,(s.shiftCooldown||0)-dt),shiftRequest:selector==='M'?request:0,manualTarget:null};
}
// Torque converter: hydrodynamic torque multiplication and slip efficiency as a
// function of speed ratio (turbine/pump). Below the coupling point the stator
// multiplies pump torque; efficiency = speed ratio × torque ratio. Above it the
// converter acts as a fluid coupling (ratio 1) until the lock-up clutch closes.
export const CONVERTER=Object.freeze({couplingPoint:.88,stallRatio:1.85,shape:1.5});
export function converterCoupling(speedRatio,stallRatio=CONVERTER.stallRatio,couplingPoint=CONVERTER.couplingPoint,shape=CONVERTER.shape){
 const sr=clamp(speedRatio,0,1);
 if(sr>=couplingPoint)return {torqueRatio:1,efficiency:clamp(sr,0,1)};
 const torqueRatio=1+(stallRatio-1)*Math.pow(1-sr/couplingPoint,shape);
 return {torqueRatio,efficiency:clamp(sr*torqueRatio,0,1)};
}
// Approximate launch clutch / converter coupling. Lock factor ramps from 0 to 1.
export function couplingState(s,v,spec,throttle,selector,gear,dt,shiftTime=0){
 // Series hybrids and pure EVs use a directly coupled electric motor reduction: no
 // torque converter or launch clutch slip is modelled. Power-split (Prius) now has a
 // stepped gearbox and goes through the normal converter/clutch launch model.
 if(!(selector==='D'||selector==='M'||selector==='R')||(v.hybrid&&!v.parallel)||v.ev)return {lock:0,target:null,multiplier:1,efficiency:1,slipping:false};
 const idle=spec.idleRPM??800,shaft=shaftRPM(Math.abs(s.speed),gear,v),type=v.transmission?.kind||'converter';
 const stall=Math.min(spec.maxRPM,idle+throttle*((v.transmission?.stallRPM??(idle+Math.min(type==='converter'?1800:1250,spec.maxRPM*.29)))-idle));
 const lockTarget=shiftTime>0?0:clamp((shaft-(idle+50))/(v.realProfile?Math.max(type==='converter'?1150:650,stall-idle-50):(type==='converter'?1150:650)),0,1);
 const lock=(s.converterLock||0)+(lockTarget-(s.converterLock||0))*(1-Math.exp(-dt/(lockTarget>(s.converterLock||0)?.3:.12)));
 const target=Math.max(idle,shaft+(Math.max(shaft,stall)-shaft)*(1-lock));
 const slipRatio=clamp(shaft/Math.max(800,target),0,1);
 if(type!=='converter')return {lock,target,multiplier:1,efficiency:1,slipping:slipRatio<.99};
 const conv=converterCoupling(slipRatio);
 // The lock-up clutch carries torque without slip; while open the converter
 // multiplies pump torque and loses (1 - speed ratio × torque ratio) as heat.
 const multiplier=lock+(1-lock)*conv.torqueRatio;
 const efficiency=lock+(1-lock)*conv.efficiency;
 return {lock,target,multiplier,efficiency,speedRatio:slipRatio,slipping:lock<.999&&slipRatio<.99};
}
export function coupledRPM(s,v,spec,throttle,selector,gear=selector==='M'||selector==='R'?1:selectGear(s,v,spec,throttle)){
 if(!(selector==='D'||selector==='M'||selector==='R')||(v.hybrid&&!v.parallel)||v.ev)return null;
 return couplingState(s,v,spec,throttle,selector,gear,.01).target;
}
