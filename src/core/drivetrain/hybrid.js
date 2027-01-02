// Series-hybrid DC-bus accounting and the v3.10 charge-sustaining controller.
// The selected profile defines electrical limits; SOC bands are shared defaults
// that each profile may override. Pure math (no DOM) so every rule is unit-tested.
import {clamp} from '../math/physicsMath.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
import {evBands} from './ev.js';
export const BATTERY_KWH=DEFAULT_HYBRID.batteryKWh;
export const RESERVE_SOC=1;
const MOTOR_EFF=.90,GEN_EFF=.90;

// v3.10 charge-sustaining bands (%), all with hysteresis:
//  low    – at/under this SOC the engine starts automatically at ANY load (even a
//           standstill in P/N/D+brake) and charges up to `target`.
//  target – the low-SOC charge cycle stops here (load hysteresis keeps the engine on
//           only down to 45 % of the auto start load).
//  hold   – while the engine is already on it keeps charging under this SOC.
//  ceiling– top guard: normal charging, cruising surplus charging and regen stop here,
//           leaving headroom for braking energy and preventing overcharge.
//  manualCeiling – upper limit of the manual CHG (charge) mode.
export const HYBRID_SOC=Object.freeze({low:35,target:60,hold:45,ceiling:85,manualCeiling:90,taper:8});
// Minimum engine run / rest time (s) so the auto start/stop cannot chatter.
export const HYBRID_ENGINE_HOLD=Object.freeze({minOn:1.5,minOff:.6});
export function hybridBands(profile={}){
 return {
  low:Number.isFinite(profile?.socLow)?profile.socLow:HYBRID_SOC.low,
  target:Number.isFinite(profile?.socTarget)?profile.socTarget:HYBRID_SOC.target,
  hold:Number.isFinite(profile?.socHold)?profile.socHold:HYBRID_SOC.hold,
  ceiling:Number.isFinite(profile?.socCeiling)?profile.socCeiling:HYBRID_SOC.ceiling,
  manualCeiling:Number.isFinite(profile?.chargeCeiling)?profile.chargeCeiling:HYBRID_SOC.manualCeiling,
 };
}

// Engine on/off decision for the series hybrid (auto / ev / charge).
// `load` is the traction demand 0..1. `s.wantsEngine` is the previous command, which
// provides the hysteresis memory. EV mode keeps the engine off; manual charge mode
// runs the engine until its own ceiling.
export function hybridWantsEngine(s,c,load){
 const p=c.hybridProfile||DEFAULT_HYBRID,mode=c.mode||'auto';
 if(!c.ignition)return false;
 const b=hybridBands(p),soc=Number.isFinite(s.soc)?s.soc:65,on=!!s.wantsEngine;
 if(mode==='ev')return false;
 if(mode==='charge')return soc<b.manualCeiling||load>=p.autoLoad;
 // 1) Low SOC: charge sustaining at any load — including a standstill or low speed.
 if(soc<=b.low)return true;
 // 2) Top guard reached: run only for power demand, never to charge further.
 if(soc>=b.ceiling)return load>=p.autoLoad||(on&&load>p.autoLoad*.45);
 // 3) Already running: stay on for load (hysteresis) or to finish the charge band.
 if(on)return load>p.autoLoad*.45||soc<b.target;
 // 4) Off: start on high demand.
 return load>=p.autoLoad;
}

