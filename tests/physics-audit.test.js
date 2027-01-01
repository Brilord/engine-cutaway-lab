import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {initialVehicle,advanceVehicle,vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {shaftRPM,selectGear,planTransmission} from '../src/core/drivetrain/transmission.js';
import {kineticEnergy,integrateLongitudinal,powerLimitedForce} from '../src/core/drivetrain/longitudinal.js';
import {advanceClock} from '../src/runtime.js';
import {BATTERY_KWH} from '../src/core/drivetrain/power.js';

const i4=ENGINES.find(e=>e.id==='i4');
const config=(engine=i4,overrides={})=>({engine,ignition:true,selector:'D',targetRPM:getSpec(engine).maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'single',boostLimit:1,tune:defaultTune(),...overrides});
function run(s,c,seconds,step=.05){for(let t=0;t<seconds-1e-9;t+=step)s=stepSimulation(s,c,Math.min(step,seconds-t));return s;}
const approx=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,`${a} differs from ${b} by more than ${tol}`);

test('exact stopping integration excludes time after coming to rest',()=>{
 const k=integrateLongitudinal(1,-2000,1000,1);approx(k.speed,0);approx(k.distance,.25);
});
test('power limit conserves work even from standstill',()=>{
 for(const speed of [0,.2,10,40]){const F=powerLimitedForce(50000,50000,speed,1500,.1);const k=integrateLongitudinal(speed,F,1500,.1);assert.ok(F*k.distance<=5000+1e-7);}
});
test('wheel torque is not multiplied by accelerator twice',()=>{
 const spec=getSpec(i4),s={...initialVehicle(),speed:12},base={spec,power:{rpm:3500,combustion:true},output:{kw:50,torque:150},selector:'D',ignition:true,brake:0};
 const tx={gear:2,shiftTime:0,shiftCooldown:0};
 const half=advanceVehicle(s,{...base,throttle:.5,transmission:tx},.01),full=advanceVehicle(s,{...base,throttle:1,transmission:tx},.01);
 approx(half.driveForce,full.driveForce);
});
test('gear decisions have hysteresis, cooldown and no immediate reversal',()=>{
 const spec=getSpec(i4),v=vehicleSpec(spec);
 for(const throttle of [0,.25,.5,.75,1])for(let g=1;g<=v.gears.length;g++)for(let speed=1;speed<80;speed+=.5){
  const s={...initialVehicle(),speed,gear:g};const n=selectGear(s,v,spec,throttle);
  if(n!==g){const tx=planTransmission(s,v,spec,throttle,'D',.01);assert.equal(tx.gear,n);assert.ok(tx.shiftCooldown>0);assert.equal(selectGear({...s,...tx},v,spec,throttle),n);assert.notEqual(selectGear({...s,gear:n,shiftTime:0,shiftCooldown:0},v,spec,throttle),g);}
 }
});
test('real driving: acceleration, upshift, fuel cut coast, braking and no reverse',()=>{
 const c=config();let s=initialSimulation(i4),gears=new Set();
 for(let i=0;i<600;i++){s=stepSimulation(s,c,.05);gears.add(s.vehicle.gear);assert.ok(s.vehicle.wheelKW<=s.output.kw*.88+1e-5);}
 assert.ok(s.vehicle.speed>15);assert.ok(gears.size>1);assert.ok(s.vehicle.distance>100);
 const before=s.vehicle.speed;let coast=run(s,{...c,throttle:0},1);assert.ok(coast.vehicle.speed<before);assert.equal(coast.rates.fuelLph,0);
 const braked=run(s,{...c,brake:1},1);assert.ok(braked.vehicle.speed<coast.vehicle.speed);assert.equal(braked.vehicle.driveForce,0);
 const stop=run(braked,{...c,brake:1},20);assert.equal(stop.vehicle.speed,0);assert.ok(stop.vehicle.brakeEnergy>0);const stopped=run(stop,{...c,brake:1},1);approx(stop.vehicle.distance,stopped.vehicle.distance);approx(stop.vehicle.brakeEnergy,stopped.vehicle.brakeEnergy);
});
test('lower Drive rev ceiling limits road speed and changes shift schedule',()=>{
 const normal=run(initialSimulation(i4),config(),35),limited=run(initialSimulation(i4),config(i4,{targetRPM:2200}),35);
 assert.ok(normal.vehicle.speed>limited.vehicle.speed);assert.ok(limited.power.rpm<=2300);
});
test('neutral revs independently and dynamometer brake affects engine motion',()=>{
 const c=config(i4,{selector:'N',targetRPM:5000});const n=run(initialSimulation(i4),c,5);assert.equal(n.vehicle.speed,0);assert.ok(n.power.rpm>3000);const d=run(initialSimulation(i4),{...c,tune:{...c.tune,brake:.5}},5);assert.ok(d.power.rpm<n.power.rpm);
});
test('hybrid bus is energy balanced, generator stays within crank output, brakes cut traction',()=>{
 const e=ENGINES.find(x=>x.hybrid),c=config(e);let s=initialSimulation(e);
 for(let i=0;i<1200;i++){const prev=s;s=stepSimulation(s,c,.01);
  approx(s.power.generatorKW,s.power.engineKW*.9);assert.ok(s.power.engineKW<=s.output.availableKW+1e-7);assert.ok(s.power.generatorKW<=s.output.kw*.9+1e-7);
  approx(s.power.batteryKW,s.power.motorKW/.9+s.power.starterKW-s.power.generatorKW);
  approx(s.power.soc,prev.power.soc-s.power.batteryKW*.01/(3600*BATTERY_KWH)*100,1e-7);
  assert.ok(s.vehicle.wheelKW<=s.power.motorKW*.88+1e-6);
 }
 assert.ok(s.vehicle.speed>5);const b=stepSimulation(s,{...c,brake:1},.01);assert.equal(b.vehicle.driveForce,0);assert.equal(b.power.motorKW,0);
});
test('all engine presets stay finite through drive, coast and braking',()=>{
 for(const e of ENGINES){let s=initialSimulation(e),c=config(e);s=run(s,c,3);s=run(s,{...c,throttle:0},1);s=run(s,{...c,brake:1},3);
 for(const value of [s.power.rpm,s.vehicle.speed,s.vehicle.distance,s.vehicle.brakeTemp,s.output.kw,s.bench.coolant,s.rates.fuelLph,s.power.soc])assert.ok(Number.isFinite(value)&&value>=0,e.id);
 }
});
test('fixed step simulation is insensitive to normal timer partitioning',()=>{
 const c=config(),a=run(initialSimulation(i4),c,5,.05),b=run(initialSimulation(i4),c,5,.01);approx(a.vehicle.speed,b.vehicle.speed);approx(a.power.rpm,b.power.rpm);approx(a.meter.fuelL,b.meter.fuelL);
 let carry=0,ticks=0;for(const dt of [.013,.017,.031,.039]){const n=advanceClock(carry,dt);carry=n.carry;ticks+=n.ticks;}assert.equal(ticks,10);approx(carry,0);
});
test('two-stroke oil consumption follows declared two-percent ratio',()=>{
 const e=ENGINES.find(e=>e.twoStroke),s=run(initialSimulation(e),config(e,{selector:'N'}),2);assert.ok(s.rates.fuelLph>0);approx(s.rates.oilMlph,s.rates.fuelLph*20);
});

test('startup and cranking snapshots contain no nonfinite power or thermal readings',()=>{const c=config();let s=initialSimulation(i4);for(let i=0;i<100;i++){s=stepSimulation(s,c,.01);for(const section of [s.power,s.output,s.bench,s.vehicle,s.rates])for(const [key,value] of Object.entries(section))if(typeof value==='number')assert.ok(Number.isFinite(value),key+' must be finite during startup');}});
