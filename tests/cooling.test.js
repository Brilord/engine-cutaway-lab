import test from 'node:test';
import assert from 'node:assert/strict';
import {initialCooling,stepCooling,thermalDerate,coolingCapacity} from '../src/core/engine/cooling.js';
import {defaultTune,initialBench} from '../src/core/sim/bench.js';
import {findVehicle,vehicleEngine,VEHICLE_PROFILES} from '../src/core/data/vehicleProfiles.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
const engine=vehicleEngine(findVehicle('elantra-n')),spec=getSpec(engine),p={rpm:3800,combustion:true},r={thermalKW:350},o={kw:105},dt=.1;
const warm=()=>({...initialCooling(100),blockTemp:110,thermostat:1,fan:1});
function run(s,t,steps=200){for(let i=0;i<steps;i++)s=stepCooling(s,s.coolant,p,r,o,spec,t,dt);return s;}
test('two-node cooling accounts for energy, heat rejection and radiator outlet temperature',()=>{
 for(const profile of VEHICLE_PROFILES){
  const s=getSpec(vehicleEngine(profile)),cap=coolingCapacity(s);assert.ok(cap.block>0&&cap.coolant>0);
  let state=warm();
  for(let i=0;i<1000;i++){
   state=stepCooling(state,state.coolant,p,r,o,s,{...defaultTune(),roadSpeed:20},dt);
   assert.ok(Math.abs(state.energyResidualKJ)<1e-8);
   assert.ok(state.radiatorOutlet<=state.coolant+.5);
   assert.ok(state.rejectedKW>=0&&state.radiatorLpm<=state.pumpLpm+1e-9);
  }
 }
});
test('thermostat, pump, fan and vehicle airflow change the actual heat balance',()=>{
 const tune=defaultTune(),base=warm(),normal=run(base,{...tune,roadSpeed:25});
 const failedPump=run(base,{...tune,roadSpeed:25,pumpEfficiency:0});
 const stuckThermostat=run(base,{...tune,roadSpeed:25,thermostatMode:'closed'});
 const stationary=run(base,{...tune,roadSpeed:0});
 assert.ok(normal.coolant<failedPump.coolant&&normal.blockTemp<failedPump.blockTemp);
 assert.equal(failedPump.pumpLpm,0);assert.equal(failedPump.rejectedKW,0);
 assert.ok(stuckThermostat.thermostat<.01&&stuckThermostat.coolant>normal.coolant);
 assert.ok(normal.coolant<stationary.coolant);
 const cold=run(initialCooling(25),tune,10);assert.ok(cold.thermostat<.05&&cold.fan<.05);
 const manual=run(warm(),{...tune,fanMode:'manual',cooling:0},40);assert.ok(manual.fan<.01);
});
test('hot ambient reduces cooling and hot shutdown has after-run flow and a protective latch',()=>{
 const base=warm(),normal=run(base,{...defaultTune(),roadSpeed:20,ambientC:5}),hot=run(base,{...defaultTune(),roadSpeed:20,ambientC:45});
 assert.ok(hot.coolant>normal.coolant);
 const stopped=stepCooling(base,base.coolant,{rpm:0,combustion:false},{thermalKW:0},{kw:0},spec,defaultTune(),.1);
 assert.ok(stopped.afterRun&&stopped.pumpLpm>0&&stopped.heatKW===0);
 assert.ok(thermalDerate(130,160)<thermalDerate(100,110));
 const hotState={...warm(),coolant:151,blockTemp:206},cut=stepCooling(hotState,151,p,r,o,spec,defaultTune(),.01);assert.equal(cut.shutdown,true);
 const sim=initialSimulation(engine);sim.bench={...initialBench(),coolant:151,thermal:cut};sim.power={...sim.power,rpm:1500,combustion:true,phase:'running'};
 const result=stepSimulation(sim,{engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'single',boostLimit:1,tune:defaultTune()},.01);
 assert.equal(result.power.combustion,false);assert.equal(result.output.kw,0);assert.equal(result.bench.thermal.shutdown,true);
});