// Shared pre-accounting: electrical demand and the generator capability from
// crankshaft speed, battery charge/discharge limits and the engine power ceiling.
function hybridDispatch(s,c,motion,load,dt,wantsEngine){
 const p=c.hybridProfile||DEFAULT_HYBRID,b=hybridBands(p),mode=c.mode||'auto';
 const soc=Number.isFinite(s.soc)?s.soc:65;
 const ceiling=mode==='charge'?b.manualCeiling:b.ceiling;
 const starterKW=motion.phase==='cranking'?p.starterKW:0;
 const demand=c.ignition?clamp(c.motorDemand??load*p.motorKW,0,p.motorKW):0;
 const discharge=dt>0?Math.min(p.dischargeKW,Math.max(0,soc-RESERVE_SOC)*p.batteryKWh*.01*3600/dt):0;
 // Headroom is measured against the SOC guard, so the battery can never be charged past it.
 const charge=dt>0?Math.min(p.chargeKW,Math.max(0,ceiling-soc)*p.batteryKWh*.01*3600/dt):0;
 const genCapacity=motion.phase==='running'?Math.min(p.generatorKW,Math.max(0,(motion.rpm-650)*p.generatorKW/3800),Math.max(0,c.generatorLimit??Infinity)*GEN_EFF):0;
 // Surplus generator charging while the engine runs: full target up to the charge band,
 // half while above it, a trickle near the ceiling; manual charge mode uses full target.
 let desiredCharge=0;
 if(soc<ceiling){
  if(mode==='charge')desiredCharge=p.chargeTargetKW*clamp((ceiling-soc)/6,.25,1);
  else if(mode!=='ev'&&(wantsEngine??s.wantsEngine)){
   // v4.3.0: continuous charge-share curve (no step change at the target SOC band edge), so the
   // generator load and engine RPM glide instead of hunting when SOC crosses the band.
   const above=Math.max(0,soc-b.target),span=Math.max(1,ceiling-b.target);
   const band=soc<=b.target?1:above<15?1-.5*(above/15):.5-.22*clamp((above-15)/Math.max(1,span-15),0,1);
   const taper=clamp((ceiling-soc)/HYBRID_SOC.taper,0,1);
   desiredCharge=p.chargeTargetKW*band*taper;
  }
 }
 return {p,starterKW,demand,discharge,charge,genCapacity,desiredCharge};
}
// Motor capability available to the traction model before the wheel step. Regen
// only occurs while braking, when motor demand is zero, so this equals the
// motorAvailableKW of the settled accounting.
export function hybridMotorAvailableKW(s,c,motion,load,dt){
 const d=hybridDispatch(s,c,motion,load,dt,s.wantsEngine);
 const regenKW=clamp(c.regenKW||0,0,d.charge);
 const generatorKW=Math.min(d.genCapacity,Math.max(0,d.demand/MOTOR_EFF+d.starterKW+Math.min(d.charge,d.desiredCharge)-regenKW));
 return Math.min(d.demand,Math.max(0,generatorKW+d.discharge-d.starterKW)*MOTOR_EFF);
}
export function hybridPower(s,c,motion,load,dt,wantsEngine){
 const d=hybridDispatch(s,c,motion,load,dt,wantsEngine),{p,starterKW,demand,discharge,charge,genCapacity,desiredCharge}=d;
 const regenKW=clamp(c.regenKW||0,0,charge);
 const generatorKW=Math.min(genCapacity,Math.max(0,demand/MOTOR_EFF+starterKW+Math.min(charge,desiredCharge)-regenKW));
 const motorAvailableKW=Math.min(demand,Math.max(0,generatorKW+discharge-starterKW)*MOTOR_EFF);
 const motorKW=Math.min(motorAvailableKW,Math.max(0,c.actualMotorKW??motorAvailableKW));
 const actualGenerator=Math.min(generatorKW,Math.max(0,motorKW/MOTOR_EFF+starterKW+charge-regenKW));
 // v4.3.0 torque-blend share: fraction of electrical demand supplied by the engine-generator this step (0 = pure EV, 1 = generator-led).
 const engineShare=clamp(actualGenerator/Math.max(.05,motorKW/MOTOR_EFF+Math.min(charge,desiredCharge)),0,1);
 const batteryKW=motorKW/MOTOR_EFF+starterKW-actualGenerator-regenKW;
 const soc=clamp(s.soc-batteryKW*dt/(3600*p.batteryKWh)*100,RESERVE_SOC,100);
 const target=c.motorShaftRPM??(c.ignition&&motorKW>.01?600+load*(p.motorMaxRPM*.73-600):0);
 const motorRPM=c.motorShaftRPM!=null?Math.max(0,target):s.motorRPM+clamp(target-s.motorRPM,-3000*dt,4000*dt);
 return {soc,motorRPM,regenKW,engineKW:actualGenerator/GEN_EFF,generatorKW:actualGenerator,motorKW,motorAvailableKW,batteryKW,starterKW,wantsEngine,engineShare:+engineShare.toFixed(3),chargeCommandKW:+Math.min(charge,desiredCharge).toFixed(2)};
}

