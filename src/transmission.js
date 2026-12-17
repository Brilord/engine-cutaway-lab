// Transmission kinematics. All road velocities are in m/s.
import {clamp} from './physicsMath.js';
export const GEARS=Object.freeze([3.8,2.25,1.52,1.14,.86,.68]);
export const wheelRPM=(speed,v)=>Math.max(0,speed)*60/(2*Math.PI*v.radius);
export const gearRatio=(gear,v)=>v.hybrid?v.motorRatio:GEARS[clamp(gear,1,GEARS.length)-1]*v.finalDrive;
export const shaftRPM=(speed,gear,v)=>wheelRPM(speed,v)*gearRatio(gear,v);
export function selectGear(s,v,spec,throttle){
 if(v.hybrid||s.speed<.6)return 1;
 const gear=clamp(s.gear,1,GEARS.length);
 if(s.shiftTime>0||s.shiftCooldown>0)return gear;
 const cap=spec.maxRPM,up=cap*(.53+.34*throttle),down=cap*(.23+.18*throttle),rpm=shaftRPM(s.speed,gear,v);
 // Compare the proposed ratio too: no immediate inverse shift after a change.
 if(gear<GEARS.length&&rpm>=up&&shaftRPM(s.speed,gear+1,v)>down+cap*.035)return gear+1;
 if(gear>1&&rpm<down&&shaftRPM(s.speed,gear-1,v)<up-cap*.035)return gear-1;
 return gear;
}
export function planTransmission(s,v,spec,throttle,selector,dt){
 const gear=selector==='D'?selectGear(s,v,spec,throttle):s.gear;
 const changed=gear!==s.gear;
 return {gear,shiftTime:changed?.22:Math.max(0,s.shiftTime-dt),shiftCooldown:changed?.7:Math.max(0,(s.shiftCooldown||0)-dt)};
}
export function coupledRPM(s,v,spec,throttle,selector,gear=selectGear(s,v,spec,throttle)){
 if(selector!=='D'||v.hybrid)return null;
 const lock=shaftRPM(s.speed,gear,v);
 // Simplified converter stall speed. Launch RPM cannot collapse as the car gains speed.
 const stall=Math.min(spec.maxRPM,800+throttle*Math.min(1600,spec.maxRPM*.27));
 return Math.max(800,lock,stall);
}
