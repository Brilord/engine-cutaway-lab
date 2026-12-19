import {clamp} from './physicsMath.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
import {engineMotion,IDLE_RPM,acceleratorTarget} from './engineDynamics.js';
import {BATTERY_KWH,hybridWantsEngine,hybridPower} from './hybrid.js';
export {BATTERY_KWH,IDLE_RPM,acceleratorTarget};
export const HYBRID_MODES=['auto','ev','charge'];
export function initialPower(){return {rpm:0,phase:'off',soc:65,motorRPM:0,engineKW:0,generatorKW:0,motorKW:0,motorAvailableKW:0,batteryKW:0,regenKW:0,starterKW:0,wantsEngine:false,combustion:false,fuelCut:false};}
export function advancePower(s,c,dt){
 dt=clamp(dt,0,.25);
 const hybrid=!!c.hybrid,ignition=!!c.ignition,throttle=clamp(c.throttle??1,0,1),load=clamp(c.hybridLoad??Math.max(c.load||0,hybrid?(c.throttle??0):0),0,1);
 const p=c.hybridProfile||DEFAULT_HYBRID;
 const wantsEngine=ignition&&(!hybrid||hybridWantsEngine(s,c,load));
 const target=hybrid&&wantsEngine&&c.managedHybrid?Math.min(c.maxRPM||6500,Math.max(950,(c.maxRPM||6500)*(.28+load*.47+(c.mode==='charge'?.09:0)))):acceleratorTarget(throttle,c.targetRPM||IDLE_RPM,hybrid,c.maxRPM??(hybrid?6500:9000),c.idleRPM??IDLE_RPM);
 const motion=engineMotion(s,c,dt,wantsEngine,!hybrid||s.soc>1+p.starterKW*dt/(3600*p.batteryKWh)*100,target);
 const fuelCut=motion.phase==='running'&&!hybrid&&!!c.fuelCut;
 const electric=hybrid?hybridPower(s,c,motion,load,dt,wantsEngine):{soc:s.soc,motorRPM:0,engineKW:0,generatorKW:0,motorKW:0,motorAvailableKW:0,batteryKW:0,regenKW:0,starterKW:0,wantsEngine};
 return {...motion,...electric,combustion:motion.phase==='running'&&!fuelCut,fuelCut};
}
