// A reproducible simulated launch, never a hardcoded or claimed measured result.
// Stock profile, dry level road, no rollout, warmed engine, chosen payload.
// Stops when the reference speed is crossed or after 45 simulated seconds.
import {vehicleEngine} from './vehicleProfiles.js';
import {initialSimulation,stepSimulation} from './simulation.js';
import {defaultTune} from './bench.js';
import {getSpec} from './consumption.js';
export function runVehicleBenchmark(profile,payloadKg=75){
 const engine=vehicleEngine(profile),spec=getSpec(engine),dt=.01,threshold=profile.benchmark.speed/3.6;
 const config={engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:profile.induction,boostLimit:profile.boost,tune:{...defaultTune(),payloadKg}};
 let state=initialSimulation(engine);
 state={...state,power:{...state.power,rpm:800,phase:'running',combustion:true,wantsEngine:true},bench:{...state.bench,coolant:90,oilTemp:90}};
 let points=[{time:0,speed:0}],seconds=null;
 for(let i=0;i<4500;i++){
  const previous=state.vehicle.speed;state=stepSimulation(state,config,dt);
  const current=state.vehicle.speed,t=(i+1)*dt;
  if(current>=threshold){seconds=t-dt+dt*(threshold-previous)/Math.max(1e-9,current-previous);points.push({time:seconds,speed:profile.benchmark.speed});break;}
  if(i%25===24)points.push({time:t,speed:current*3.6});
 }
 return {seconds,delta:seconds===null?null:seconds-profile.benchmark.seconds,errorPercent:seconds===null?null:100*(seconds/profile.benchmark.seconds-1),points,finalSpeed:state.vehicle.speed*3.6,payloadKg};
}
