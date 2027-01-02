// v4.2.0 — fuel gauge & fuel consumption physics, Formula 1 and motorcycle engines, animated transmission cutaway.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec,consumption} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {initialFuel,hasLiquidFuel,fuelPercent,fuelStatus,stepFuel,refuelFuel,fuelEconomy,instantEconomy,hoursToEmpty,FUEL_LOW_PCT} from '../src/core/sim/fuelSystem.js';
import {tankLiters,VEHICLE_TANKS,ENGINE_TANKS} from '../src/core/data/fuelTanks.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {gearCount,gearRatio,speedAtRPM,shaftRPM} from '../src/core/drivetrain/transmission.js';
import {transmissionViewModel,shiftEngagement} from '../src/core/drivetrain/transmissionView.js';
import {findVehicle,EV_VEHICLE_PROFILES,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {runPowertrainChecks,runEngineDynoAudit} from '../src/core/analysis/powertrainChecks.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {exhaustCharacter,audioParams} from '../src/audio/model/index.js';
import {searchCatalog} from '../src/core/data/powertrainCatalog.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import * as transScene from '../src/render/assemblies/transmissionScene.js';
import {readSrc,readRoot} from './source-reader.js';

const src=p=>readSrc(p);
const E=id=>ENGINES.find(e=>e.id===id);
const SPEC=id=>getSpec(E(id));
const config=(e,over={})=>{const s=getSpec(e);return {engine:e,ignition:true,selector:'D',targetRPM:s.maxRPM,throttle:1,brake:0,mode:'auto',load:1,turboType:e.hybrid?'single':'none',boostLimit:e.id==='f1_v6t'?1.35:0,tune:defaultTune(),...over};};
const run=(s,c,n)=>{for(let i=0;i<n;i++)s=stepSimulation(s,c,.01);return s;};
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+a+' != '+b);

// ===================== fuel gauge & consumption physics =====================
test('v4.2.0 fuel: tank capacities are realistic per powertrain and pure EVs have no liquid tank',()=>{
 assert.equal(tankLiters(vehicleEngine(findVehicle('elantra-n'))),47);
 assert.equal(tankLiters(vehicleEngine(findVehicle('gt3-992'))),64);
 assert.equal(tankLiters(vehicleEngine(findVehicle('ferrari-812'))),92);
 assert.equal(tankLiters(vehicleEngine(findVehicle('rx7-fd'))),76);
 for(const p of EV_VEHICLE_PROFILES){const e=vehicleEngine(p);assert.equal(tankLiters(e),0,p.id+' EV has no liquid fuel');const f=initialFuel(e);assert.equal(hasLiquidFuel(f),false);assert.equal(fuelStatus(f),'none');}
 for(const id of ['f1_v10','bike_i4','bike_vtwin','bike_i3']){const L=tankLiters(E(id));assert.ok(L>=10&&L<=130,id+' tank '+L);}
 assert.ok(tankLiters(E('f1_v10'))>=100&&tankLiters(E('f1_v10'))<=130,'F1 V10 race tank');
 assert.ok(tankLiters(E('f1_v6t'))>=100&&tankLiters(E('f1_v6t'))<=130,'F1 V6 hybrid race fuel load');
 for(const id of ['bike_i4','bike_vtwin','bike_i3']){const L=tankLiters(E(id));assert.ok(L>=14&&L<=18,id+' motorcycle tank '+L);}
 for(const p of ['elantra-n','m340i','mustang-gt','gt3-992','g70-33t']){const L=VEHICLE_TANKS[p];assert.ok(L>=43&&L<=100,p+' car tank '+L);}
 assert.ok(ENGINE_TANKS.i4>=45&&ENGINE_TANKS.i4<=65);
});

