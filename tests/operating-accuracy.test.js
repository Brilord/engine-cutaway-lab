import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec,consumption} from '../src/core/sim/consumption.js';
import {baselineInduction,ENGINE_OPERATING_PROFILES,DYNO_ENVELOPES} from '../src/core/data/engineOperatingProfiles.js';
import {runEngineDynoAudit} from '../src/core/analysis/powertrainChecks.js';
import {VEHICLE_PROFILES,findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {runVehicleSuite,runVehicleBenchmark} from '../src/core/analysis/vehicleBenchmark.js';
import {resistance} from '../src/core/drivetrain/longitudinal.js';
import {stepCooling,initialCooling} from '../src/core/engine/cooling.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';

for(const engine of ENGINES)test('representative warm dyno and operating profile: '+engine.id,()=>{
 assert.ok(ENGINE_OPERATING_PROFILES[engine.id]&&DYNO_ENVELOPES[engine.id]);
 const r=runEngineDynoAudit(engine),spec=getSpec(engine);
 assert.ok(r.pass&&r.identities,JSON.stringify(r));
 assert.ok(r.powerRPM<=spec.maxRPM&&r.torqueRPM>=spec.idleRPM);
 assert.ok(r.bmep>2&&r.bmep<35,JSON.stringify(r)); // normalized torque, architecture-aware cycle count
 assert.ok(r.efficiency<.50&&r.efficiency>.13);
 if(spec.fuel==='Diesel')assert.ok(baselineInduction(engine).boost>0);
});
for(const p of VEHICLE_PROFILES)test('additional performance comparison: '+p.id,()=>{
 const s=runVehicleSuite(p);
 for(const c of s.checkpoints){
  assert.ok(Math.abs(c.simulated/c.seconds-1)<.10,JSON.stringify(c));
  if(c.trapKmh)assert.ok(Math.abs(c.simulatedTrapKmh/c.trapKmh-1)<.05,JSON.stringify(c));
 }
 for(const b of s.brakeChecks)assert.ok(Math.abs(b.errorPercent)<8,JSON.stringify(b));
 assert.ok(s.cruise.mpg>0&&Number.isFinite(s.cruise.mpg));
 assert.ok(Math.abs(s.dyno.peakKW/p.peakKW-1)<.035&&Math.abs(s.dyno.peakNm/p.peakNm-1)<.035);
});
test('EPA target road load coefficients at reference weight reproduce published polynomial',()=>{
 const p=findVehicle('elantra-n'),v=vehicleSpec(getSpec(vehicleEngine(p)),false,p.roadLoad.referenceMass-p.mass);
 for(const mph of [15,40,75]){
  const r=resistance(mph*.44704,v,1),expected=(42.718+.04262*mph+.020538*mph*mph)*4.448221615;
  assert.ok(Math.abs(r.rolling+r.drag-expected)<1e-8);
 }
});
test('checkpoint reference values cannot change the live solver results',()=>{
 const p=findVehicle('mustang-gt'),a=runVehicleBenchmark(p),q={...p,benchmark:{...p.benchmark,seconds:99},calibration:{...p.calibration,checks:p.calibration.checks.map(c=>({...c,seconds:99,trapKmh:c.trapKmh?1:undefined}))}},b=runVehicleBenchmark(q);
 assert.equal(a.seconds,b.seconds);assert.deepEqual(a.checkpoints.map(c=>c.simulated),b.checkpoints.map(c=>c.simulated));
});
const specFor=id=>getSpec(ENGINES.find(e=>e.id===id));
test('radial air-cooling has no coolant pump and conserves energy',()=>{
 const spec=specFor('radial9'),hot={...initialCooling(110),blockTemp:160};
 const p={rpm:2000,combustion:true},r={thermalKW:1200},o={kw:450};
 const a=stepCooling(hot,110,p,r,o,spec,{...defaultTune(),cooling:1},.05),b=stepCooling(hot,110,p,r,o,spec,{...defaultTune(),cooling:0},.05);
 assert.equal(a.pumpLpm,0);assert.equal(a.radiatorLpm,0);assert.ok(a.blockLossKW>b.blockLossKW);assert.ok(Math.abs(a.energyResidualKJ)<1e-6);
});
test('marine cooling rejects heat through a water exchanger, independent of road speed',()=>{
 const spec=specFor('marine100'),s={...initialCooling(95),blockTemp:110,thermostat:1,fan:.9};
 const p={rpm:1000,combustion:true},r={thermalKW:5000},o={kw:2000},t=defaultTune();
 const a=stepCooling(s,95,p,r,o,spec,{...t,roadSpeed:0},.05),b=stepCooling(s,95,p,r,o,spec,{...t,roadSpeed:100},.05);
 assert.deepEqual(a,b);assert.ok(a.rejectedKW>0);assert.ok(Math.abs(a.energyResidualKJ)<1e-6);
});
for(const id of ['radial9','marine100'])test('shaft bench cannot be driven as a road vehicle: '+id,()=>{
 const engine=ENGINES.find(e=>e.id===id),b=baselineInduction(engine);
 let s=initialSimulation(engine);const c={engine,selector:'D',ignition:true,throttle:1,targetRPM:getSpec(engine).maxRPM,turboType:b.type,boostLimit:b.boost,tune:defaultTune()};
 for(let i=0;i<300;i++)s=stepSimulation(s,c,.01);
 assert.equal(s.vehicle.speed,0);assert.equal(s.vehicle.distance,0);assert.ok(s.power.rpm>0);
});
