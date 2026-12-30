// Reproducible benchmarks using the live fixed-step solver, not canned times.
// Published targets are never read by the force solver.
import {vehicleEngine,interpolateTorque,HP_KW} from '../data/vehicleProfiles.js';
import {initialSimulation,stepSimulation} from '../sim/simulation.js';
import {defaultTune,dynoSweep} from '../sim/bench.js';
import {initialCooling} from '../engine/cooling.js';
import {getSpec} from '../sim/consumption.js';
import {vehicleSpec} from '../drivetrain/vehicle.js';
import {shaftRPM,gearCount} from '../drivetrain/transmission.js';
import {resistance} from '../drivetrain/longitudinal.js';
import {stockFuelLph} from '../data/stockFuel.js';
import {rpmToOmega,clamp} from '../math/physicsMath.js';
const DT=.01;
const crossing=(before,after,target,t)=>t-DT+DT*clamp((target-before)/Math.max(1e-9,after-before),0,1);
function setup(profile,payloadKg,aeroMode="top"){
 const engine=vehicleEngine(profile),spec=getSpec(engine);
 const config={engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:profile.induction,boostLimit:profile.boost,tune:{...defaultTune(),payloadKg,aeroMode}};
 const init=initialSimulation(engine);
 return {engine,spec,config,state:{...init,power:{...init.power,rpm:800,phase:'running',combustion:true,wantsEngine:true},bench:{...init.bench,coolant:90,oilTemp:90,thermal:{...initialCooling(90),blockTemp:96,thermostat:.55}}}};
}
export function runVehicleBenchmark(profile,payloadKg=75,optimized=true,aeroMode="top"){
 const {config,state:initial}=setup(profile,payloadKg,aeroMode),c=profile.calibration,threshold=profile.benchmark.speed/3.6;
 let state=initial;
 if(optimized)state={...state,power:{...state.power,rpm:c.launchRPM},turbo:{...state.turbo,boost:profile.boost*c.preboost}};
 const rolloutM=optimized?c.rolloutM:0,checkpoints=(c.checks||[]).filter(x=>!x.speed||x.speed<=(profile.aeroModes?.[aeroMode]?.topKmh??Infinity)).map(x=>({...x,simulated:null}));
 let points=[{time:0,speed:0}],standingSeconds=null,rolloutSeconds=rolloutM===0?0:null,oneFootSeconds=null,trapStartSeconds=null;
 for(let i=0;i<6000;i++){
  const prev=state.vehicle;state=stepSimulation(state,config,DT);
  const now=state.vehicle,t=(i+1)*DT;
  if(oneFootSeconds===null&&now.distance>=.3048)oneFootSeconds=crossing(prev.distance,now.distance,.3048,t);
  if(trapStartSeconds===null&&now.distance>=382.2192)trapStartSeconds=crossing(prev.distance,now.distance,382.2192,t);
  if(rolloutSeconds===null&&now.distance>=rolloutM)rolloutSeconds=crossing(prev.distance,now.distance,rolloutM,t);
  if(standingSeconds===null){
   if(now.speed>=threshold){
    standingSeconds=crossing(prev.speed,now.speed,threshold,t);
    points.push({time:standingSeconds,speed:profile.benchmark.speed});
   }else if(i%25===24)points.push({time:t,speed:now.speed*3.6});
  }
  for(const x of checkpoints){
   if(x.simulated!==null)continue;
   const target=x.speed?x.speed/3.6:x.distance;
   const before=x.speed?prev.speed:prev.distance,after=x.speed?now.speed:now.distance;
   if(after>=target){const elapsed=crossing(before,after,target,t);x.simulated=elapsed-(x.rollout&&optimized?(oneFootSeconds??0):(rolloutSeconds??0));if(x.trapKmh&&trapStartSeconds!==null)x.simulatedTrapKmh=20.1168/(elapsed-trapStartSeconds)*3.6;}
  }
  if(standingSeconds!==null&&checkpoints.every(x=>x.simulated!==null))break;
 }
 const seconds=standingSeconds===null?null:standingSeconds-(rolloutSeconds??0);
 return {seconds,standingSeconds,rolloutSeconds,optimized,delta:seconds===null?null:seconds-profile.benchmark.seconds,errorPercent:seconds===null?null:100*(seconds/profile.benchmark.seconds-1),points,checkpoints,finalSpeed:state.vehicle.speed*3.6,payloadKg};
}
export function runBrakeBenchmark(profile,payloadKg=75,surface='dry',reference=profile.calibration.brake){
 const {spec,config,state:initial}=setup(profile,payloadKg);
 const v=vehicleSpec(spec,false,payloadKg),speed=reference.speed/3.6;
 let gear=1;
 while(gear<gearCount(v)&&shaftRPM(speed,gear,v)>spec.maxRPM*.7)gear++;
 let state={...initial,power:{...initial.power,rpm:Math.max(800,shaftRPM(speed,gear,v))},vehicle:{...initial.vehicle,speed,gear,converterLock:1}};
 const c={...config,throttle:0,brake:1,tune:{...config.tune,roadSurface:surface}};
 const points=[{time:0,speed:reference.speed}];
 let seconds=null;
 for(let i=0;i<3000;i++){
  const previous=state.vehicle;state=stepSimulation(state,c,DT);
  if(state.vehicle.speed===0){seconds=i*DT+Math.min(DT,2*(state.vehicle.distance-previous.distance)/Math.max(1e-6,previous.speed));points.push({time:seconds,speed:0});break;}
  if(i%25===24)points.push({time:(i+1)*DT,speed:state.vehicle.speed*3.6});
 }
 const distance=seconds===null?null:state.vehicle.distance;
 return {seconds,distance,errorPercent:distance===null?null:100*(distance/reference.meters-1),points,regenWh:state.vehicle.regenEnergy*1000,brakeEnergyKJ:state.vehicle.brakeEnergy/1000};
}
// Steady-state road-load estimate at constant speed, warm, flat, no wind or
// battery depletion. Same fuel-map function as live drive, not an EPA/WLTP cycle.
export function runCruiseBenchmark(profile,payloadKg=75,speedKmh=120.7008){
 const spec=getSpec(vehicleEngine(profile)),v=vehicleSpec(spec,false,payloadKg),speed=speedKmh/3.6;
 const {rolling,drag}=resistance(speed,v,1),wheelKW=(rolling+drag)*speed/1000,engineKW=wheelKW/v.efficiency;
 // v3.18.0 pure EV: no fuel — report battery electric consumption (kWh/100 km, Wh/km).
 if(v.ev){const rpm=shaftRPM(speed,1,v),motorKW=wheelKW/.90,batteryKW=motorKW/.90;return {speedKmh,wheelKW,engineKW:motorKW,rpm,gear:1,fuelLph:0,litersPer100:null,mpg:null,kwhPer100:batteryKW/speedKmh*100,whPerKm:batteryKW/speedKmh*1000};}
 let gear=gearCount(v),rpm=shaftRPM(speed,gear,v);
 if(v.powerSplit){rpm=clamp(1300+engineKW*28,1300,spec.maxRPM);}
 else while(gear>1&&(rpm<1100||interpolateTorque(profile,rpm)*rpmToOmega(rpm)/1000<engineKW*1.35)){gear--;rpm=shaftRPM(speed,gear,v);}
 const fuelLph=stockFuelLph(profile,rpm,engineKW),litersPer100=fuelLph/speedKmh*100;
 return {speedKmh,wheelKW,engineKW,rpm,gear:v.powerSplit?null:gear,fuelLph,litersPer100,mpg:235.214583/litersPer100};
}

