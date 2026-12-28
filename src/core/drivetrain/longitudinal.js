import {clamp,GRAVITY,AIR_DENSITY,airDensityRatio} from '../math/physicsMath.js';
export const kineticEnergy=(mass,speed)=>.5*mass*speed*speed;
// Optional fitted quadratic road-load term represents unmeasured high-speed
// tire/driveline losses in addition to published aerodynamic drag.
// Drag scales with ambient air density; the 25 °C reference leaves every
// calibrated coefficient unchanged.
export function resistance(speed,v,driveForce,ambientC=25){
 const speedAbs=Math.abs(speed),rho=airDensityRatio(ambientC),moving=speedAbs>0||Math.abs(driveForce)>0;
 if(v.roadLoad){
  // EPA target coastdown: lbf = A + B*mph + C*mph² at reference test weight.
  // Only the mass-sensitive constant term is adjusted for payload.
  const {a,b,c,referenceMass}=v.roadLoad,mph=speedAbs/.44704,lbf=4.448221615;
  return {rolling:moving?(a*v.mass/referenceMass+b*mph)*lbf:0,drag:c*mph*mph*lbf*rho};
 }
 return {rolling:moving?v.mass*GRAVITY*(v.crr+(v.highSpeedCrr||0)*(speedAbs/100)**2):0,drag:.5*AIR_DENSITY*rho*v.cdA*speedAbs*speedAbs};
}
// Exact constant-force stopping distance within one step; no reversal when braking
// to rest. A signed speed is allowed for reverse: from standstill, a force in the
// negative direction moves the vehicle backwards; while moving, an opposing force
// brings it to rest exactly at zero and holds it for the rest of the step.
export function integrateLongitudinal(speed,force,mass,dt){
 if(dt<=0)return {speed,distance:0,acceleration:0};
 const a=force/mass;let step=dt;
 if(speed>0&&a<0)step=Math.min(dt,speed/-a);
 else if(speed<0&&a>0)step=Math.min(dt,-speed/a);
 let next=speed+a*step;
 if(step<dt)next=0;
 return {speed:next,distance:(speed+next)*.5*step,acceleration:(next-speed)/dt};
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
