import {clamp} from '../math/physicsMath.js';
import {DEFAULT_HYBRID} from './hybridPresets.js';
import {engineMotion,IDLE_RPM,acceleratorTarget} from '../engine/engineDynamics.js';
import {BATTERY_KWH,hybridWantsEngine,hybridPower,hybridBands,HYBRID_ENGINE_HOLD} from './hybrid.js';
export {BATTERY_KWH,IDLE_RPM,acceleratorTarget};
export const HYBRID_MODES=['auto','ev','charge'];
export function initialPower(){return {rpm:0,phase:'off',soc:65,motorRPM:0,engineKW:0,generatorKW:0,motorKW:0,motorAvailableKW:0,batteryKW:0,regenKW:0,starterKW:0,wantsEngine:false,engineHold:0,combustion:false,fuelCut:false};}
export function advancePower(s,c,dt){
 dt=clamp(dt,0,.25);
 const hybrid=!!c.hybrid,ignition=!!c.ignition,throttle=clamp(c.throttle??1,0,1),load=clamp(c.hybridLoad??Math.max(c.load||0,hybrid?(c.throttle??0):0),0,1);
 const p=c.hybridProfile||DEFAULT_HYBRID,b=hybridBands(p);
 const rawWants=ignition&&(!hybrid||hybridWantsEngine(s,c,load));
 // v3.10/v4.3.0: minimum engine run / rest time keeps the auto start/stop from chattering, while a
 // clear high-load (or low-SOC) demand still restarts the engine immediately during the rest hold.
 let wantsEngine=rawWants,hold=hybrid&&ignition?clamp(Number(s.engineHold)||0,-HYBRID_ENGINE_HOLD.minOff,HYBRID_ENGINE_HOLD.minOn):0;
 if(hybrid&&ignition){
  const prev=!!s.wantsEngine,urgent=rawWants&&(load>=(c.hybridProfile?.autoLoad??.62)+.08||s.soc<=b.low);
  // Run hold keeps the engine on; rest hold blocks a restart unless a clear high-load/low-SOC demand is urgent.
  let next=(hold<0&&!urgent)?false:hold>0?true:rawWants;
  if(next&&hold>0)hold=Math.max(0,hold-dt);
  if(!next&&hold<0)hold=Math.min(0,hold+dt);
  if(next!==prev)hold=next?HYBRID_ENGINE_HOLD.minOn:-HYBRID_ENGINE_HOLD.minOff;
  wantsEngine=next;
 }
 // Low-SOC automatic charging holds the generator at a higher speed until the target band is reached;
 // v4.3.0: the boost fades continuously over the last few percent instead of stepping off at the target.
 const chargeBoost=hybrid&&wantsEngine&&c.mode!=='ev'?clamp((b.target-s.soc)/8,0,1)*.10:0;
 const target=hybrid&&wantsEngine&&c.managedHybrid?Math.min(c.maxRPM||6500,Math.max(950,(c.maxRPM||6500)*(.28+load*.47+(c.mode==='charge'?.09:0)+chargeBoost))):acceleratorTarget(throttle,c.targetRPM||IDLE_RPM,hybrid,c.maxRPM??(hybrid?6500:9000),c.idleRPM??IDLE_RPM);
 const motion=engineMotion(s,c,dt,wantsEngine,!hybrid||s.soc>1+p.starterKW*dt/(3600*p.batteryKWh)*100,target);
 const fuelCut=motion.phase==='running'&&!hybrid&&!!c.fuelCut;
 const electric=hybrid?hybridPower(s,c,motion,load,dt,wantsEngine):{soc:s.soc,motorRPM:0,engineKW:0,generatorKW:0,motorKW:0,motorAvailableKW:0,batteryKW:0,regenKW:0,starterKW:0,wantsEngine};
 return {...motion,...electric,engineHold:hybrid?hold:0,combustion:motion.phase==='running'&&!fuelCut,fuelCut};
}
