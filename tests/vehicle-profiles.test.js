import test from 'node:test';
import assert from 'node:assert/strict';
import {VEHICLE_PROFILES,vehicleEngine,interpolateTorque,findVehicle,LB_KG} from '../src/core/data/vehicleProfiles.js';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {vehicleSpec,advanceVehicle,initialVehicle} from '../src/core/drivetrain/vehicle.js';
import {gearRatio,speedAtRPM,gearCount} from '../src/core/drivetrain/transmission.js';
import {runVehicleBenchmark} from '../src/core/analysis/vehicleBenchmark.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('model-specific curb weights are not inferred from engine displacement; added payload reaches the actual solver',()=>{
 const weights=[3296*LB_KG,1725,4096*LB_KG,1995,3097*LB_KG,1435,3940*LB_KG,1270,3851*LB_KG];assert.equal(VEHICLE_PROFILES.length,9);
 VEHICLE_PROFILES.forEach((p,i)=>{const s=getSpec(vehicleEngine(p)),v=vehicleSpec(s,false,75);near(v.curbMass,weights[i]);near(v.mass,weights[i]+75);near(v.radius,p.radius);assert.equal(v.layout,p.layout);assert.ok(p.sources.every(s=>s[1].startsWith('https://')));});
 const p=findVehicle('mustang-gt'),spec=getSpec(vehicleEngine(p));
 const s={...initialVehicle(),speed:10,gear:2},config={spec,power:{rpm:4000,combustion:true},output:{kw:100,torque:320},selector:'D',ignition:true,throttle:1,brake:0};
 assert.ok(advanceVehicle(s,{...config,tune:{payloadKg:0}},.01).speed>advanceVehicle(s,{...config,tune:{payloadKg:400}},.01).speed);
});
test('generic inline two motorcycle mass and hybrid truck geometry no longer use passenger-car defaults',()=>{
 const s=getSpec(ENGINES.find(e=>e.id==='i2')),v=vehicleSpec(s);assert.ok(v.mass<350);
 const h=getSpec(ENGINES.find(e=>e.id==='hybrid_truck')),hv=vehicleSpec(h,true);assert.equal(hv.layout,'RWD');assert.ok(hv.wheelbase>4);
});
test('vehicle-specific gear ratios preserve documented dual output reductions; Chiron total ratios reproduce reference speeds',()=>{
 const hy=vehicleSpec(getSpec(vehicleEngine(findVehicle('elantra-n'))));
 assert.equal(gearCount(hy),8);near(gearRatio(1,hy),3.714*3.8);near(gearRatio(3,hy),2.174*2.714);near(gearRatio(7,hy),.878*2.714);
 for(let g=2;g<=8;g++)assert.ok(gearRatio(g,hy)<gearRatio(g-1,hy));
 const bug=vehicleSpec(getSpec(vehicleEngine(findVehicle('chiron'))));
 [90,150,200,260,320,390,420].forEach((speed,i)=>near(speedAtRPM(6700,i+1,bug),speed));
 assert.equal(bug.transmission.overallOnly,true);
 const ford=vehicleSpec(getSpec(vehicleEngine(findVehicle('mustang-gt'))));assert.equal(gearCount(ford),10);near(gearRatio(10,ford),.636*3.55);
});
test('interpolated engine curves cannot exceed documented torque or power peaks',()=>{
 for(const p of VEHICLE_PROFILES){for(let rpm=400;rpm<=p.dimensions.maxRPM;rpm+=50){const t=interpolateTorque(p,rpm);assert.ok(t>=0&&t<=p.peakNm+1e-7);assert.ok(t*rpm*Math.PI/30/1000<=p.peakKW+1e-7);}near(interpolateTorque(p,p.ratedRPM)*p.ratedRPM*Math.PI/30/1000,p.peakKW,.001);}
});
test('benchmark computes reproducible, payload-sensitive time rather than copying reference',()=>{
 for(const p of VEHICLE_PROFILES){const a=runVehicleBenchmark(p,75),b=runVehicleBenchmark(p,75),heavy=runVehicleBenchmark(p,375);assert.ok(a.seconds>0&&a.seconds<45);near(a.seconds,b.seconds);near(a.errorPercent,100*(a.seconds/p.benchmark.seconds-1));assert.ok(heavy.seconds>a.seconds,p.id);assert.ok(a.points.length>1);}
});
test('Prius uses combined power cap, finite battery energy and recoverable brake work',()=>{
 const p=findVehicle('prius-le'),engine=vehicleEngine(p),spec=getSpec(engine),v=vehicleSpec(spec),dt=.01;
 const c={engine,ignition:true,selector:'D',targetRPM:6000,throttle:1,brake:0,mode:'auto',load:.2,turboType:'none',boostLimit:0,tune:{...defaultTune(),payloadKg:75}};
 let s=initialSimulation(engine),assist=0,regen=0;
 for(let i=0;i<1600;i++){const previous=s;s=stepSimulation(s,{...c,brake:i>=1100?1:0},dt);const x=s.vehicle;assert.ok(x.systemInputKW<=p.powerSplit.systemKW+1e-6);assert.ok(x.batterySOC>=30&&x.batterySOC<=80);assert.ok(x.motorAssistKW<=p.powerSplit.dischargeKW+1e-6);assert.ok(x.regenKW+x.engineChargeKW<=p.powerSplit.chargeKW+1e-6);assert.ok(x.wheelKW<=(s.output.kw+x.motorAssistKW)*v.efficiency+1e-5);near(x.batterySOC,Math.min(80,Math.max(30,previous.vehicle.batterySOC+(x.regenKW+x.engineChargeKW-x.motorAssistKW/.9)*dt/(3600*p.powerSplit.batteryKWh)*100)),1e-6);assist+=x.motorAssistKW;regen+=x.regenKW;}
 assert.ok(assist>0&&regen>0);assert.equal(v.transmission.kind,'converter');assert.equal(gearCount(v),6);assert.ok(s.vehicle.gear>=1&&s.vehicle.gear<=6);
});
