// Pure powertrain comparison model (v3.5.0): power/torque sweeps, acceleration and
// 75 mph fuel economy for two powertrains using the same live solver as the app.
import {CATALOG} from '../data/powertrainCatalog.js';
import {vehicleEngine} from '../data/vehicleProfiles.js';
import {engineTitle,getSpec} from '../sim/consumption.js';
import {dynoSweep,defaultTune,initialBench} from '../sim/bench.js';
import {baselineInduction} from '../data/engineOperatingProfiles.js';
import {runVehicleBenchmark,runCruiseBenchmark} from './vehicleBenchmark.js';

export function catalogEntry(item){
 if(!item)return null;
 if(item.kind==='vehicles')return {...item,engine:vehicleEngine(item.vehicle),profile:item.vehicle};
 return {...item,profile:null};
}
export function currentEntry(lab){
 if(!lab||!lab.engine)return null;
 const key=lab.selectedVehicle?'vehicle:'+lab.selectedVehicle.id:'engine:'+lab.engine.id;
 return {key,name:lab.selectedVehicle?.name||engineTitle(lab.engine),engine:lab.engine,profile:lab.selectedVehicle||null,custom:!lab.selectedVehicle&&!!lab.engine.customSpec};
}
// v3.14.0 fix: the current entry can be a custom engine build that is not in CATALOG. Resolve the
// current key to the live entry so the overlay compares the user's build, not the stock engine.
export function resolveCompareEntry(key,current){
 if(!key)return null;
 if(key==='__current__'||(current&&key===current.key))return current||null;
 return catalogEntry(CATALOG.find(x=>x.key===key));
}
export function summary(entry,payloadKg=75){
 if(!entry)return null;
 const engine=entry.engine,spec=getSpec(engine);
 const base=entry.profile?null:baselineInduction(engine);
 const induction=entry.profile?entry.profile.induction:base.type;
 const boost=entry.profile?entry.profile.boost:base.boost;
 const points=dynoSweep(engine,induction,boost,defaultTune(),initialBench(90));
 const curve=points.map(p=>({rpm:p.rpm,kw:p.kw,hp:p.hp,torque:p.torque}));
 const peakKW=Math.max(0,...curve.map(p=>p.kw)),peakNm=Math.max(0,...curve.map(p=>p.torque));
 let accel=null,fuel=null,topKmh=null;
 if(entry.profile){
  const a=runVehicleBenchmark(entry.profile,payloadKg),c=runCruiseBenchmark(entry.profile,payloadKg);
  accel={label:entry.profile.benchmark.label,seconds:a.seconds,checks:(a.checkpoints||[]).map(x=>({label:x.label,seconds:x.seconds,simulated:x.simulated}))};
  fuel={mpg:c.mpg,litersPer100:c.litersPer100,fuelLph:c.fuelLph,whPerKm:c.whPerKm??null,kwhPer100:c.kwhPer100??null};
  topKmh=entry.profile.topKmh??null;
 }
 return {key:entry.key,name:entry.name,engineId:engine.id,cylinders:engine?.order?.length||0,fuelType:spec.fuel,isEv:!!spec.evProfile,maxRPM:spec.maxRPM,curve,peakKW,peakNm,accel,fuel,topKmh};
}
export function buildComparison(entryA,entryB,payloadKg=75){
 return {a:summary(entryA,payloadKg),b:summary(entryB,payloadKg)};
}
export function defaultCompareKey(currentKey){
 const others=CATALOG.filter(x=>x.key!==currentKey);
 return (others.find(x=>x.kind==='vehicles'&&x.id==='mustang-gt')||others.find(x=>x.kind==='vehicles')||others[0])?.key||'';
}
export function chartScale(curves){
 const maxRPM=Math.max(1000,...curves.flat().map(p=>p.rpm));
 const maxKW=Math.max(1,...curves.flat().map(p=>p.kw));
 const maxNm=Math.max(1,...curves.flat().map(p=>p.torque));
 return {maxRPM:Math.ceil(maxRPM/500)*500,maxKW:Math.ceil(maxKW/25)*25,maxNm:Math.ceil(maxNm/50)*50};
}
