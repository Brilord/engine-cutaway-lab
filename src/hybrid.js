// Series-hybrid DC-bus accounting. The selected profile defines electrical limits.
import {clamp} from './physicsMath.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
export const BATTERY_KWH=DEFAULT_HYBRID.batteryKWh;
export const RESERVE_SOC=1;
const MOTOR_EFF=.90,GEN_EFF=.90;
export function hybridWantsEngine(s,c,load){
 const p=c.hybridProfile||DEFAULT_HYBRID,mode=c.mode||'auto';
 return !!c.ignition&&(mode==='charge'||(mode==='auto'&&(load>=p.autoLoad||s.soc<=30||(s.wantsEngine&&(load>p.autoLoad*.45||s.soc<45)))));
}
// Shared pre-accounting: electrical demand and the generator capability from
// crankshaft speed, battery charge/discharge limits and the engine power ceiling.
function hybridDispatch(s,c,motion,load,dt){
 const p=c.hybridProfile||DEFAULT_HYBRID;
 const starterKW=motion.phase==='cranking'?p.starterKW:0;
 const demand=c.ignition?clamp(c.motorDemand??load*p.motorKW,0,p.motorKW):0;
 const discharge=dt>0?Math.min(p.dischargeKW,Math.max(0,s.soc-RESERVE_SOC)*p.batteryKWh*.01*3600/dt):0;
 const charge=dt>0?Math.min(p.chargeKW,Math.max(0,100-s.soc)*p.batteryKWh*.01*3600/dt):0;
 const genCapacity=motion.phase==='running'?Math.min(p.generatorKW,Math.max(0,(motion.rpm-650)*p.generatorKW/3800),Math.max(0,c.generatorLimit??Infinity)*GEN_EFF):0;
 const desiredCharge=s.soc<95?p.chargeTargetKW*(c.mode==='charge'?1:.5):0;
 return {p,starterKW,demand,discharge,charge,genCapacity,desiredCharge};
}
// Motor capability available to the traction model before the wheel step. Regen
// only occurs while braking, when motor demand is zero, so this equals the
// motorAvailableKW of the settled accounting.
export function hybridMotorAvailableKW(s,c,motion,load,dt){
 const d=hybridDispatch(s,c,motion,load,dt);
 const regenKW=clamp(c.regenKW||0,0,d.charge);
 const generatorKW=Math.min(d.genCapacity,Math.max(0,d.demand/MOTOR_EFF+d.starterKW+Math.min(d.charge,d.desiredCharge)-regenKW));
 return Math.min(d.demand,Math.max(0,generatorKW+d.discharge-d.starterKW)*MOTOR_EFF);
}
export function hybridPower(s,c,motion,load,dt,wantsEngine){
 const d=hybridDispatch(s,c,motion,load,dt),{p,starterKW,demand,discharge,charge,genCapacity,desiredCharge}=d;
 const regenKW=clamp(c.regenKW||0,0,charge);
 const generatorKW=Math.min(genCapacity,Math.max(0,demand/MOTOR_EFF+starterKW+Math.min(charge,desiredCharge)-regenKW));
 const motorAvailableKW=Math.min(demand,Math.max(0,generatorKW+discharge-starterKW)*MOTOR_EFF);
 const motorKW=Math.min(motorAvailableKW,Math.max(0,c.actualMotorKW??motorAvailableKW));
 const actualGenerator=Math.min(generatorKW,Math.max(0,motorKW/MOTOR_EFF+starterKW+charge-regenKW));
 const batteryKW=motorKW/MOTOR_EFF+starterKW-actualGenerator-regenKW;
 const soc=clamp(s.soc-batteryKW*dt/(3600*p.batteryKWh)*100,RESERVE_SOC,100);
 const target=c.motorShaftRPM??(c.ignition&&motorKW>.01?600+load*(p.motorMaxRPM*.73-600):0);
 const motorRPM=c.motorShaftRPM!=null?Math.max(0,target):s.motorRPM+clamp(target-s.motorRPM,-3000*dt,4000*dt);
 return {soc,motorRPM,regenKW,engineKW:actualGenerator/GEN_EFF,generatorKW:actualGenerator,motorKW,motorAvailableKW,batteryKW,starterKW,wantsEngine};
}
