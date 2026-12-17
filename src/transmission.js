// Transmission kinematics. All road velocities are in m/s.
import {clamp} from './physicsMath.js';
export const GEARS=Object.freeze([3.8,2.25,1.52,1.14,.86,.68]); // legacy fallback
export const gearCount=v=>v.hybrid?1:(v.gears||GEARS).length;
export const wheelRPM=(speed,v)=>Math.max(0,speed)*60/(2*Math.PI*v.radius);
export const gearRatio=(gear,v)=>v.hybrid?v.motorRatio:(v.gears||GEARS)[clamp(Math.round(gear)||1,1,gearCount(v))-1]*v.finalDrive;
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
export function coupledRPM(s,v,spec,throttle,selector,gear=selectGear(s,v,spec,throttle)){
 if(selector!=='D'||v.hybrid)return null;
 const lock=shaftRPM(s.speed,gear,v);
 const stall=Math.min(spec.maxRPM,800+throttle*Math.min(1600,spec.maxRPM*.27));
 return Math.max(800,lock,stall);
}
