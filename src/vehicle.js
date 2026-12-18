// Vehicle model composes transmission, tire forces and longitudinal mechanics.
import {transmissionProfile} from './transmissionPresets.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
import {clamp,GRAVITY,rpmToOmega} from './physicsMath.js';
import {GEARS,wheelRPM,gearRatio,shaftRPM,selectGear,planTransmission,coupledRPM,couplingState} from './transmission.js';
import {resistance,integrateLongitudinal,powerLimitedForce,brakeThermal} from './longitudinal.js';
import {roadConditions,tractionCapacity,brakeFade,tractiveForce} from './traction.js';
export {GEARS,wheelRPM,shaftRPM,selectGear,coupledRPM};
export const REGEN_EFF=.82;
export const initialVehicle=()=>({speed:0,gear:1,shiftTime:0,shiftCooldown:0,distance:0,acceleration:0,brakeTemp:25,brakeEnergy:0,wheelRPM:0,driveForce:0,brakeForce:0,wheelKW:0,shaftRPM:0,converterSlip:0,converterLock:0,transmissionTemp:25,tractionLimited:false,slip:0,gripForce:0,regenKW:0,regenForce:0,regenEnergy:0,gradeForce:0,elapsed:0,zeroTo100:null});
export function vehicleSpec(spec,hybrid=false){
 const heavy=spec.liters>8,moto=spec.liters<.5||['single','i2','two250'].includes(spec.id);
 const mass=spec.liters<.5?260:heavy?clamp(spec.liters*850,7000,26000):clamp(1050+spec.liters*170,1100,2600),radius=heavy?.52:.32;
 const p=hybrid?(spec.hybridProfile||DEFAULT_HYBRID):null,transmission=transmissionProfile(spec,p?.radius??radius,p);
 const layout=moto||heavy||['v8c','v8f','v10','v12','i6','boxer6','rotary'].includes(spec.id)?'RWD':spec.id==='w16'?'AWD':'FWD';
 return {mass:p?.mass??mass,radius:p?.radius??radius,finalDrive:transmission.finalDrive,gears:transmission.ratios,transmission,hybrid,motorRatio:p?.motorRatio??8.5,motorMaxRPM:p?.motorMaxRPM??10500,motorNm:p?.motorNm??210,cdA:p?.cdA??(heavy?4.8:spec.liters<.5?.48:.67),crr:.012,efficiency:.88,layout,wheelbase:heavy?4.8:moto?1.45:2.7,cgHeight:heavy?1.15:moto?.58:.53,frontWeight:layout==='FWD'?.60:.49};
}
export function advanceVehicle(s,c,dt){
 dt=clamp(dt,0,.1);
 const {spec,power,output,selector}=c,v=vehicleSpec(spec,c.hybrid),brake=clamp(c.brake||0,0,1),throttle=brake>.02?0:clamp(c.throttle||0,0,1),tune=c.tune||{};
 const tx=c.transmission||planTransmission(s,v,spec,throttle,selector,dt),ratio=gearRatio(tx.gear,v),shaft=shaftRPM(s.speed,tx.gear,v);
 const coupling=c.coupling||couplingState(s,v,spec,throttle,selector,tx.gear,dt,tx.shiftTime);
 const cap=c.revCeiling??spec.maxRPM,canDrive=selector==='D'&&c.ignition&&throttle>0&&(v.hybrid?power.motorKW>0:power.combustion);
 const torque=v.hybrid?(power.motorTorque??Math.min(v.motorNm,(power.motorKW||0)*1000/Math.max(45,rpmToOmega(shaft)))):Math.max(0,output.torque);
 const limiter=v.hybrid?clamp((v.motorMaxRPM-shaft)/500,0,1):clamp((cap-shaft)/Math.max(80,cap*.035),0,1);
 const speedRatio=clamp(shaft/Math.max(800,power.rpm||800),0,1);
 const multiplier=v.transmission.kind==='converter'?1+(1-coupling.lock)*.65*(1-speedRatio):1;
 const transfer=tx.shiftTime>0?.22:1,raw=canDrive?torque*ratio*v.efficiency*transfer*limiter*multiplier/v.radius:0;
 const available=Math.max(0,v.hybrid?power.motorKW:output.kw)*1000*v.efficiency;
 const budget=v.hybrid?Math.max(available,(power.motorAvailableKW||0)*1000*v.efficiency):available;
 const road=roadConditions(v,tune),grip=tractionCapacity(v,road,s.acceleration||0);
 const powerBound=powerLimitedForce(raw,budget,s.speed,v.mass,dt);
 const tractive=tractiveForce(powerBound,grip,tune.tractionControl!==false);
 const driveForce=tractive.force;
 const {rolling,drag}=resistance(s.speed,v,driveForce+Math.max(0,-road.gradeForce));
 const engineBrake=selector==='D'&&!v.hybrid&&throttle===0&&s.speed>1&&(power.phase==='running'||power.combustion)&&shaft>1050?Math.min(grip,v.mass*.45,spec.liters*8*ratio/v.radius)*coupling.lock:0;
 const requestedBrake=Math.max(brake,selector==='P'?1:0)*v.mass*8.2;
 // Total tire braking capacity includes engine braking. A parked vehicle holds against grade.
 const totalBrake=Math.min(Math.max(0,road.mu*road.normal-engineBrake),requestedBrake);
 let regenForce=0;
 if(v.hybrid&&selector==='D'&&c.ignition&&tune.regen!==false&&s.speed>.5&&brake>0){
  const hp=spec.hybridProfile||DEFAULT_HYBRID;
  const headroom=dt>0?Math.min(hp.chargeKW,Math.max(0,100-(c.previousSOC??power.soc))*hp.batteryKWh*.01*3600/dt):0;
  const regenBudget=Math.min(headroom/REGEN_EFF,hp.motorKW*.65)*1000;
  const maxSpeed=s.speed+Math.max(0,-road.gradeForce/v.mass)*dt;
  regenForce=Math.min(totalBrake,grip,hp.motorNm*.65*ratio/v.radius,regenBudget/Math.max(.5,maxSpeed))*clamp((s.speed-.5)/2,0,1);
 }
 const friction=Math.max(0,totalBrake-regenForce)*brakeFade(s.brakeTemp);
 const brakeForce=s.speed>0?friction+regenForce:Math.min(friction,Math.max(0,driveForce-road.gradeForce));
 const k=integrateLongitudinal(s.speed,driveForce-rolling-drag-engineBrake-brakeForce-road.gradeForce,v.mass,dt);
 const regenKW=dt>0?regenForce*k.distance/dt/1000*REGEN_EFF:0;
 const thermal=brakeThermal(s,Math.max(0,brakeForce-regenForce),k.distance,v,dt);
 const nextShaft=shaftRPM(k.speed,tx.gear,v),converterSlip=!v.hybrid&&selector==='D'?Math.max(0,(power.rpm||0)-nextShaft):0;
 // Approximate clutch/converter slip dissipation; never count more than engine input power.
 const wheelKW=dt>0?driveForce*k.distance/dt/1000:0;
 const slipHeat=canDrive&&!v.hybrid?Math.max(0,Math.min(output.kw-wheelKW,torque*rpmToOmega(converterSlip)/1000*(1-coupling.lock))):0;
 const transmissionTemp=clamp(25+((s.transmissionTemp||25)-25)*Math.exp(-dt*.025)+slipHeat*dt/Math.max(12,v.mass*.025),25,250);
 const launching=s.speed===0&&k.speed>0;
 const elapsed=launching?dt:(s.elapsed||0)+(s.speed>0||k.speed>0?dt:0);
 const zeroTo100=(launching?null:s.zeroTo100)??(s.speed<100/3.6&&k.speed>=100/3.6?elapsed-dt+dt*(100/3.6-s.speed)/(k.speed-s.speed):null);
 return {...tx,speed:k.speed,distance:s.distance+k.distance,acceleration:k.acceleration,...thermal,wheelRPM:wheelRPM(k.speed,v),driveForce,brakeForce,wheelKW,shaftRPM:nextShaft,converterSlip,converterLock:coupling.lock,transmissionTemp,tractionLimited:tractive.tractionLimited,slip:tractive.slip,gripForce:grip,regenKW,regenForce,regenEnergy:(s.regenEnergy||0)+regenKW*dt/3600,gradeForce:road.gradeForce,elapsed,zeroTo100};
}
export const speedKmh=s=>s.speed*3.6;