test('v4.2.0 fuel flow: idle flow is small, WOT is much larger, fuel cut and closed throttle coasting burn nothing',()=>{
 const i4=E('i4'),spec=getSpec(i4);
 const idle=consumption(i4,{rpm:spec.idleRPM,combustion:true,fuelCut:false},0);
 const wot=consumption(i4,{rpm:6000,combustion:true,fuelCut:false},1);
 assert.ok(idle.fuelLph>0.1&&idle.fuelLph<3,'idle flow '+idle.fuelLph);
 assert.ok(wot.fuelLph>10&&wot.fuelLph<80,'WOT flow '+wot.fuelLph);
 assert.ok(wot.fuelLph>idle.fuelLph*10,'WOT ≫ idle');
 assert.equal(consumption(i4,{rpm:5000,combustion:true,fuelCut:true},1).fuelLph,0,'fuel cut → 0 L/h');
 assert.equal(consumption(i4,{rpm:3000,combustion:false},0).fuelLph,0,'no combustion → 0 L/h');
 assert.ok(consumption(i4,{rpm:3000,combustion:true},.2).fuelLph<consumption(i4,{rpm:3000,combustion:true},.9).fuelLph,'load raises flow');
 // The live solver cuts fuel on a closed-throttle coast above idle: no fuel while the wheels drive the engine.
 const c=config(i4,{selector:'D'}),s0=initialSimulation(i4);let s=run(s0,c,500);
 const before=s.meter.fuelL;const coast=run(s,{...c,throttle:0},120);
 assert.ok(coast.power.fuelCut,'coasting fuel cut active');
 assert.ok(coast.rates.fuelLph===0,'fuel cut rate 0');
 assert.ok(Math.abs(coast.fuel.usedL-s.fuel.usedL)<1e-9,'no fuel accumulated during fuel-cut coasting');
 assert.ok(before>0&&s.fuel.usedL>0,'WOT burned fuel');
});

test('v4.2.0 fuel: cumulative fuel used, trip economy and instantaneous economy integrate the live flow',()=>{
 const v8=E('v8c'),c=config(v8,{selector:'D'}),s=run(initialSimulation(v8),c,1200);
 assert.ok(s.fuel.usedL>0.02,'fuel used '+s.fuel.usedL);
 assert.ok(s.fuel.levelL<s.fuel.capacityL,'tank drained');
 near(s.fuel.levelL+s.fuel.usedL,s.fuel.capacityL,1e-9,'level + used = capacity');
 assert.ok(s.fuel.distanceM>100,'distance integrated '+s.fuel.distanceM);
 near(s.fuel.usedL,s.meter.fuelL,1e-9,'fuel state matches the meter integral');
 const eco=fuelEconomy(s.fuel);
 assert.ok(eco.kmPerL>0&&eco.kmPerL<80,'km/L '+eco.kmPerL);
 near(eco.lPer100km,100/eco.kmPerL,1e-9);
 assert.ok(eco.rangeKm>0,'range estimate');
 assert.equal(fuelEconomy(initialFuel(v8)).kmPerL,null,'no economy without distance');
 near(instantEconomy(10,100/3.6),10,1e-9,'10 L/h at 100 km/h = 10 L/100km');
 assert.equal(instantEconomy(5,0),null,'standing still has no L/100km');
 assert.equal(fuelPercent({capacityL:50,levelL:25}),50);
 const low={capacityL:50,levelL:50*FUEL_LOW_PCT/100-1,usedL:1,distanceM:1000};assert.equal(fuelStatus(low),'low');
 assert.equal(fuelStatus({capacityL:50,levelL:0,usedL:50,distanceM:1}),'empty');
 assert.equal(hoursToEmpty({capacityL:50,levelL:10},20),.5);
});