// v3.10: one glanceable operating state for the HUD and the hybrid panel.
// flowKW > 0 means energy is going INTO the battery (generator surplus / regen);
// flowKW < 0 means the battery is supplying the motor (EV drive or assist).
// Works for the series hybrid (power fields) and the power-split vehicle (vehicle fields).
export function hybridHudModel(input={}){
 const kind=input.kind||'series';
 const soc=clamp(Number.isFinite(input.soc)?input.soc:65,0,100);
 const ignition=!!input.ignition,engineOn=!!input.engineOn;
 const motorKW=Math.max(0,input.motorKW||0),assistKW=Math.max(0,input.motorAssistKW||0),regenKW=Math.max(0,input.regenKW||0),chargeKW=Math.max(0,input.engineChargeKW||0);
 const moving=!!input.moving;
 const bands=input.bands||HYBRID_SOC;
 const flowKW=kind==='powerSplit'?(regenKW+chargeKW-assistKW):-(input.batteryKW||0);
 const driveMotor=Math.max(motorKW,assistKW);
 let state;
 if(!ignition)state='off';
 else if(regenKW>.05)state='regen';
 else if(flowKW>.05)state=(moving||driveMotor>.5||(engineOn&&!moving&&driveMotor>.05))?'hybrid':'charge';
 else if(driveMotor>.05)state=engineOn?'hybrid':'ev';
 else if(engineOn)state='hybrid';
 else state='standby';
 return {state,soc,flowKW,charging:flowKW>.05,discharging:flowKW<-.05,engineOn,moving,
  low:soc<=bands.low,nearFull:soc>=bands.ceiling-2,target:bands.target,ceiling:bands.ceiling,lowBand:bands.low};
}
export function hybridStateKey(state){return 'hybrid.state.'+(['off','standby','ev','hybrid','charge','regen'].includes(state)?state:'standby');}
export function isHybridPowertrain(engine,spec){return !!(engine?.hybrid||spec?.vehicleProfile?.powerSplit);}
// Adapter from the live lab state to hybridHudModel() for both the series hybrid
// powertrains (power fields) and the power-split stock vehicle (vehicle fields).
export function hybridHudInput({engine,spec,power,vehicle,ignition}={}){
 // v3.18.0 pure EV: reuse the battery/flow HUD with engineOn=false and EV SOC bands.
 if(engine?.ev||spec?.evProfile||spec?.vehicleProfile?.ev){const p=power||{},v=vehicle||{};return {kind:'series',ignition:!!ignition,soc:p.soc??90,engineOn:false,motorKW:p.motorKW||0,generatorKW:0,batteryKW:p.batteryKW||0,regenKW:p.regenKW||v.regenKW||0,moving:Math.abs(v.speed||0)>.1,bands:evBands(spec?.evProfile||spec?.vehicleProfile?.evProfile)};}
 if(engine?.hybrid){const p=power||{};return {kind:'series',ignition:!!ignition,soc:p.soc??65,engineOn:!!p.combustion||((p.rpm||0)>50&&(p.phase==='running'||p.phase==='cranking')),motorKW:p.motorKW||0,generatorKW:p.generatorKW||0,batteryKW:p.batteryKW||0,regenKW:p.regenKW||0,moving:Math.abs(vehicle?.speed||0)>.1,bands:hybridBands(spec?.hybridProfile)};}
 if(spec?.vehicleProfile?.powerSplit||vehicle?.powerSplit){const v=vehicle||{};return {kind:'powerSplit',ignition:!!ignition,soc:v.batterySOC??65,engineOn:!!power?.combustion,motorAssistKW:v.motorAssistKW||0,engineChargeKW:v.engineChargeKW||0,regenKW:v.regenKW||0,moving:Math.abs(v.speed||0)>.1,bands:{...HYBRID_SOC,target:65,ceiling:80}};}
 return null;
}
