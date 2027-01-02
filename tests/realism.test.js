import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES,valveLift,cylinderState,cylinders} from '../src/core/engine/engine.js';
import {getSpec,consumption} from '../src/core/sim/consumption.js';
import {airCharge,cycleParameters,cylinderPressure,cylinderVolume,cycleTrace,peakPressure,knockRisk} from '../src/core/engine/combustion.js';
import {defaultTune,initialBench,tunedOutput} from '../src/core/sim/bench.js';
import {roadConditions,tractionCapacity,tractiveForce,brakeFade} from '../src/core/drivetrain/traction.js';
import {vehicleSpec,initialVehicle,advanceVehicle,REGEN_EFF} from '../src/core/drivetrain/vehicle.js';
import {couplingState} from '../src/core/drivetrain/transmission.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
const i4=ENGINES.find(e=>e.id==='i4'),spec=getSpec(i4),p={rpm:3000,combustion:true},tune=defaultTune();
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
const config=(engine=i4,options={})=>({engine,ignition:true,selector:'D',targetRPM:getSpec(engine).maxRPM,throttle:1,brake:0,mode:'ev',load:.2,turboType:'single',boostLimit:1,tune:defaultTune(),...options});
function run(s,c,seconds){for(let i=0;i<seconds*100;i++)s=stepSimulation(s,c,.01);return s;}
test('physical clearance and swept volume reproduce specified compression ratio',()=>{
 for(const e of ENGINES.filter(e=>!e.rotary)){const s=getSpec(e),min=cylinderVolume(s,0),max=cylinderVolume(s,s.twoStroke?2*Math.PI:Math.PI);near(max/min,s.compression);near(max-min,s.cc/s.cylinders);}
});
test('pressure cycle is positive, periodic, responsive to boost, and firing pressure exceeds motoring',()=>{
 const rates=consumption(i4,p,1),fired=cycleParameters(spec,p,rates,tune,90),boosted=cycleParameters(spec,p,consumption(i4,p,1,.001,1),tune,90);
 const coast={rpm:3000,combustion:false,fuelCut:true},motored=cycleParameters(spec,coast,consumption(i4,coast,0),tune);
 const points=cycleTrace(spec,fired);
 near(points[0].pressure,points.at(-1).pressure);
 assert.ok(points.every(q=>Number.isFinite(q.pressure)&&q.pressure>0));
 assert.ok(peakPressure(spec,boosted)>peakPressure(spec,fired));
 assert.ok(peakPressure(spec,fired)>peakPressure(spec,motored));
 assert.ok(cylinderPressure(spec,1.9*Math.PI,fired)<cylinderPressure(spec,2*Math.PI*1.99,fired));
});
test('fuel cut pumps air without burning fuel or oxygen; high rpm changes volumetric efficiency',()=>{
 const r=consumption(i4,{rpm:3000,combustion:false,fuelCut:true},0);
 assert.equal(r.fuelKgph,0);assert.equal(r.oxygenKgph,0);assert.ok(r.airKgph>0);
 assert.ok(airCharge(spec,3500,1).ve>airCharge(spec,7000,1).ve);
 assert.ok(airCharge(spec,3500,1).manifoldBar>airCharge(spec,3500,0).manifoldBar);
});
test('advanced timing, boost and hot coolant increase knock index and derate engine',()=>{
 const a=airCharge(spec,4000,1,1.5),mild=knockRisk(spec,a,tune,90),bad=knockRisk(spec,a,{...tune,timing:15},125);
 assert.ok(bad>mild);
 const r=consumption(i4,p,1,.001,1.5);
 assert.ok(tunedOutput(i4,p,r,1,spec,{...tune,timing:15},{...initialBench(),coolant:125},'single').kw<tunedOutput(i4,p,r,1,spec,tune,initialBench(),'single').kw);
});
test('front axle unloads under acceleration, AWD has more available traction, ice reduces grip',()=>{
 const v=vehicleSpec(spec),front=roadConditions(v,{driveLayout:'FWD'}),rear=roadConditions(v,{driveLayout:'RWD'}),all=roadConditions(v,{driveLayout:'AWD'});
 assert.ok(tractionCapacity(v,front,5)<tractionCapacity(v,front,0));assert.ok(tractionCapacity(v,rear,5)>tractionCapacity(v,rear,0));assert.ok(tractionCapacity(v,all,5)>tractionCapacity(v,front,5));
 assert.ok(tractionCapacity(v,roadConditions(v,{roadSurface:'ice'}),0)<tractionCapacity(v,front,0));
 assert.ok(tractiveForce(1000,500,false).force<tractiveForce(1000,500,true).force);
});
test('road slope and tire grip change actual vehicle acceleration, brake fade changes stopping force',()=>{
 const s={...initialVehicle(),speed:12,gear:2},base={spec,power:{rpm:3500,combustion:true},output:{kw:100,torque:250},selector:'D',ignition:true,throttle:1,brake:0};
 const dry=advanceVehicle(s,{...base,tune:{roadSurface:'dry'}},.01),ice=advanceVehicle(s,{...base,tune:{roadSurface:'ice'}},.01);
 assert.ok(dry.speed>ice.speed);assert.ok(ice.tractionLimited);
 const up=advanceVehicle(s,{...base,tune:{roadGrade:12}},.01),down=advanceVehicle(s,{...base,tune:{roadGrade:-12}},.01);assert.ok(down.speed>up.speed);
 const cold=advanceVehicle(s,{...base,brake:1},.01),hot=advanceVehicle({...s,brakeTemp:750},{...base,brake:1},.01);
 assert.ok(brakeFade(750)<brakeFade(25));assert.ok(cold.brakeForce>hot.brakeForce);
});
test('launch coupling progresses to lock-up; shift disengages coupling',()=>{
 const v=vehicleSpec(spec),stationary=couplingState(initialVehicle(),v,spec,1,'D',1,.01);
 assert.equal(stationary.lock,0);assert.ok(stationary.target>800);
 const moving={...initialVehicle(),speed:25,gear:3,converterLock:.95},locked=couplingState(moving,v,spec,.5,'D',3,.01);
 assert.ok(locked.lock>=.95);assert.ok(couplingState(moving,v,spec,.5,'D',3,.01,.2).lock<locked.lock);
});
test('regenerative braking closes DC bus energy balance and cannot exceed mechanical braking work',()=>{
 for(const e of ENGINES.filter(e=>e.hybrid&&!getSpec(e).hybridProfile?.parallel)){
  const c=config(e),h=getSpec(e).hybridProfile;let s=run(initialSimulation(e),c,6);
  const before=s.power.soc;let recovered=0;
  for(let i=0;i<100;i++){const old=s;s=stepSimulation(s,{...c,brake:.7},.01);const x=s.power,dist=s.vehicle.distance-old.vehicle.distance;
   near(x.batteryKW,x.motorKW/.9+x.starterKW-x.generatorKW-x.regenKW);
   near(x.soc,old.power.soc-x.batteryKW*.01/(3600*h.batteryKWh)*100);
   assert.ok(x.regenKW<=h.chargeKW+1e-7);assert.ok(x.regenKW*.01*1000<=s.vehicle.regenForce*dist*REGEN_EFF+1e-7);
   recovered+=x.regenKW*.01;
  }
  assert.ok(recovered>0,e.id);assert.ok(s.power.soc>before,e.id);
  const full={...s,power:{...s.power,soc:100}};const b=stepSimulation(full,{...c,brake:1},.01);assert.equal(b.power.regenKW,0);assert.ok(b.vehicle.brakeForce>=0);
  const disabled=stepSimulation(s,{...c,brake:1,tune:{...c.tune,regen:false}},.01);assert.equal(disabled.power.regenKW,0);
 }
});
test('all non-rotary presets produce finite cycle traces at idle and redline',()=>{
 for(const e of ENGINES){const s=getSpec(e);for(const rpm of [800,s.maxRPM]){const x={rpm,combustion:true},r=consumption(e,x,1,.001,1),param=cycleParameters(s,x,r,tune);assert.ok(cycleTrace(s,param).every(q=>Number.isFinite(q.pressure)&&q.pressure>=0));}}
});

test('valve overlap exists near exhaust TDC and intake cam advance changes lift',()=>{
 const c=cylinders(i4)[0],overlap=cylinderState(2*Math.PI,c);
 assert.ok(overlap.intake>0&&overlap.exhaust>0);
 assert.ok(cylinderState(350*Math.PI/180,c,10).intake>cylinderState(350*Math.PI/180,c,0).intake);
 assert.equal(valveLift(0,348,580),0);
});
