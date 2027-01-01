import test from 'node:test';
import assert from 'node:assert/strict';
import {VEHICLE_PROFILES,findVehicle,vehicleEngine,HP_KW} from '../src/core/data/vehicleProfiles.js';
import {runVehicleBenchmark,runBrakeBenchmark,runCruiseBenchmark,runDynoBenchmark,runTopSpeedBenchmark} from '../src/core/analysis/vehicleBenchmark.js';
import {runPowertrainChecks} from '../src/core/analysis/powertrainChecks.js';
import {stockFuelLph,partLoadLoss,PART_LOAD_LOSS} from '../src/core/data/stockFuel.js';
import {buildComparison,summary,currentEntry,catalogEntry,defaultCompareKey,chartScale} from '../src/core/analysis/compare.js';
import {CATALOG} from '../src/core/data/powertrainCatalog.js';
import {ENGINES} from '../src/core/engine/engine.js';
import {readExhaustTuning,writeExhaustTuning,EXHAUST_STORAGE_KEY} from '../src/uiPrefs.js';

const memory=(initial={})=>{const data={...initial};return {data,getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,setItem:(k,v)=>{data[k]=String(v);}};};

test('v3.5 adds the Porsche 911 GT3 (PDK) and Genesis G70 3.3T AWD with cited public anchors',()=>{
 const gt=findVehicle('gt3-992'),g70=findVehicle('g70-33t');
 assert.ok(gt&&g70);
 assert.equal(gt.engineId,'boxer6');assert.equal(g70.engineId,'v6');
 assert.equal(gt.peakKW,375);assert.equal(gt.peakNm,470);assert.equal(gt.dimensions.maxRPM,9000);assert.equal(gt.dimensions.compression,13.3);
 assert.equal(gt.benchmark.seconds,3.4);assert.equal(gt.topKmh,318);assert.equal(gt.transmission.ratios.length,7);assert.equal(gt.transmission.finalDrive,4.54);
 assert.ok(Math.abs(g70.peakKW-365*HP_KW)<1e-9);assert.ok(Math.abs(g70.peakNm-376*.45359237*2.2046226218)<.01||Math.abs(g70.peakNm-376*1.355817948)<1e-6);
 assert.equal(g70.benchmark.seconds,4.5);assert.equal(g70.transmission.ratios.length,8);assert.equal(g70.transmission.finalDrive,3.538);
 for(const p of [gt,g70]){assert.ok(p.sources.length>=2);assert.ok(p.sources.every(([,url])=>url.startsWith('https://')));assert.ok(p.calibration.brake.meters>30);assert.ok(p.calibration.brake.url.startsWith('https://'));assert.ok(p.calibration.cruise.mpg>0);}
});

test('v3.5 new vehicles pass acceleration, braking, cruise, dyno and top-speed validation against their public targets',()=>{
 const gt=findVehicle('gt3-992'),g70=findVehicle('g70-33t');
 const a=runVehicleBenchmark(gt);assert.ok(Math.abs(a.errorPercent)<2,`GT3 0–100 ${a.seconds}`);
 for(const c of a.checkpoints)assert.ok(Math.abs(c.simulated/c.seconds-1)<.1,`GT3 ${c.label}`);
 const g=runVehicleBenchmark(g70);assert.ok(Math.abs(g.errorPercent)<2,`G70 0–60 ${g.seconds}`);
 const quarter=g.checkpoints.find(c=>c.label==='¼ mile');assert.ok(quarter&&Math.abs(quarter.simulated/quarter.seconds-1)<.1);
 for(const c of g.checkpoints)assert.ok(Math.abs(c.simulated/c.seconds-1)<.1,`G70 ${c.label}`);
 for(const p of [gt,g70]){
  const brake=runBrakeBenchmark(p);assert.ok(Math.abs(brake.errorPercent)<3,p.id+' brake '+brake.distance);
  const cruise=runCruiseBenchmark(p);assert.ok(Math.abs(cruise.mpg/p.calibration.cruise.mpg-1)<.1,p.id+' cruise '+cruise.mpg);
  const dyno=runDynoBenchmark(p);assert.ok(Math.abs(dyno.peakKW-p.peakKW)<.1&&Math.abs(dyno.peakNm-p.peakNm)<.1,p.id+' dyno');
  const top=runTopSpeedBenchmark(p);assert.ok(top.stable&&Math.abs(top.errorPercent)<1&&top.peakCoolant<110&&!top.shutdown,p.id+' top speed');
  const checks=runPowertrainChecks(vehicleEngine(p));assert.equal(checks.passed,checks.total,p.id+' checks '+checks.checks.filter(x=>!x.pass).map(x=>x.label).join(','));
 }
});

