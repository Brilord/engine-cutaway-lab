// Series-hybrid power accounting at the battery DC bus.
import {clamp} from './physicsMath.js';
export const BATTERY_KWH=1.5;
export const RESERVE_SOC=1;
const MOTOR_EFF=.90,GEN_EFF=.90;
export function hybridWantsEngine(s,c,load){return !!c.ignition&&(c.mode==='charge'||((c.mode||'auto')==='auto'&&(load>=.62||s.soc<=30||(s.wantsEngine&&(load>.28||s.soc<45)))));}
export function hybridPower(s,c,motion,load,dt,wantsEngine){
 const starterKW=motion.phase==='cranking'?2.2:0;
 const demand=c.ignition?clamp(c.motorDemand??load*48,0,48):0;
 const discharge=dt>0?Math.min(50,Math.max(0,s.soc-RESERVE_SOC)*BATTERY_KWH*.01*3600/dt):0;
 const charge=dt>0?Math.min(35,Math.max(0,100-s.soc)*BATTERY_KWH*.01*3600/dt):0;
 const genCapacity=motion.phase==='running'?Math.min(42,Math.max(0,(motion.rpm-650)*.011),Math.max(0,c.generatorLimit??Infinity)*GEN_EFF):0;
 const desiredCharge=s.soc<95?(c.mode==='charge'?18:9):0;
 const generatorKW=Math.min(genCapacity,demand/MOTOR_EFF+starterKW+Math.min(charge,desiredCharge));
 const motorAvailableKW=Math.min(demand,Math.max(0,generatorKW+discharge-starterKW)*MOTOR_EFF);
 const motorKW=Math.min(motorAvailableKW,Math.max(0,c.actualMotorKW??motorAvailableKW));
 // Actual load may be below the requested motor power, e.g. at launch or while braking.
 const actualGenerator=Math.min(generatorKW,motorKW/MOTOR_EFF+starterKW+charge);
 const batteryKW=motorKW/MOTOR_EFF+starterKW-actualGenerator;
 const soc=clamp(s.soc-batteryKW*dt/(3600*BATTERY_KWH)*100,RESERVE_SOC,100);
 const target=c.motorShaftRPM??(c.ignition&&motorKW>.01?600+load*7200:0);
 const motorRPM=c.motorShaftRPM!=null?Math.max(0,target):s.motorRPM+clamp(target-s.motorRPM,-3000*dt,4000*dt);
 return {soc,motorRPM,engineKW:actualGenerator/GEN_EFF,generatorKW:actualGenerator,motorKW,motorAvailableKW,batteryKW,starterKW,wantsEngine};
}