export function runDynoBenchmark(profile){
 if(profile.ev){const c=profile.evProfile;return {peakKW:c.motorKW,peakNm:c.motorNm};}
 const {engine,state}=setup(profile,0);
 const points=dynoSweep(engine,profile.induction,profile.boost,defaultTune(),state.bench);
 return {peakKW:Math.max(...points.map(p=>p.hp))*HP_KW,peakNm:Math.max(...points.map(p=>p.torque))};
}
// Full-throttle straight-line endurance run, including live shifts, cooling, energy accounting and speed governor.
export function runTopSpeedBenchmark(profile,payloadKg=75,aeroMode="top",duration=120){
 const {config,state:initial}=setup(profile,payloadKg,aeroMode),c=profile.calibration;
 let state={...initial,power:{...initial.power,rpm:c.launchRPM},turbo:{...initial.turbo,boost:profile.boost*c.preboost}};
 let maximum=0,peakCoolant=state.bench.coolant,peakBlock=state.bench.thermal.blockTemp,peakPower=0,gearMax=1,points=[{time:0,speed:0}],last10Min=Infinity,last10Max=0;
 for(let i=0;i<Math.round(duration/DT);i++){
  state=stepSimulation(state,config,DT);
  const x=state.vehicle,kmh=x.speed*3.6,t=(i+1)*DT;
  maximum=Math.max(maximum,kmh);peakCoolant=Math.max(peakCoolant,state.bench.coolant);peakBlock=Math.max(peakBlock,state.bench.thermal.blockTemp);peakPower=Math.max(peakPower,state.output.kw);gearMax=Math.max(gearMax,x.gear);
  if(t>=duration-10){last10Min=Math.min(last10Min,kmh);last10Max=Math.max(last10Max,kmh);}
  if(i%100===99)points.push({time:t,speed:kmh});
 }
 const target=profile.aeroModes?.[aeroMode]?.topKmh??profile.topKmh,finalSpeed=state.vehicle.speed*3.6;
 return {maximum,finalSpeed,target,errorPercent:target?100*(finalSpeed/target-1):null,gearMax,finalGear:state.vehicle.gear,finalRPM:state.power.rpm,peakCoolant,peakBlock,peakPower,health:state.bench.health,shutdown:state.bench.thermal.shutdown,stable:last10Max-last10Min<1,points,duration,aeroMode};
}
export function runVehicleSuite(profile,payloadKg=75,aeroMode="top"){
 const brakeChecks=(profile.calibration.brakeChecks||[]).map(reference=>({...reference,...runBrakeBenchmark(profile,payloadKg,'dry',reference)}));
 return {...runVehicleBenchmark(profile,payloadKg,true,aeroMode),topSpeed:runTopSpeedBenchmark(profile,payloadKg,aeroMode),braking:runBrakeBenchmark(profile,payloadKg),brakeChecks,cruise:runCruiseBenchmark(profile,payloadKg),dyno:runDynoBenchmark(profile)};
}