test('v3.5 part-load efficiency loss grows with compression ratio (physics-based, no per-car fuel fudge)',()=>{
 const lossFor=cr=>partLoadLoss({dimensions:{compression:cr}},.4);
 assert.ok(Math.abs(lossFor(10)-PART_LOAD_LOSS*.6)<1e-9);
 assert.ok(lossFor(9)<lossFor(10)&&lossFor(10)<lossFor(12)&&lossFor(12)<lossFor(14));
 assert.equal(partLoadLoss({dimensions:{compression:20}},.4),partLoadLoss({dimensions:{compression:16}},.4),'compression is bounded');
 assert.equal(partLoadLoss({dimensions:{compression:3}},.4),partLoadLoss({dimensions:{compression:6}},.4));
 assert.ok(partLoadLoss({dimensions:{compression:10}},1)===0);
 assert.equal(partLoadLoss({dimensions:{compression:10}},2),0,'load is clamped to 1');
 assert.ok(partLoadLoss({},.5)>0,'defaults are finite');
});

test('v3.5 75 mph economy: Prius gap narrows with the CR part-load term while others stay within 7%',()=>{
 const refs={'elantra-n':37,'m340i':33,'mustang-gt':24,'prius-le':49};
 const cruise={};
 let mean=0;
 for(const p of VEHICLE_PROFILES){
  const c=runCruiseBenchmark(p);cruise[p.id]=c.mpg;
  if(refs[p.id])mean+=Math.abs(c.mpg/refs[p.id]-1)/4;
 }
 assert.ok(cruise['prius-le']>49&&cruise['prius-le']<53.5,`Prius cruise ${cruise['prius-le']}`);
 assert.ok(Math.abs(cruise['prius-le']/49-1)<.06,`Prius error ${cruise['prius-le']}`);
 assert.ok(cruise['m340i']>32&&cruise['m340i']<35,`M340i ${cruise['m340i']}`);
 assert.ok(cruise['mustang-gt']>22&&cruise['mustang-gt']<25,`Mustang ${cruise['mustang-gt']}`);
 assert.ok(cruise['elantra-n']>29.5&&cruise['elantra-n']<34,`Elantra ${cruise['elantra-n']}`);
 assert.ok(mean<.067,`mean 75 mph error ${mean}`);
 assert.ok(cruise['gt3-992']>21&&cruise['gt3-992']<27,`GT3 ${cruise['gt3-992']}`);
 assert.ok(cruise['g70-33t']>30&&cruise['g70-33t']<38,`G70 ${cruise['g70-33t']}`);
});

test('v3.5 stockFuelLph rises with friction/load demand and stays finite at the extremes',()=>{
 const p=findVehicle('m340i');
 assert.ok(stockFuelLph(p,2000,20)<stockFuelLph(p,2000,60));
 assert.ok(stockFuelLph(p,2000,30)<stockFuelLph(p,4000,30));
 assert.equal(stockFuelLph(p,0,10),0);
 assert.equal(stockFuelLph(p,-5,-5),0);
 for(const x of [stockFuelLph(p,9000,999),stockFuelLph(p,800,0)])assert.ok(Number.isFinite(x)&&x>=0);
});