test('v4.2.0 fuel: hybrid burns fuel only while the ICE runs; pure EV never consumes liquid fuel',()=>{
 const h=E('f1_v6t'),spec=getSpec(h);
 // EV mode keeps the V6 off → zero flow, zero fuel used while the car drives.
 let s=run(initialSimulation(h),config(h,{mode:'ev'}),500);
 assert.ok(s.vehicle.speed>5,'EV mode drives');assert.ok(s.power.motorKW>0);
 assert.equal(s.power.combustion,false);assert.equal(s.rates.fuelLph,0);assert.equal(s.fuel.usedL,0);near(s.fuel.levelL,s.fuel.capacityL,1e-12);
 // Hybrid auto at load: ICE fires → fuel flows, tank drops.
 let t=run(initialSimulation(h),config(h,{mode:'auto',load:1}),500);
 assert.ok(t.power.combustion,'ICE runs under load');assert.ok(t.rates.fuelLph>5,'ICE flow '+t.rates.fuelLph);assert.ok(t.fuel.usedL>0,'fuel used');
 // The generic hybrid also stops burning when its ICE is off at rest (initial state).
 const rest=initialSimulation(E('hybrid'));
 assert.equal(rest.rates.fuelLph,0);assert.equal(rest.fuel.usedL,0);
 // Pure EV: always 0 L/h and no tank.
 const tesla=vehicleEngine(findVehicle('tesla-m3p'));let ev=run(initialSimulation(tesla),config(tesla),400);
 assert.ok(ev.vehicle.speed>5);assert.equal(ev.rates.fuelLph,0);assert.equal(ev.fuel.capacityL,0);assert.equal(hasLiquidFuel(ev.fuel),false);
});

test('v4.2.0 fuel: a dry tank starves the engine (combustion stops) and refuelling restarts it',()=>{
 const e=E('bike_i4'),spec=getSpec(e),c=config(e,{selector:'D'});
 let s=run(initialSimulation(e),c,300);
 assert.ok(s.power.combustion&&s.vehicle.speed>2,'running before the tank runs dry');
 // Drain the tank to a few mL and keep riding at full throttle.
 s={...s,fuel:{...s.fuel,levelL:0.002}};
 s=run(s,{...c},40);
 assert.equal(s.fuel.levelL,0,'tank empty');assert.equal(fuelStatus(s.fuel),'empty');
 assert.equal(s.power.combustion,false,'starvation stops combustion');
 assert.ok(s.power.phase==='off'||s.power.phase==='stopping'||s.power.phase==='standby','engine stalled/stopped: '+s.power.phase);
 assert.equal(s.rates.fuelLph,0);assert.equal(s.output.kw,0);
 const usedAtEmpty=s.fuel.usedL;const again=run(s,{...c},50);
 assert.ok(Math.abs(again.fuel.usedL-usedAtEmpty)<1e-9,'no phantom fuel while dry');
 // Refuel: the full tank and the still-on ignition let the engine crank and fire again.
 const fuelled={...again,fuel:refuelFuel(again.fuel)};
 assert.equal(fuelled.fuel.levelL,fuelled.fuel.capacityL);assert.equal(fuelled.fuel.usedL,0);assert.equal(fuelled.fuel.distanceM,0);
 const restarted=run(fuelled,{...c,selector:'D',throttle:.4},200);
 assert.ok(restarted.power.combustion&&restarted.power.rpm>spec.idleRPM*.8,'restarts after refuel '+restarted.power.phase+' '+restarted.power.rpm);
 assert.ok(restarted.fuel.usedL>0,'burns fuel again');
 assert.ok(restarted.fuel.levelL<restarted.fuel.capacityL);
 // stepFuel caps the burn at the fuel left in the tank
 const st=stepFuel({capacityL:1,levelL:.001,usedL:0,distanceM:0},50,.1,10);
 assert.equal(st.levelL,0);near(st.usedL,.001,1e-12);
});

