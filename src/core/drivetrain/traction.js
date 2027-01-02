import {clamp,GRAVITY} from '../math/physicsMath.js';
import {ellipseCapacity} from './track.js';
// Illustrative dry/wet/low-grip surfaces, not measured tire curves.
export const SURFACES=Object.freeze({dry:.95,wet:.55,gravel:.38,ice:.14,lowgrip:.32});
export function roadConditions(v,tune={},track=null){
 const layout=v.transmission.bench?'AWD':v.realProfile?v.layout:['FWD','RWD','AWD'].includes(tune.driveLayout)?tune.driveLayout:v.layout;
 const mu=v.transmission.bench?SURFACES.dry:(SURFACES[tune.roadSurface]??SURFACES.dry)*(v.mu?v.mu/SURFACES.dry:1);
 // v4.3.0: a selected track supplies its own distance-based elevation grade; the manual
 // grade slider remains the grade on the flat strip (or when no track is selected).
 const gradeSrc=track?track.grade:(Number(tune.roadGrade)||0);
 const grade=v.transmission.bench?0:clamp(Number(gradeSrc)||0,-15,15)/100;
 const angle=Math.atan(grade);
 return {mu,layout,grade,normal:v.mass*GRAVITY*Math.cos(angle),gradeForce:v.mass*GRAVITY*Math.sin(angle)};
}
// Longitudinal traction capacity after weight transfer under acceleration and, on a
// cornering track, the friction-ellipse share consumed by lateral grip demand.
export function tractionCapacity(v,road,acceleration,lateralAccel=0){
 const transfer=clamp(v.mass*acceleration*v.cgHeight/v.wheelbase,-road.normal*.22,road.normal*.22);
 const front=clamp(road.normal*v.frontWeight-transfer,0,road.normal);
 const driven=road.layout==='FWD'?front:road.layout==='RWD'?road.normal-front:road.normal;
 const total=Math.max(0,road.mu*driven);
 const lat=Math.max(0,lateralAccel);
 if(lat<=1e-9)return total;
 const lateralForce=v.mass*lat;
 if(lateralForce>=total)return total*.05; // sliding: almost no longitudinal grip left
 return ellipseCapacity(total,lateralForce);
}
export function brakeFade(temp){
 // Generic friction brake fade curve; mechanical work still becomes heat.
 return clamp(1-Math.max(0,temp-320)/650,.35,1);
}
// Thermal fade hysteresis: fade develops quickly once the discs pass the engage
// temperature, but only recovers after they cool below a lower release
// temperature, and then slowly (conductive heat soak). Between the thresholds the
// current fade state is held.
export const FADE={engageC:320,releaseC:250,heatTau:5,coolTau:30,max:.65};
export function advanceBrakeFade(current,temp,fadeTarget,dt){
 const cur=clamp(current,0,FADE.max),target=clamp(fadeTarget,0,FADE.max),h=Math.max(0,dt);
 if(h<=0)return cur;
 if(target>cur)return cur+(target-cur)*(1-Math.exp(-h/FADE.heatTau));
 if(temp>FADE.releaseC)return cur; // still hot: hysteresis hold
 return cur+(target-cur)*(1-Math.exp(-h/FADE.coolTau));
}
export function tractiveForce(requested,capacity,control=true){
 const demand=Math.max(0,requested),limit=Math.max(0,capacity);
 const overload=demand>0?clamp((demand-limit)/demand,0,1):0;
 // Slip proxy, not a separately integrated wheel angular velocity.
 // Traction control maintains peak grip; unregulated spin loses some contact force.
 return {force:Math.min(demand,limit)*(control?1:1-.22*overload),slip:overload*(control?.15:1),tractionLimited:demand>limit+1};
}
// Service-brake ABS proxy. When the requested brake force exceeds the tire grip
// limit the wheel would lock. With ABS the modulator keeps the tire near its peak
// slip (small force loss, slip index ~0.12-0.32); without ABS the wheel slides
// with a lower dynamic friction coefficient and the slip index rises toward 1.
export const ABS={slipBase:.12,slipRange:.2,absLoss:.04,lockedLoss:.22};
export function absBrakeForce(requested,capacity,abs=true){
 const demand=Math.max(0,requested),limit=Math.max(0,capacity);
 if(demand<=limit+1e-9)return {force:demand,slip:limit>0?clamp(demand/limit*ABS.slipBase,0,ABS.slipBase):0,locked:false,active:false};
 const excess=clamp((demand-limit)/Math.max(1,demand),0,1);
 if(abs)return {force:limit*(1-ABS.absLoss*excess),slip:clamp(ABS.slipBase+ABS.slipRange*excess,ABS.slipBase,.32),locked:false,active:true};
 return {force:limit*(1-ABS.lockedLoss*excess),slip:clamp(.35+.65*excess,.35,1),locked:true,active:false};
}