test('v3.5 comparison model overlays power/torque curves, acceleration and fuel economy for two powertrains',()=>{
 const gt=catalogEntry(CATALOG.find(x=>x.key==='vehicle:gt3-992'));
 const g70=catalogEntry(CATALOG.find(x=>x.key==='vehicle:g70-33t'));
 assert.ok(gt.engine&&gt.profile);
 const cmp=buildComparison(gt,g70,75);
 assert.equal(cmp.a.key,'vehicle:gt3-992');assert.equal(cmp.b.key,'vehicle:g70-33t');
 assert.ok(cmp.a.curve.length>10&&cmp.b.curve.length>10);
 for(const s of [cmp.a,cmp.b]){
  assert.ok(Math.abs(s.peakKW-Math.max(...s.curve.map(p=>p.kw)))<1e-9);
  assert.ok(Math.abs(s.peakNm-Math.max(...s.curve.map(p=>p.torque)))<1e-9);
  assert.ok(s.accel&&s.accel.seconds>0&&s.accel.label.length>0);
  assert.ok(s.fuel&&s.fuel.mpg>0&&s.fuel.litersPer100>0);
  assert.ok(s.topKmh>0);
 }
 assert.ok(cmp.a.peakKW>cmp.b.peakKW,'GT3 makes more power than the G70');
 assert.ok(cmp.b.peakNm>cmp.a.peakNm,'G70 makes more torque than the GT3');
 const scale=chartScale([cmp.a.curve,cmp.b.curve]);
 assert.ok(scale.maxRPM>=9000&&scale.maxKW>=cmp.a.peakKW&&scale.maxNm>=cmp.b.peakNm);
 const reversed=buildComparison(g70,gt,75);
 assert.equal(reversed.a.key,'vehicle:g70-33t');assert.ok(Math.abs(reversed.a.peakKW-cmp.b.peakKW)<1e-9);
});

test('v3.5 comparison handles a generic engine without a vehicle model and picks a different default',()=>{
 const generic=catalogEntry(CATALOG.find(x=>x.key==='engine:v8c'));
 const s=summary(generic,75);
 assert.ok(s.curve.length>5&&s.peakKW>0&&s.peakNm>0);
 assert.equal(s.accel,null);assert.equal(s.fuel,null);assert.equal(s.topKmh,null);
 const cmp=buildComparison(generic,catalogEntry(CATALOG.find(x=>x.key==='vehicle:mustang-gt')),75);
 assert.equal(cmp.a.accel,null);assert.ok(cmp.b.accel&&cmp.b.accel.seconds>0);
 const cur=currentEntry({engine:ENGINES.find(e=>e.id==='i4'),selectedVehicle:null});
 assert.equal(cur.key,'engine:i4');assert.equal(cur.profile,null);
 const realCur=currentEntry({engine:vehicleEngine(findVehicle('elantra-n')),selectedVehicle:findVehicle('elantra-n')});
 assert.equal(realCur.key,'vehicle:elantra-n');
 const d=defaultCompareKey('vehicle:elantra-n');assert.notEqual(d,'vehicle:elantra-n');assert.ok(CATALOG.some(x=>x.key===d));
 assert.equal(summary(null),null);
});

test('v3.5 exhaust tuning preferences persist safely in localStorage',()=>{
 const store=memory();
 assert.deepEqual(readExhaustTuning(store),{preset:'stock',popIntensity:.35,balance:.5});
 writeExhaustTuning(store,{preset:'track',popIntensity:1,balance:0});
 assert.equal(store.data[EXHAUST_STORAGE_KEY],JSON.stringify({preset:'track',popIntensity:1,balance:0}));
 assert.deepEqual(readExhaustTuning(store),{preset:'track',popIntensity:1,balance:0});
 store.setItem(EXHAUST_STORAGE_KEY,JSON.stringify({preset:'warp',popIntensity:5,balance:NaN}));
 assert.deepEqual(readExhaustTuning(store),{preset:'stock',popIntensity:1,balance:.5});
 store.setItem(EXHAUST_STORAGE_KEY,'not json');
 assert.deepEqual(readExhaustTuning(store),{preset:'stock',popIntensity:.35,balance:.5});
 assert.deepEqual(readExhaustTuning(null),{preset:'stock',popIntensity:.35,balance:.5});
 const broken={getItem(){throw new Error('x');},setItem(){throw new Error('x');}};
 assert.doesNotThrow(()=>writeExhaustTuning(broken,{preset:'sport'}));
 assert.deepEqual(readExhaustTuning(broken),{preset:'stock',popIntensity:.35,balance:.5});
});