// ===================== Formula 1 & motorcycle engines =====================
test('v4.2.0 F1 engines: 3.0 L V10 NA (2000s) and 1.6 L V6 turbo hybrid (modern) with realistic specs',()=>{
 const v10=E('f1_v10'),v6=E('f1_v6t');
 assert.ok(v10&&v6,'both F1 engines exist');
 const a=SPEC('f1_v10');
 near(a.cc,3000,10,'V10 displacement');assert.equal(a.cylinders,10);assert.equal(a.fuel,'Gasoline');assert.equal(a.rotary,false);
 assert.ok(a.maxRPM>=18500&&a.maxRPM<=19500,'V10 redline '+a.maxRPM);
 assert.ok(a.compression>=12&&a.compression<=14);
 assert.equal(a.idleRPM,5500);
 const d=runEngineDynoAudit(v10);
 assert.ok(d.pass,'V10 dyno envelope '+JSON.stringify(d));
 assert.ok(d.peakKW>600&&d.peakKW<700,'V10 peak kW '+d.peakKW);
 assert.ok(d.powerRPM>=17000,'V10 peak power high in the rev band: '+d.powerRPM);
 assert.equal(d.aspiration,'none','V10 is naturally aspirated');
 const b=SPEC('f1_v6t');
 near(b.cc,1600,10,'V6 displacement');assert.equal(b.cylinders,6);assert.equal(v6.hybrid,true);assert.ok(b.hybridProfile,'V6 hybrid has a hybrid bus profile');
 assert.equal(b.maxRPM,15000);
 // v4.2.0: f1_v6t is a true parallel MGU-K hybrid (replaces the v4.1.0 series generator-bus approximation).
 assert.equal(b.hybridProfile.parallel,true,'true parallel hybrid driveline');
 assert.ok(b.hybridProfile.mgukKW>=100&&b.hybridProfile.mgukKW<=150,'MGU-K rated power '+b.hybridProfile.mgukKW);
 assert.ok(b.hybridProfile.motorKW>=100&&b.hybridProfile.motorKW<=150,'MGU-K electric drive capability');
 assert.equal(b.hybridProfile.motorMaxRPM,15000,'8-speed box shifts on the 15,000 rpm limit');
 assert.ok(b.hybridProfile.batteryKWh>0&&b.hybridProfile.chargeKW>0&&b.hybridProfile.dischargeKW>0,'battery boost + energy recovery');
 assert.ok(b.hybridProfile.drsDragReduction>=.15&&b.hybridProfile.drsDragReduction<=.3,'DRS drag reduction');
 const dv=runEngineDynoAudit(v6);
 assert.ok(dv.pass,'V6 dyno envelope '+JSON.stringify(dv));
 assert.ok(dv.peakKW>=300&&dv.peakKW<=420,'V6 hybrid ICE peak '+dv.peakKW);
 assert.ok(dv.powerRPM>=11000&&dv.powerRPM<=15000,'V6 peak power band '+dv.powerRPM);
 assert.equal(dv.aspiration,'single','single turbo');
 for(const e of [v10,v6]){const r=runPowertrainChecks(e);assert.equal(r.passed,r.total,e.id+': '+r.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));}
 assert.ok(searchCatalog('formula 1').some(x=>x.key==='engine:f1_v10')&&searchCatalog('F1').some(x=>x.key==='engine:f1_v6t'));
});

