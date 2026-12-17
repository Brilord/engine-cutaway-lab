// Vehicle model composes transmission kinematics and longitudinal mechanics.
import {transmissionProfile} from './transmissionPresets.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
import {clamp,GRAVITY,rpmToOmega} from './physicsMath.js';
import {GEARS,wheelRPM,gearRatio,shaftRPM,selectGear,planTransmission,coupledRPM} from './transmission.js';
import {resistance,integrateLongitudinal,powerLimitedForce,brakeThermal} from './longitudinal.js';
export {GEARS,wheelRPM,shaftRPM,selectGear,coupledRPM};
export const initialVehicle=()=>({speed:0,gear:1,shiftTime:0,shiftCooldown:0,distance:0,acceleration:0,brakeTemp:25,brakeEnergy:0,wheelRPM:0,driveForce:0,brakeForce:0,wheelKW:0,shaftRPM:0,converterSlip:0});
export function vehicleSpec(spec,hybrid=false){
 // Generic light motorcycle / passenger car / heavy vehicle equivalents, not OEM data.
 const heavy=spec.liters>8,mass=spec.liters<.5?260:heavy?clamp(spec.liters*850,7000,26000):clamp(1050+spec.liters*170,1100,2600),radius=heavy?.52:.32;
 const p=hybrid?(spec.hybridProfile||DEFAULT_HYBRID):null;
 const transmission=transmissionProfile(spec,p?.radius??radius,p);
 return {mass:p?.mass??mass,radius:p?.radius??radius,finalDrive:transmission.finalDrive,gears:transmission.ratios,transmission,hybrid,motorRatio:p?.motorRatio??8.5,motorMaxRPM:p?.motorMaxRPM??10500,motorNm:p?.motorNm??210,cdA:p?.cdA??(heavy?4.8:spec.liters<.5?.48:.67),crr:.012,efficiency:.88};
}
export function advanceVehicle(s,c,dt){
 dt=clamp(dt,0,.1);
 const {spec,power,output,selector}=c,v=vehicleSpec(spec,c.hybrid),brake=clamp(c.brake||0,0,1),throttle=brake>.02?0:clamp(c.throttle||0,0,1);
 const tx=c.transmission||planTransmission(s,v,spec,throttle,selector,dt),ratio=gearRatio(tx.gear,v),shaft=shaftRPM(s.speed,tx.gear,v);
 const cap=c.revCeiling??spec.maxRPM,canDrive=selector==='D'&&c.ignition&&throttle>0&&(v.hybrid?power.motorKW>0:power.combustion);
 // Engine output already includes throttle. Never multiply it by pedal position a second time.
 const torque=v.hybrid?(power.motorTorque??Math.min(v.motorNm,(power.motorKW||0)*1000/Math.max(45,rpmToOmega(shaft)))):Math.max(0,output.torque);
 const limiter=v.hybrid?clamp((v.motorMaxRPM-shaft)/500,0,1):clamp((cap-shaft)/Math.max(80,cap*.035),0,1);
 const transfer=tx.shiftTime>0?.22:1;
 const raw=canDrive?torque*ratio*v.efficiency*transfer*limiter/v.radius:0;
 const available=Math.max(0,v.hybrid?power.motorKW:output.kw)*1000*v.efficiency;
 // A motor at rest may produce torque with zero shaft power; bound by requested motor power.
 const budget=v.hybrid?Math.max(available,(power.motorAvailableKW||0)*1000*v.efficiency):available;
 const driveForce=powerLimitedForce(Math.min(v.mass*GRAVITY*.75,raw),budget,s.speed,v.mass,dt);
 const {rolling,drag}=resistance(s.speed,v,driveForce);
 const engineBrake=selector==='D'&&!v.hybrid&&throttle===0&&s.speed>1&&(power.phase==='running'||power.combustion)&&shaft>1050?Math.min(v.mass*.45,spec.liters*8*ratio/v.radius):0;
 const requestedBrake=Math.max(brake,selector==='P'?1:0)*v.mass*8.2;
 const brakeForce=s.speed>0?requestedBrake:Math.min(requestedBrake,driveForce);
 const k=integrateLongitudinal(s.speed,driveForce-rolling-drag-engineBrake-brakeForce,v.mass,dt);
 const thermal=brakeThermal(s,brakeForce,k.distance,v,dt);
 const nextShaft=shaftRPM(k.speed,tx.gear,v);
 return {...tx,speed:k.speed,distance:s.distance+k.distance,acceleration:k.acceleration,...thermal,wheelRPM:wheelRPM(k.speed,v),driveForce,brakeForce,wheelKW:dt>0?driveForce*k.distance/dt/1000:0,shaftRPM:nextShaft,converterSlip:!v.hybrid&&selector==='D'?Math.max(0,(power.rpm||0)-nextShaft):0};
}
export const speedKmh=s=>s.speed*3.6;
