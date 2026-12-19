import {clamp,GRAVITY,AIR_DENSITY} from './physicsMath.js';
export const kineticEnergy=(mass,speed)=>.5*mass*speed*speed;
// Optional fitted quadratic road-load term represents unmeasured high-speed
// tire/driveline losses in addition to published aerodynamic drag.
export function resistance(speed,v,driveForce){
 if(v.roadLoad){
  // EPA target coastdown: lbf = A + B*mph + C*mph² at reference test weight.
  // Only the mass-sensitive constant term is adjusted for payload.
  const {a,b,c,referenceMass}=v.roadLoad,mph=speed/.44704,lbf=4.448221615;
  return {rolling:speed>0||driveForce>0?(a*v.mass/referenceMass+b*mph)*lbf:0,drag:c*mph*mph*lbf};
 }
 return {rolling:speed>0||driveForce>0?v.mass*GRAVITY*(v.crr+(v.highSpeedCrr||0)*(speed/100)**2):0,drag:.5*AIR_DENSITY*v.cdA*speed*speed};
}
// Exact constant-force stopping distance within one step; no reverse motion or phantom heat at rest.
export function integrateLongitudinal(speed,force,mass,dt){
 if(dt<=0)return {speed,distance:0,acceleration:0};
 const a=force/mass,stop=a<0?Math.min(dt,speed/-a):dt,next=Math.max(0,speed+a*stop);
 return {speed:next,distance:(speed+next)*.5*stop,acceleration:(next-speed)/dt};
}
export function powerLimitedForce(raw,watts,speed,mass,dt){
 if(raw<=0||watts<=0)return 0;
 // Bound tractive work by available shaft energy even during a launch from zero.
 // F*(v*dt + F*dt²/(2m)) <= P*dt. Conservative: ignores opposing forces.
 const limit=2*watts/(Math.sqrt(speed*speed+2*dt*watts/mass)+speed);
 return Math.max(0,Math.min(raw,limit));
}
export function brakeThermal(s,force,distance,v,dt){
 const work=force*distance,capacity=Math.max(8000,v.mass*22);
 return {brakeTemp:clamp(25+(s.brakeTemp-25)*Math.exp(-.035*dt)+work/capacity,25,850),brakeEnergy:(s.brakeEnergy||0)+work};
}