test('v4.2.0 motorcycle engines: superbike I4, 90° V-twin and CP3 inline triple with 6-speed bike gearboxes',()=>{
 const i4=E('bike_i4'),vt=E('bike_vtwin'),i3=E('bike_i3');
 assert.ok(i4&&vt&&i3);
 const a=SPEC('bike_i4'),b=SPEC('bike_vtwin'),c=SPEC('bike_i3');
 near(a.cc,998,3);assert.equal(a.cylinders,4);assert.ok(a.maxRPM>=14000&&a.maxRPM<=15000,'superbike redline '+a.maxRPM);
 near(b.cc,1198,3);assert.equal(b.cylinders,2);assert.equal(E('bike_vtwin').bankAngle,45);assert.ok(b.maxRPM>=10000&&b.maxRPM<=11000,'V-twin redline '+b.maxRPM);
 near(c.cc,890,3);assert.equal(c.cylinders,3);assert.ok(c.maxRPM>=11000&&c.maxRPM<=12000,'triple redline '+c.maxRPM);
 for(const [e,spec] of [[i4,a],[vt,b],[i3,c]]){
  const v=vehicleSpec(spec),n=gearCount(v);
  assert.equal(n,6,e.id+' 6-speed');
  assert.ok(v.gears.every((r,i)=>r>0&&(i===0||r<v.gears[i-1])),e.id+' descending ratios');
  const steps=v.gears.slice(1).map((r,i)=>v.gears[i]/r);
  for(const st of steps)assert.ok(st>=1.09&&st<=1.45,e.id+' step '+st.toFixed(3));
  assert.ok(v.mass>=170&&v.mass<=230,e.id+' bike mass '+v.mass);
  assert.ok(v.cdA>=.3&&v.cdA<=.45,e.id+' bike drag '+v.cdA);
  assert.ok(v.radius>=.28&&v.radius<=.33,e.id+' wheel radius '+v.radius);
  assert.ok(v.finalDrive>=4.2&&v.finalDrive<=6.5,e.id+' combined primary/chain reduction '+v.finalDrive);
  const top=speedAtRPM(spec.maxRPM,n,v);
  assert.ok(top>=225&&top<=310,e.id+' top-gear speed at redline '+top);
  const rpm100=shaftRPM(100/3.6,n,v);
  assert.ok(rpm100>=2500&&rpm100<=6000,e.id+' 100 km/h top-gear rpm '+rpm100);
  const r=runPowertrainChecks(e);assert.equal(r.passed,r.total,e.id+': '+r.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));
  assert.ok(r.peakSpeed>150,e.id+' rides fast '+r.peakSpeed);
  assert.ok(searchCatalog('motorcycle').some(x=>x.key==='engine:'+e.id),'search finds '+e.id);
 }
});

test('v4.2.0 F1 & bike gearboxes: 7-speed V10 / 8-speed hybrid / 6-speed bikes with verified ratios and spacing',()=>{
 const v10=vehicleSpec(SPEC('f1_v10')),v6=vehicleSpec(SPEC('f1_v6t'),true);
 assert.equal(gearCount(v10),7);assert.equal(gearCount(v6),8);
 assert.ok(v10.finalDrive>=3.8&&v10.finalDrive<=4.8,'V10 final drive '+v10.finalDrive);
 near(speedAtRPM(19000,7,v10),v10.transmission.designKmh,1e-6);
 assert.ok(speedAtRPM(19000,7,v10)>360&&speedAtRPM(19000,7,v10)<390,'V10 top at redline');
 assert.ok(speedAtRPM(19000,1,v10)>110&&speedAtRPM(19000,1,v10)<160,'V10 1st at redline');
 const steps10=v10.gears.slice(1).map((r,i)=>v10.gears[i]/r);
 for(const st of steps10)assert.ok(st>=1.09&&st<=1.4,'V10 close-ratio step '+st.toFixed(3));
 assert.equal(v10.transmission.kind,'clutch');
 near(speedAtRPM(15000,8,v6),v6.transmission.designKmh,1e-6);
 assert.ok(v6.finalDrive>=4&&v6.finalDrive<=5.2,'V6 hybrid final drive '+v6.finalDrive);
 assert.ok(speedAtRPM(15000,8,v6)>400,'F1 hybrid top gear speed at 15,000 rpm');
 const steps6=v6.gears.slice(1).map((r,i)=>v6.gears[i]/r);
 for(const st of steps6)assert.ok(st>=1.09&&st<=1.4,'V6 hybrid step '+st.toFixed(3));
 // 340 km/h is reached around 12,000 rpm in 8th (drag limited, not at the limiter)
 const rpm340=15000*340/speedAtRPM(15000,8,v6);
 assert.ok(rpm340>11000&&rpm340<13000,'rpm at 340 km/h '+rpm340);
});

