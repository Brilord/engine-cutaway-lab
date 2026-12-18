import {clamp,GRAVITY} from './physicsMath.js';
// Illustrative dry/wet/low-grip surfaces, not measured tire curves.
export const SURFACES=Object.freeze({dry:.95,wet:.55,gravel:.38,ice:.14});
export function roadConditions(v,tune={}){
 const layout=v.transmission.bench?'AWD':v.realProfile?v.layout:['FWD','RWD','AWD'].includes(tune.driveLayout)?tune.driveLayout:v.layout;
 const mu=v.transmission.bench?SURFACES.dry:(SURFACES[tune.roadSurface]??SURFACES.dry)*(v.mu?v.mu/SURFACES.dry:1);
 const grade=v.transmission.bench?0:clamp(Number(tune.roadGrade)||0,-15,15)/100;
 const angle=Math.atan(grade);
 return {mu,layout,grade,normal:v.mass*GRAVITY*Math.cos(angle),gradeForce:v.mass*GRAVITY*Math.sin(angle)};
}
export function tractionCapacity(v,road,acceleration){
 const transfer=clamp(v.mass*acceleration*v.cgHeight/v.wheelbase,-road.normal*.22,road.normal*.22);
 const front=clamp(road.normal*v.frontWeight-transfer,0,road.normal);
 const driven=road.layout==='FWD'?front:road.layout==='RWD'?road.normal-front:road.normal;
 return Math.max(0,road.mu*driven);
}
export function brakeFade(temp){
 // Generic friction brake fade curve; mechanical work still becomes heat.
 return clamp(1-Math.max(0,temp-320)/650,.35,1);
}
export function tractiveForce(requested,capacity,control=true){
 const demand=Math.max(0,requested),limit=Math.max(0,capacity);
 const overload=demand>0?clamp((demand-limit)/demand,0,1):0;
 // Slip proxy, not a separately integrated wheel angular velocity.
 // Traction control maintains peak grip; unregulated spin loses some contact force.
 return {force:Math.min(demand,limit)*(control?1:1-.22*overload),slip:overload*(control?.15:1),tractionLimited:demand>limit+1};
}
