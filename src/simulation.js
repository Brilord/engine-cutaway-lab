import {initialPower,advancePower,acceleratorTarget} from './power.js';
import {getSpec,emptyMeter,consumption,integrateMeter} from './consumption.js';
import {initialTurbo,advanceTurbo} from './turbo.js';
import {initialBench,tunedOutput,dynamics,advanceBench} from './bench.js';
import {initialVehicle,vehicleSpec,advanceVehicle,governorFactor} from './vehicle.js';
import {planTransmission,couplingState,shaftRPM} from './transmission.js';
import {hybridPower} from './hybrid.js';
import {clamp,rpmToOmega} from './physicsMath.js';

export const zeroOutput=()=>({kw:0,hp:0,torque:0,availableKW:0});
export function initialSimulation(engine){const power=initialPower();return {power,turbo:initialTurbo(),bench:initialBench(),output:zeroOutput(),meter:emptyMeter(),rates:consumption(engine,power,0),vehicle:initialVehicle()};}
function fuelRates(c,p,turbo,throttle){return consumption(c.engine,p,throttle,c.engine.twoStroke?.02:.001,turbo.boost*(c.tune.intercooler?1:.88),c.tune);}
function estimateOutput(c,p,turbo,throttle,spec,bench){const rates=fuelRates(c,p,turbo,throttle);return tunedOutput(c.engine,p,rates,throttle,spec,c.tune,bench,c.turboType);}
function stepOnce(s,c,dt){
 const spec=getSpec(c.engine),v=vehicleSpec(spec,c.engine.hybrid,c.tune?.payloadKg,c.tune?.aeroMode),selector=v.transmission.bench?'N':c.selector||'N';
 const pedal=c.brake>.02?0:clamp(c.throttle||0,0,1),revCeiling=clamp(c.targetRPM||spec.maxRPM,spec.idleRPM,spec.maxRPM);
 const throttle=selector==='D'?pedal*governorFactor(s.vehicle.speed,v):pedal;
 const shiftSpec={...spec,maxRPM:revCeiling};
 const tx=planTransmission(s.vehicle,v,shiftSpec,pedal,selector,dt);
 const coupling=couplingState(s.vehicle,v,shiftSpec,throttle,selector,tx.gear,dt,tx.shiftTime);
 const driveRPM=coupling.target;
 const shaft=shaftRPM(s.vehicle.speed,tx.gear,v);
 const hp=spec.hybridProfile;
 const hybridLoad=selector==='D'?throttle:Math.max(c.load||0,throttle);
 const motorDemand=c.engine.hybrid&&selector==='D'?Math.min(hp.motorKW*throttle,hp.motorNm*throttle*Math.max(45,rpmToOmega(shaft))/1000):undefined;
 const fuelCut=!c.engine.hybrid&&(selector==='D'&&(!v.powerSplit&&(shaft>revCeiling||throttle===0&&shaft>spec.idleRPM+450))||selector!=='D'&&throttle===0&&s.power.rpm>spec.idleRPM+550);
 const preview={...s.power,rpm:Math.max(Math.min(650,spec.idleRPM),s.power.rpm),combustion:true,fuelCut:false};
 const available=estimateOutput(c,preview,s.turbo,throttle,spec,s.bench);
 const d=dynamics(spec,available,s.bench,{...c.tune,brake:selector==='D'?0:c.tune.brake});
 const command={ignition:c.ignition&&!s.bench.thermal?.shutdown,hybrid:c.engine.hybrid,hybridProfile:hp,targetRPM:revCeiling,maxRPM:spec.maxRPM,idleRPM:spec.idleRPM,mode:c.mode,load:c.load,hybridLoad,managedHybrid:true,throttle,driveRPM,dynamics:d,fuelCut,motorDemand,motorShaftRPM:c.engine.hybrid&&selector==='D'?shaft:undefined};
 let power=advancePower(s.power,command,dt);
 const turbo=advanceTurbo(s.turbo,power,throttle,spec,c.turboType,c.boostLimit,dt);
 // Neutral free-rev fueling follows the governor, rather than reporting full load at the setpoint.
 const target=acceleratorTarget(throttle,revCeiling,false,spec.maxRPM,spec.idleRPM);
 const fueling=selector!=='D'&&!c.engine.hybrid?throttle*clamp((target-power.rpm)/Math.max(100,target*.055),0,1):throttle;
 let rates=fuelRates(c,power,turbo,fueling),output=tunedOutput(c.engine,power,rates,fueling,spec,c.tune,s.bench,c.turboType);
 if(c.engine.hybrid){
  const motorLimit=selector==='D'?Math.min(motorDemand??0,hp.motorKW):undefined;
  const electric=hybridPower(s.power,{...command,generatorLimit:output.availableKW,motorDemand:motorLimit},power,hybridLoad,dt,power.wantsEngine);
  power={...power,...electric,motorTorque:selector==='D'?Math.min(hp.motorNm*throttle,electric.motorAvailableKW*1000/Math.max(45,rpmToOmega(shaft))):0};
 }
 const vehicle=advanceVehicle(s.vehicle,{spec,power,output,selector,ignition:command.ignition,hybrid:c.engine.hybrid,throttle,brake:c.brake,transmission:tx,coupling,tune:c.tune,previousSOC:s.power.soc,revCeiling,speedGoverned:true},dt);
 if(c.engine.hybrid){
  const actualMotorKW=selector==='D'?vehicle.wheelKW/v.efficiency:undefined;
  const electric=hybridPower(s.power,{...command,generatorLimit:output.availableKW,actualMotorKW,regenKW:vehicle.regenKW,motorShaftRPM:selector==='D'?vehicle.shaftRPM:undefined},power,hybridLoad,dt,power.wantsEngine);
  power={...power,...electric};output=tunedOutput(c.engine,power,rates,fueling,spec,c.tune,s.bench,c.turboType);
 }
 const bench=advanceBench(s.bench,power,rates,output,spec,{...c.tune,roadSpeed:vehicle.speed,brake:selector==='D'?0:c.tune.brake},dt);
 return {power,turbo,rates,output,bench,vehicle,meter:integrateMeter(s.meter,rates,dt)};
}
// Integrate with a bounded 10 ms step, independent of UI or display refresh.
export function stepSimulation(s,c,dt){
 if(c.paused||!Number.isFinite(dt)||dt<=0)return s;
 let remaining=Math.min(dt,.25);
 while(remaining>1e-9){const h=Math.min(.01,remaining);s=stepOnce(s,c,h);remaining-=h;}
 return s;
}