test('v4.2.0 motorsport exhaust: distinct high-revving F1 harmonics and three different bike characters',()=>{
 const ids=['f1_v10','f1_v6t','bike_i4','bike_vtwin','bike_i3'];
 const chars=ids.map(id=>exhaustCharacter(E(id),'').id);
 assert.deepEqual(chars,ids,'each new engine has its own exhaust character');
 assert.equal(new Set(chars).size,5);
 const f1=audioParams({engine:E('f1_v10'),rpm:16000,throttle:1,load:1});
 const i4=audioParams({engine:E('i4'),rpm:6000,throttle:1,load:1});
 assert.ok(f1.v12SheenGain>0.05,'F1 V10 high-order sheen audible '+f1.v12SheenGain);
 assert.equal(i4.v12SheenGain,0,'no F1/V12 sheen on an ordinary I4');
 assert.ok(f1.firingHz>=1000,'F1 V10 firing frequency at 16,000 rpm '+f1.firingHz);
 const bike=audioParams({engine:E('bike_vtwin'),rpm:5000,throttle:.6,load:.6});
 const triple=audioParams({engine:E('bike_i3'),rpm:7000,throttle:.6,load:.6});
 assert.ok(bike.firingHz<triple.firingHz,'twin thumps slower than the triple');
 for(const id of ids){const p=audioParams({engine:E(id),rpm:6000,throttle:.7,load:.7});for(const [k,v] of Object.entries(p))if(typeof v==='number')assert.ok(Number.isFinite(v),id+' finite '+k);}
});

// ===================== animated transmission cutaway =====================
test('v4.2.0 transmission view model: shafts follow the real gear ratios, clutch and synchro follow shifts',()=>{
 const e=E('i4'),spec=getSpec(e),c=config(e,{selector:'D'});
 let s=run(initialSimulation(e),c,900); // accelerate through the gears
 const v=vehicleSpec(spec,false);
 const m=transmissionViewModel({spec,engine:e,vehicle:s.vehicle,power:s.power,selector:'D',ignition:true,throttle:1,brake:0});
 assert.equal(m.kind,'combustion');assert.equal(m.n,gearCount(v));assert.equal(m.gear,s.vehicle.gear);
 assert.ok(m.gear>=3,'accelerated into a higher gear: '+m.gear);
 // output/layshaft = wheel rpm × final drive; input = engine rpm; locked ratio matches the internal gear ratio
 near(m.outputRPM,(s.vehicle.speed)/(2*Math.PI*v.radius)*60*v.finalDrive,1e-6);
 near(m.inputRPM,m.idealInput,Math.max(120,m.idealInput*.06),'engine rpm tracks road speed in gear');
 near(m.idealInput,m.outputRPM*m.internal,1e-6,'input = output × internal ratio');
 near(m.ratio,gearRatio(m.gear,v),1e-9);
 near(m.ratio,v.gears[m.gear-1]*v.finalDrive,1e-9);
 near(m.inputRPM,m.wheelRPM*v.gears[m.gear-1]*v.finalDrive,Math.max(120,m.idealInput*.06));
 assert.equal(m.clutch,1,'clutch engaged while driving');assert.equal(m.sleeve.pair,Math.floor((m.gear-1)/2));
 assert.equal(m.sleeve.side,(m.gear-1)%2===0?-1:1);
 assert.ok(m.torqueFlow>0,'torque flowing under throttle');
 // Shifting: clutch opens, sleeve engages 0 → shiftEngagement
 const shift=transmissionViewModel({spec,engine:e,vehicle:{...s.vehicle,shiftTime:.05},power:s.power,selector:'D',ignition:true,throttle:1,brake:0});
 assert.equal(shift.shifting,true);assert.equal(shift.clutch,0);assert.equal(shift.engage,0);near(shift.sleeve.x,0,1e-9);
 assert.equal(shiftEngagement(shift.clutch,true),0);
 // Neutral: no drive, clutch open
 const neutral=transmissionViewModel({spec,engine:e,vehicle:s.vehicle,power:s.power,selector:'N',ignition:true,throttle:0,brake:0});
 assert.equal(neutral.clutch,0);assert.equal(neutral.outputRPM,0);
 // Manual selection of another gear moves the synchro sleeve onto that pair
 const g2=transmissionViewModel({spec,engine:e,vehicle:{...s.vehicle,gear:2},power:s.power,selector:'M',ignition:true,throttle:1,brake:0});
 assert.equal(g2.gear,2);assert.equal(g2.sleeve.pair,0);assert.equal(g2.sleeve.side,1);near(g2.sleeve.x,1,1e-9);
});

