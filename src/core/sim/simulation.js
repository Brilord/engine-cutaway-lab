import {initialPower,advancePower,acceleratorTarget} from '../drivetrain/power.js';
import {getSpec,emptyMeter,consumption,integrateMeter} from './consumption.js';
import {initialFuel,stepFuel,fuelStarved} from './fuelSystem.js';
import {initialTurbo,advanceTurbo,TURBO_TYPES} from '../engine/turbo.js';
import {initialBench,tunedOutput,dynamics,advanceBench,shaftLimitedOutput} from './bench.js';
import {initialVehicle,vehicleSpec,advanceVehicle,governorFactor,PS_SOC} from '../drivetrain/vehicle.js';
import {planTransmission,couplingState,shaftRPM,isDriving} from '../drivetrain/transmission.js';
import {hybridPower,hybridMotorAvailableKW} from '../drivetrain/hybrid.js';
import {evMotorAvailableKW,evPower} from '../drivetrain/ev.js';
import {clamp,rpmToOmega} from '../math/physicsMath.js';
import {sanitizeFaults,boostLeakFactor,misfireEffect,limpScale} from '../engine/faults.js';
import {boostTarget,boostSpoolScale,camProfile,idleRpmScale} from '../engine/tuning.js';

export const zeroOutput=()=>({kw:0,hp:0,torque:0,availableKW:0});
export function initialSimulation(engine){const power=initialPower();if(engine.ev)power.soc=90;return {power,turbo:initialTurbo(),bench:initialBench(),output:zeroOutput(),meter:emptyMeter(),rates:consumption(engine,power,0),vehicle:initialVehicle(),fuel:initialFuel(engine)};}
function fuelRates(c,p,turbo,throttle){return consumption(c.engine,p,throttle,c.engine.twoStroke?.02:.001,turbo.boost*(c.tune.intercooler?1:.88),c.tune);}
function estimateOutput(c,p,turbo,throttle,spec,bench){const rates=fuelRates(c,p,turbo,throttle);return tunedOutput(c.engine,p,rates,throttle,spec,c.tune,bench,c.turboType);}
// v3.6 fault & diagnostics: scale an output record by a torque multiplier. A factor of 1 returns the record untouched.
function scaleOutput(o,scale){if(!(scale<1))return o;const kw=Math.max(0,(o.kw||0)*scale),availableKW=Math.max(0,(o.availableKW||0)*scale);return {...o,kw,hp:kw/.745699872,torque:Math.max(0,(o.torque||0)*scale),availableKW};}
function faultMultiply(s,faults,spec){const m=misfireEffect(faults.misfire,s.meter.seconds,!!s.power.combustion),l=limpScale(faults.overheat,s.bench?.coolant,s.bench?.thermal?.blockTemp,spec.coolingType);return {scale:clamp(m.torqueScale*l.scale,.02,1),misfire:m,limp:l};}
function stepOnce(s,c,dt){
 const spec=getSpec(c.engine),v=vehicleSpec(spec,c.engine.hybrid,c.tune?.payloadKg,c.tune?.aeroMode),selector=v.transmission.bench?'N':c.selector||'N';
 // v4.1.0 fuel tank: a dry tank starves the engine exactly like an empty fuel system (no combustion).
 const fuel=s.fuel||initialFuel(c.engine),starved=fuelStarved(fuel);
 const driving=isDriving(selector),hybrid=!!c.engine.hybrid,ev=!!c.engine.ev;
 const pedal=c.brake>.02?0:clamp(c.throttle||0,0,1),revCeiling=clamp(c.targetRPM||spec.maxRPM,spec.idleRPM,spec.maxRPM);
 const throttle=driving?pedal*governorFactor(s.vehicle.speed,v):pedal;
 // v3.10 power-split (Prius) auto charge: while the SOC latch is active the engine is
 // given a small charging throttle (and higher e-CVT speed) so surplus output refills the battery
 // at a stop, while rolling or under light load — without changing the wheel demand.
 const psCharging=!!v.powerSplit&&c.ignition&&!v.transmission.bench&&!!s.vehicle.psCharging;
 const psChargeThrottle=psCharging?clamp(.27+(PS_SOC.target-(s.vehicle.batterySOC??65))*.006,.24,.45):0;
 const engineThrottle=v.powerSplit?Math.max(throttle,psChargeThrottle):throttle;
 // Faults default to 0 (off): tune and multipliers are then exact identities.
 const faults=sanitizeFaults(c.faults),boostAllowed=!!(TURBO_TYPES[c.turboType]?.max>0)&&(c.boostLimit||0)>0;
 const tune={...c.tune,boostPct:boostAllowed?(c.tune?.boostPct||0):0,coolingFault:faults.overheat/100},cam=camProfile(tune.camProfile);
 const leak=boostLeakFactor(faults.boostLeak,c.turboType),before=faultMultiply(s,faults,spec);
 const shiftSpec={...spec,maxRPM:revCeiling};
 const tx=planTransmission(s.vehicle,v,shiftSpec,pedal,selector,dt,c.tune?.roadGrade||0);
 const coupling=couplingState(s.vehicle,v,shiftSpec,engineThrottle,selector,tx.gear,dt,tx.shiftTime);
 const driveRPM=coupling.target;
 const shaft=shaftRPM(Math.abs(s.vehicle.speed),tx.gear,v);
 // v3.18.0 pure EV branch: no combustion engine at all — the battery feeds the motor
 // through the single-speed reduction and regen returns energy on braking / coasting.
 if(ev){
  const evP=spec.evProfile,powered=driving&&c.ignition&&!s.bench.thermal?.shutdown;
  const motorDemand=powered?Math.min(evP.motorKW*throttle,evP.motorNm*throttle*Math.max(45,rpmToOmega(shaft))/1000):0;
  const base={...s.power,rpm:0,phase:c.ignition?'ev':'off',combustion:false,fuelCut:false,wantsEngine:false,engineHold:0,engineKW:0,generatorKW:0,starterKW:0,motorAssistKW:0,systemInputKW:0,engineChargeKW:0,psCharging:false};
  const motorAvailableKW=evMotorAvailableKW(s.power,{evProfile:evP,ignition:c.ignition,motorDemand},dt);
  const interim={...base,motorAvailableKW,motorKW:motorAvailableKW,motorTorque:powered?Math.min(evP.motorNm*throttle,motorAvailableKW*1000/Math.max(45,rpmToOmega(shaft))):0};
  const vehicle=advanceVehicle(s.vehicle,{spec,power:interim,output:zeroOutput(),selector,ignition:c.ignition,hybrid:false,throttle,brake:c.brake,transmission:tx,coupling,tune,previousSOC:s.power.soc,revCeiling,speedGoverned:true},dt);
  const actualMotorKW=powered?vehicle.wheelKW/v.efficiency:0;
  const electric=evPower(s.power,{evProfile:evP,ignition:c.ignition,motorDemand,actualMotorKW,regenKW:vehicle.regenKW,motorShaftRPM:driving?vehicle.shaftRPM:undefined},dt);
  const motorTorque=powered?Math.min(evP.motorNm*throttle,electric.motorAvailableKW*1000/Math.max(45,rpmToOmega(shaft||1))):0;
  const output={kw:electric.motorKW,hp:electric.motorKW/.745699872,torque:motorTorque,availableKW:electric.motorAvailableKW};
  const power={...interim,...electric,motorTorque,phase:c.ignition?'ev':'off',rpm:electric.motorRPM};
  const rates=consumption(c.engine,power,throttle,.001,0,tune);
  const turbo=advanceTurbo(s.turbo,{...power,rpm:0},throttle,spec,c.turboType,0,dt,1,1);
  const bench=advanceBench(s.bench,power,rates,output,spec,{...tune,roadSpeed:Math.abs(vehicle.speed),brake:driving?0:c.tune.brake},dt);
  return {power,turbo,rates,output,bench,vehicle,meter:integrateMeter(s.meter,rates,dt),fuel:stepFuel(fuel,rates.fuelLph,dt,vehicle.speed)};
 }
 const hp=spec.hybridProfile;
 const hybridLoad=driving?throttle:Math.max(c.load||0,throttle);
 const motorDemand=hybrid&&driving?Math.min(hp.motorKW*throttle,hp.motorNm*throttle*Math.max(45,rpmToOmega(shaft))/1000):undefined;
 const fuelCut=!hybrid&&(driving&&(!v.powerSplit&&(shaft>revCeiling||throttle===0&&shaft>spec.idleRPM+450))||!driving&&engineThrottle===0&&s.power.rpm>spec.idleRPM+550);
 const command={ignition:c.ignition&&!s.bench.thermal?.shutdown&&!starved,hybrid,hybridProfile:hp,targetRPM:revCeiling,maxRPM:spec.maxRPM,idleRPM:spec.idleRPM*idleRpmScale(tune.camProfile),mode:c.mode,load:c.load,hybridLoad,managedHybrid:true,throttle:engineThrottle,driveRPM,fuelCut,motorDemand,motorShaftRPM:hybrid&&driving?shaft:undefined};
 let power;
 if(hybrid){
  // advancePower keeps its internal electrical estimate for the load seen by the
  // engine map; the authoritative bus settlement happens once below.
  power=advancePower(s.power,{...command,dynamics:undefined},dt);
 }else{
  const preview={...s.power,rpm:Math.max(Math.min(650,spec.idleRPM),s.power.rpm),combustion:true,fuelCut:false};
  const available=scaleOutput(estimateOutput(c,preview,s.turbo,engineThrottle,spec,s.bench),before.scale);
  const d=dynamics(spec,available,s.bench,{...tune,brake:driving?0:tune.brake});
  power=advancePower(s.power,{...command,dynamics:d},dt);
 }
 if(power.combustion&&before.misfire.rpmJitter)power={...power,rpm:Math.max(0,power.rpm*(1+before.misfire.rpmJitter))};
 // v3.16.0: aggressive cams lump and roll at idle (stock cam: idleLope === 1 → no change).
 if(cam.idleLope>1&&power.rpm>0&&power.phase==='running'&&engineThrottle<.05){
  const amp=(cam.idleLope-1)*.018,sec=s.meter.seconds;
  const wobble=(Math.sin(sec*cam.idleRate)*.6+Math.sin(sec*cam.idleRate*2.37+1.7)*.4)*amp;
  power={...power,rpm:Math.max(0,power.rpm*(1+wobble))};
 }
 const turbo=advanceTurbo(s.turbo,power,engineThrottle,spec,c.turboType,boostTarget(c.boostLimit,tune.boostPct),dt,leak.limitScale,boostSpoolScale(tune.boostPct));
 // Neutral free-rev fueling follows the governor, rather than reporting full load at the setpoint.
 // A charging power-split engine holds its charging throttle instead of being damped to zero.
 const target=acceleratorTarget(engineThrottle,revCeiling,false,spec.maxRPM,spec.idleRPM);
 const fueling=!driving&&!hybrid&&!psCharging?engineThrottle*clamp((target-power.rpm)/Math.max(100,target*.055),0,1):engineThrottle;
 const rates=fuelRates(c,power,turbo,fueling);
 // Re-evaluate the fault multiplier with the updated combustion state and clock.
 const after=faultMultiply({...s,power},faults,spec);
 if(!hybrid){
  const output=scaleOutput(tunedOutput(c.engine,power,rates,fueling,spec,tune,s.bench,c.turboType),after.scale);
  const vehicle=advanceVehicle(s.vehicle,{spec,power,output,selector,ignition:command.ignition,hybrid:false,throttle,brake:c.brake,transmission:tx,coupling,tune,previousSOC:s.power.soc,revCeiling,speedGoverned:true},dt);
  const bench=advanceBench(s.bench,power,rates,output,spec,{...tune,roadSpeed:Math.abs(vehicle.speed),brake:driving?0:c.tune.brake},dt);
  return {power,turbo,rates,output,bench,vehicle,meter:integrateMeter(s.meter,rates,dt),fuel:stepFuel(fuel,rates.fuelLph,dt,vehicle.speed)};
 }
 // Series hybrid: one capability evaluation (tunedOutput), one pre-traction motor
 // capability query, and one authoritative hybridPower settlement per step.
 const capability=scaleOutput(tunedOutput(c.engine,{...power,engineKW:Infinity},rates,fueling,spec,tune,s.bench,c.turboType),after.scale);
 const motorLimit=driving?Math.min(motorDemand??0,hp.motorKW):undefined;
 const dispatchCommand={...command,generatorLimit:capability.availableKW,motorDemand:motorLimit};
 const motorAvailableKW=hybridMotorAvailableKW(s.power,dispatchCommand,power,hybridLoad,dt);
 const interim={...power,motorAvailableKW,motorKW:motorAvailableKW,motorTorque:driving?Math.min(hp.motorNm*throttle,motorAvailableKW*1000/Math.max(45,rpmToOmega(shaft))):0};
 const vehicle=advanceVehicle(s.vehicle,{spec,power:interim,output:capability,selector,ignition:command.ignition,hybrid:true,throttle,brake:c.brake,transmission:tx,coupling,tune,previousSOC:s.power.soc,revCeiling,speedGoverned:true},dt);
 const actualMotorKW=driving?vehicle.wheelKW/v.efficiency:undefined;
 const electric=hybridPower(s.power,{...dispatchCommand,actualMotorKW,regenKW:vehicle.regenKW,motorShaftRPM:driving?vehicle.shaftRPM:undefined},power,hybridLoad,dt,power.wantsEngine);
 power={...interim,...electric,motorTorque:driving?Math.min(hp.motorNm*throttle,electric.motorAvailableKW*1000/Math.max(45,rpmToOmega(shaft))):0};
 const output=shaftLimitedOutput(capability,power);
 const bench=advanceBench(s.bench,power,rates,output,spec,{...tune,roadSpeed:Math.abs(vehicle.speed),brake:driving?0:c.tune.brake},dt);
 return {power,turbo,rates,output,bench,vehicle,meter:integrateMeter(s.meter,rates,dt),fuel:stepFuel(fuel,rates.fuelLph,dt,vehicle.speed)};
}
// Integrate with a bounded 10 ms step, independent of UI or display refresh.
export function stepSimulation(s,c,dt){
 if(c.paused||!Number.isFinite(dt)||dt<=0)return s;
 let remaining=Math.min(dt,.25);
 while(remaining>1e-9){const h=Math.min(.01,remaining);s=stepOnce(s,c,h);remaining-=h;}
 return s;
}
