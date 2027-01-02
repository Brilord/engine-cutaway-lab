import test from 'node:test';
import assert from 'node:assert/strict';
import {HYBRID_PRESETS} from '../src/core/drivetrain/hybridPresets.js';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const config=(engine,overrides={})=>({engine,ignition:true,selector:'D',targetRPM:getSpec(engine).maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'single',boostLimit:1,tune:defaultTune(),...overrides});
test('seven unique hybrid presets share catalog and drivetrain ratings',()=>{
 assert.equal(HYBRID_PRESETS.length,8);
 assert.equal(new Set(HYBRID_PRESETS.map(p=>p.engine.id)).size,8);
 for(const {engine,profile} of HYBRID_PRESETS){
  assert.ok(ENGINES.includes(engine));const s=getSpec(engine),v=vehicleSpec(s,true);
  assert.equal(s.hybridProfile,profile);assert.equal(v.mass,profile.mass);assert.equal(v.motorRatio,profile.motorRatio);assert.equal(v.motorNm,profile.motorNm);assert.ok(s.cc>0);
 }
});
test('all series hybrid presets respect energy conservation and profile-specific ratings while driving',()=>{
 for(const {engine,profile:p} of HYBRID_PRESETS.filter(x=>!x.profile.parallel)){
  let s=initialSimulation(engine);const c=config(engine);
  for(let i=0;i<800;i++){
   const old=s;s=stepSimulation(s,c,.01);const x=s.power;
   assert.ok(Number.isFinite(s.vehicle.speed),engine.id);
   assert.ok(x.motorKW<=p.motorKW+1e-7&&x.generatorKW<=p.generatorKW+1e-7);
   assert.ok(x.engineKW<=s.output.availableKW+1e-7);
   assert.ok(x.batteryKW<=p.dischargeKW+1e-7&&x.batteryKW>=-p.chargeKW-1e-7);
   near(x.batteryKW,x.motorKW/.9+x.starterKW-x.generatorKW);
   near(x.soc,old.power.soc-x.batteryKW*.01/(3600*p.batteryKWh)*100);
   assert.ok(s.vehicle.wheelKW<=x.motorKW*.88+1e-6);
  }
  assert.ok(s.vehicle.speed>3,engine.id+' accelerates');
  s=stepSimulation(s,{...c,brake:1},.01);assert.equal(s.vehicle.driveForce,0);assert.equal(s.power.motorKW,0);
 }
});
test('EV mode and charge mode work across every series hybrid profile',()=>{
 for(const {engine} of HYBRID_PRESETS.filter(x=>!x.profile.parallel)){
  let s=initialSimulation(engine);const ev=config(engine,{mode:'ev'});
  for(let i=0;i<400;i++)s=stepSimulation(s,ev,.01);
  assert.equal(s.power.rpm,0);assert.equal(s.power.generatorKW,0);assert.ok(s.vehicle.speed>0&&s.power.soc<65);
  let charge=initialSimulation(engine);const c=config(engine,{mode:'charge',selector:'N',throttle:0,load:0});
  for(let i=0;i<800;i++)charge=stepSimulation(charge,c,.01);
  assert.ok(charge.power.combustion&&charge.power.generatorKW>0&&charge.power.soc>65,engine.id+' charge');
 }
});