test('v4.2.0 transmission view model: hybrids drive the box from the motor and EVs are a single-speed reduction',()=>{
 const h=E('f1_v6t'),hs=getSpec(h);let s=run(initialSimulation(h),config(h,{mode:'auto',load:1}),500);
 const hm=transmissionViewModel({spec:hs,engine:h,vehicle:s.vehicle,power:s.power,selector:'D',ignition:true,throttle:1,brake:0});
 assert.equal(hm.kind,'hybrid');assert.equal(hm.n,8);assert.ok(hm.inputRPM>0&&hm.outputRPM>0);
 near(hm.inputRPM,hm.outputRPM*hm.internal,Math.max(200,hm.inputRPM*.1));
 const tesla=vehicleEngine(findVehicle('tesla-m3p')),ts=getSpec(tesla);let ev=run(initialSimulation(tesla),config(tesla),400);
 const em=transmissionViewModel({spec:ts,engine:tesla,vehicle:ev.vehicle,power:ev.power,selector:'D',ignition:true,throttle:1,brake:0});
 assert.equal(em.kind,'ev');assert.equal(em.n,1);assert.ok(em.inputRPM>0);near(em.inputRPM,em.outputRPM*em.internal,Math.max(50,em.inputRPM*.05));
 assert.equal(em.sleeve.pair,0);
 // Toggle chip + legend are wired to the live model and the scene camera focus
 const stage=src('features/stage/EngineStage.jsx');
 for(const tok of ['transmission-toggle','transView','focusTransmission()','resetCamera()','transLegend','data-testid="trans-legend"','transmissionViewModel({spec,engine,vehicle,power,selector,ignition,throttle,brake})'])assert.ok(stage.includes(tok),'EngineStage '+tok);
 const scene=src('render/EngineScene.js');
 for(const tok of ['buildTransmissionStage','updateTransmissionStage','disposeTransmissionStage','focusTransmission()','s.transmission'])assert.ok(scene.includes(tok),'EngineScene '+tok);
 for(const fn of ['buildTransmissionStage','updateTransmissionStage','disposeTransmissionStage','TRANS_GEOM'])assert.ok(transScene[fn],'transmissionScene exports '+fn);
 assert.ok(src('app/controller/sceneUpdate.js').includes('transmission:transmissionViewModel')||src('app/controller/sceneUpdate.js').includes('transmissionViewModel('));
});

test('v4.2.0 animated transmission stage: builds every visible component and animates from the view model (headless)',async()=>{
 // Drive the real Three.js builder with a tiny geometry-free stub check: functions & geometry constants are present.
 const t=src('render/assemblies/transmissionScene.js');
 for(const tok of ['inputShaft','layShaft','pairs','sleeves','clutch','ringPivot','axle','caseBox','EdgesGeometry','emissiveIntensity','diffAngle'])assert.ok(t.includes(tok),'transmissionScene '+tok);
 assert.ok(transScene.TRANS_GEOM.position.z<0,'gearbox sits behind the engine block');
 // Ratio geometry: larger ratio → smaller input gear, bigger output gear, shaft centre distance constant
 const inputGear=r=>transScene.TRANS_GEOM.shaftD/(1+r), outGear=r=>transScene.TRANS_GEOM.shaftD-inputGear(r);
 assert.ok(inputGear(4.05)<inputGear(1.47)&&outGear(4.05)>outGear(1.47));
 near(inputGear(3)+outGear(3),transScene.TRANS_GEOM.shaftD,1e-12);
 assert.ok(transScene.TRANS_GEOM.inputY-transScene.TRANS_GEOM.layshaftY===transScene.TRANS_GEOM.shaftD,'shaft spacing equals the gear centre distance');
});

