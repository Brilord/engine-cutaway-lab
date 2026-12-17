// Starter, idle governor, crank inertia and converter speed response.
import {clamp,rpmToOmega,omegaToRPM} from './physicsMath.js';
export const IDLE_RPM=800;
export function acceleratorTarget(throttle,ceiling,hybrid=false,maxRPM=hybrid?6500:9000){
 const cap=clamp(ceiling,IDLE_RPM,maxRPM);
 return IDLE_RPM+(cap-IDLE_RPM)*Math.pow(clamp(throttle,0,1),1.35);
}
export function engineMotion(s,c,dt,wantsEngine,canCrank,targetRPM){
 let phase=s.phase,rpm=s.rpm;
 if(s.phase==='stalled'&&c.ignition)return {rpm:0,phase:'stalled'};
 if(!wantsEngine||!canCrank){rpm=Math.max(0,rpm-1800*dt);return {rpm,phase:rpm>0?'stopping':c.ignition?'standby':'off'};}
 if(rpm<650)return {rpm:Math.min(650,rpm+1250*dt),phase:'cranking'};
 phase='running';
 if(Number.isFinite(c.driveRPM)&&!c.hybrid){
  // Quasi-static torque converter / locked shaft target, with bounded speed response.
  const target=clamp(c.driveRPM,IDLE_RPM,(c.maxRPM||9000)*1.10);
  rpm+=clamp((target-rpm)*(1-Math.exp(-dt/.12)),-6500*dt,5500*dt);
 }else if(c.dynamics&&!c.hybrid){
  const d=c.dynamics,governor=clamp((targetRPM-rpm)/Math.max(100,targetRPM*.055),0,1);
  const drive=Math.max(0,d.torque)*governor,drag=Math.max(0,d.friction)+Math.max(0,d.brake);
  rpm=clamp(omegaToRPM(rpmToOmega(rpm)+(drive-drag)*dt/Math.max(.035,d.inertia)),0,c.maxRPM||9000);
  if(rpm<420)return {rpm:0,phase:'stalled'};
 }else rpm+=clamp(targetRPM-rpm,-2200*dt,2600*dt);
 return {rpm,phase};
}
