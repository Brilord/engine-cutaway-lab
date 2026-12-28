import test from 'node:test';
import assert from 'node:assert/strict';
import {VEHICLE_PROFILES,findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {runVehicleBenchmark,runBrakeBenchmark,runCruiseBenchmark,runDynoBenchmark,runVehicleSuite} from '../src/core/analysis/vehicleBenchmark.js';
import {stockFuelLph} from '../src/core/data/stockFuel.js';
import {getSpec,consumption} from '../src/core/sim/consumption.js';
import {advanceBench,initialBench,defaultTune,tunedOutput} from '../src/core/sim/bench.js';
const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}`);
test('primary acceleration fit targets and other checkpoints are solver results, not copied times',()=>{
 for(const p of VEHICLE_PROFILES){
  const a=runVehicleBenchmark(p);
  assert.ok(Math.abs(a.errorPercent)<2,p.id);
  near(a.seconds,a.standingSeconds-a.rolloutSeconds,1e-8);
  if(p.calibration.rolloutM)assert.ok(a.rolloutSeconds>.1&&a.rolloutSeconds<.6);else assert.equal(a.rolloutSeconds,0);
  for(const check of a.checkpoints){assert.ok(check.simulated>0);assert.ok(Math.abs(check.simulated/check.seconds-1)<.1,p.id+' '+check.label);}
 }
 const p=findVehicle('elantra-n'),a=runVehicleBenchmark(p),altered={...p,benchmark:{...p.benchmark,seconds:42}};
 const b=runVehicleBenchmark(altered);near(a.seconds,b.seconds,1e-10);assert.notEqual(a.errorPercent,b.errorPercent);
 const standing=runVehicleBenchmark(p,75,false);
 assert.equal(standing.rolloutSeconds,0);assert.ok(standing.seconds>a.seconds);
});
test('brake fixtures include calibrated dry stopping and lower grip on wet surfaces',()=>{
 for(const p of VEHICLE_PROFILES){
  const dry=runBrakeBenchmark(p),wet=runBrakeBenchmark(p,75,'wet');
  assert.ok(dry.distance>0&&dry.seconds>0);
  assert.ok(Math.abs(dry.errorPercent)<3,p.id);
  assert.ok(wet.distance>dry.distance*1.4,p.id);
  assert.equal(dry.points.at(-1).speed,0);
 }
 const p=findVehicle('prius-le');assert.equal(p.calibration.brake.proxy,true);assert.ok(runBrakeBenchmark(p).regenWh>0);
 assert.equal(findVehicle('m340i').calibration.brake.proxy,true);
});
test('cruise fuel estimate responds to cargo and speed; drive-cycle ratings do not determine output',()=>{
 for(const p of VEHICLE_PROFILES){
  const base=runCruiseBenchmark(p,75,120.7008),heavy=runCruiseBenchmark(p,375,120.7008),slow=runCruiseBenchmark(p,75,90);
  assert.ok(base.engineKW>base.wheelKW&&base.fuelLph>0);
  assert.ok(heavy.litersPer100>base.litersPer100,p.id);
  assert.ok(slow.litersPer100<base.litersPer100,p.id);
  near(base.fuelLph,stockFuelLph(p,base.rpm,base.engineKW),1e-9);
  near(base.mpg,235.214583/base.litersPer100,1e-8);
 }
});
test('stock fuel accounting provides required thermal energy and rated crank dyno anchors',()=>{
 for(const p of VEHICLE_PROFILES){
  const engine=vehicleEngine(p),spec=getSpec(engine),warm={...initialBench(),coolant:90};
  for(const throttle of [0,.25,.6,1]){
   const power={rpm:p.ratedRPM,combustion:true},r=consumption(engine,power,throttle,.001,p.boost,defaultTune()),o=tunedOutput(engine,power,r,throttle,spec,defaultTune(),warm,p.induction);
   assert.ok(r.fuelLph>0);assert.ok(o.kw<=r.thermalKW*.43+1e-9);
   assert.ok(r.oxygenKgph<=r.oxygenInKgph+1e-9);
  }
  const d=runDynoBenchmark(p);near(d.peakKW,p.peakKW,.1);near(d.peakNm,p.peakNm,.1);
 }
});
test('real stock cooling increases with road airflow but is not an infinite heat sink',()=>{
 const p=findVehicle('chiron'),engine=vehicleEngine(p),spec=getSpec(engine),b={...initialBench(),coolant:95,oilTemp:95},power={rpm:5500,combustion:true},t=defaultTune();
 const r=consumption(engine,power,1,.001,p.boost,t),o=tunedOutput(engine,power,r,1,spec,t,b,p.induction);
 const stationary=advanceBench(b,power,r,o,spec,{...t,roadSpeed:0},.1),moving=advanceBench(b,power,r,o,spec,{...t,roadSpeed:65},.1);
 assert.ok(moving.coolant<stationary.coolant);assert.ok(stationary.coolant>b.coolant);
});