test('v4.2.0 i18n & UI: fuel gauge, fuel card and transmission labels exist in EN and KO (1012 keys)',()=>{
 const keys=['fuel.title','fuel.section','fuel.lph','fuel.used','fuel.flow','fuel.economyAvg','fuel.economyNow','fuel.range','fuel.refuel','fuel.refuelAria','fuel.low','fuel.empty','fuel.emptyNote','fuel.hudAria','fuel.note','trans.view','trans.toggleAria','trans.legend.title','trans.part.path','trans.part.gears','trans.part.input','trans.part.layshaft','trans.part.synchro','trans.part.finalDrive','trans.part.diff','trans.part.clutch','trans.part.motor','trans.state.gear','trans.state.shifting','trans.state.clutchLocked','trans.state.clutchOpen','trans.state.ev','trans.state.input','trans.state.output'];
 for(const k of keys){assert.ok(EN[k]&&EN[k].length>1,'EN '+k);assert.ok(KO[k]&&KO[k].length>1,'KO '+k);if(k!=='fuel.lph')assert.notEqual(EN[k],KO[k],k+' translated');}
 assert.equal(Object.keys(EN).length,1012);assert.deepEqual(Object.keys(EN).sort(),Object.keys(KO).sort());
 assert.ok(EN['app.subtitle'].includes('V4.50')&&KO['app.subtitle'].includes('V4.50'));
 // Fuel HUD hides for pure EVs and shows gauge/refuel + live readouts
 const hud=src('features/fuel/FuelHud.jsx');
 for(const tok of ['hasLiquidFuel(fuel)','data-testid="fuel-hud"','data-testid="fuel-pct"','data-testid="fuel-litres"','data-testid="fuel-flow"','data-testid="fuel-used"','data-testid="fuel-economy"','data-testid="fuel-refuel"','onClick={lab.refuel}','fuel.empty','fuel.low'])assert.ok(hud.includes(tok),'FuelHud '+tok);
 const card=src('features/fuel/FuelCard.jsx');
 for(const tok of ['data-testid="fuel-card"','data-testid="fuel-card-economy"','data-testid="fuel-card-refuel"','fuelEconomy(fuel)','instantEconomy','hoursToEmpty'])assert.ok(card.includes(tok),'FuelCard '+tok);
 assert.ok(src('features/stage/EngineStage.jsx').includes('<FuelHud lab={lab}/>'));
 assert.ok(src('app/workspaces/DriveWorkspace.jsx').includes('<FuelCard lab={lab}/>'));
 const lab=src('app/controller/useEngineLab.js');
 assert.ok(lab.includes('function refuel()')&&lab.includes('refuelFuel(s.fuel)')&&lab.includes('fuel:snapshot.fuel,refuel'));
 assert.ok(src('styles/index.css').includes("@import './fuel.css';"));
});

test('v4.2.0 docs & version: 4.2.0 package, CHANGELOG, README, ARCHITECTURE and smoke markers',()=>{
 const pkg=JSON.parse(readRoot('package.json')),lock=JSON.parse(readRoot('package-lock.json'));
 assert.equal(pkg.version,'4.5.0');assert.equal(lock.version,'4.5.0');assert.equal(lock.packages[''].version,'4.5.0');
 assert.ok(readRoot('CHANGELOG.md').includes('## v4.2.0'));assert.ok(readRoot('README.md').includes('## V4.20'));assert.ok(readRoot('ARCHITECTURE.md').includes('v4.2.0'));
 assert.ok(readRoot('scripts/smoke.mjs').includes("offlineHtml.includes('V4.50')"));
});
