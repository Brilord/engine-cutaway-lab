// Transmission kinematics. All road velocities are in m/s.
import {clamp} from './physicsMath.js';
export const GEARS=Object.freeze([3.8,2.25,1.52,1.14,.86,.68]); // legacy fallback
export const gearCount=v=>v.hybrid?1:(v.gears||GEARS).length;
export const wheelRPM=(speed,v)=>Math.max(0,speed)*60/(2*Math.PI*v.radius);
export const gearRatio=(gear,v)=>{if(v.hybrid)return v.motorRatio;const i=clamp(Math.round(gear)||1,1,gearCount(v))-1;return (v.gears||GEARS)[i]*(v.transmission?.finalDrives?.[i]??v.finalDrive);};
export const shaftRPM=(speed,gear,v)=>wheelRPM(speed,v)*gearRatio(gear,v);
export const speedAtRPM=(rpm,gear,v)=>rpm/gearRatio(gear,v)*(2*Math.PI*v.radius)*.06;
export function shiftThresholds(v,spec,throttle){
 const p=v.transmission||{},t=clamp(throttle,0,1),cap=spec.maxRPM;
 return {up:cap*((p.upLow??.53)+((p.upHigh??.87)-(p.upLow??.53))*t),down:cap*((p.downLow??.23)+((p.downHigh??.41)-(p.downLow??.23))*t)};
}
export function selectGear(s,v,spec,throttle){
 const count=gearCount(v);
 if(count===1||s.speed<.6)return 1;
 const gear=clamp(Math.round(s.gear)||1,1,count);
 if(s.shiftTime>0||s.shiftCooldown>0)return gear;
 const cap=spec.maxRPM,{up,down}=shiftThresholds(v,spec,throttle),rpm=shaftRPM(s.speed,gear,v),margin=cap*.035;
 if(gear<count&&rpm>=up&&shaftRPM(s.speed,gear+1,v)>down+margin)return gear+1;
 if(gear>1&&rpm<down&&shaftRPM(s.speed,gear-1,v)<up-margin)return gear-1;
 return gear;
}
export function planTransmission(s,v,spec,throttle,selector,dt){
 const gear=selector==='D'?selectGear(s,v,spec,throttle):clamp(Math.round(s.gear)||1,1,gearCount(v));
 const changed=gear!==s.gear,p=v.transmission||{};
 return {gear,shiftTime:changed?(p.shiftSeconds??.22):Math.max(0,s.shiftTime-dt),shiftCooldown:changed?(p.cooldown??.7):Math.max(0,(s.shiftCooldown||0)-dt)};
}
// Approximate launch clutch / converter coupling. Lock factor ramps from 0 to 1.
export function couplingState(s,v,spec,throttle,selector,gear,dt,shiftTime=0){
 if(selector!=='D'||v.hybrid)return {lock:0,target:null,multiplier:1};
 const idle=spec.idleRPM??800,shaft=shaftRPM(s.speed,gear,v),type=v.transmission?.kind||'converter';
 if(type==='ecvt')return {lock:0,target:800+throttle*(spec.maxRPM-800)*clamp(.5+s.speed/20,0,1),multiplier:1};
 const stall=Math.min(spec.maxRPM,idle+throttle*((v.transmission?.stallRPM??(idle+Math.min(type==='converter'?1800:1250,spec.maxRPM*.29)))-idle));
 const lockTarget=shiftTime>0?0:clamp((shaft-(idle+50))/(v.realProfile?Math.max(type==='converter'?1150:650,stall-idle-50):(type==='converter'?1150:650)),0,1);
 const lock=(s.converterLock||0)+(lockTarget-(s.converterLock||0))*(1-Math.exp(-dt/(lockTarget>(s.converterLock||0)?.3:.12)));
 const target=Math.max(idle,shaft+(Math.max(shaft,stall)-shaft)*(1-lock));
 const slipRatio=clamp(shaft/Math.max(800,target),0,1);
 const multiplier=type==='converter'?1+(1-lock)*.65*(1-slipRatio):1;
 return {lock,target,multiplier};
}
export function coupledRPM(s,v,spec,throttle,selector,gear=selectGear(s,v,spec,throttle)){
 if(selector!=='D'||v.hybrid)return null;
 return couplingState(s,v,spec,throttle,selector,gear,.01).target;
}
