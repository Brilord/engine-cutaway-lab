import test from 'node:test';
import assert from 'node:assert/strict';
import {FAULT_KEYS,FAULT_DEFAULTS,sanitizeFaults,faultActive,hasBoost,misfirePulse,misfireEffect,MISFIRE,boostLeakFactor,BOOST_LEAK,coolingFaultScale,limpScale,faultTorqueScale,diagnoseFaults,OVERHEAT,LIMP} from '../src/core/engine/faults.js';
import {audioParams} from '../src/audioModel.js';
import {ENGINES} from '../src/core/engine/engine.js';
import {VEHICLE_PROFILES,findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune,initialBench} from '../src/core/sim/bench.js';
import {initialCooling,stepCooling} from '../src/core/engine/cooling.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {knockRisk} from '../src/core/engine/combustion.js';
import {runVehicleBenchmark} from '../src/core/analysis/vehicleBenchmark.js';
import {dragVehicles,dragEntry,defaultDragKeys,runDrag,runDragBattle,sampleAt,DRAG_DISTANCE,DRAG_TRAP_SPAN,KMH_60MPH} from '../src/core/analysis/drag.js';
import {STRINGS,translate} from '../src/uiPrefs.js';

const vehicleSetup=profile=>{
 const engine=vehicleEngine(profile),spec=getSpec(engine),c=profile.calibration;
 const config={engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:profile.induction,boostLimit:profile.boost,tune:{...defaultTune(),payloadKg:75,aeroMode:'top'}};
 const init=initialSimulation(engine),launchRPM=Math.max(800,c.launchRPM||800);
 const state={...init,power:{...init.power,rpm:launchRPM,phase:'running',combustion:true,wantsEngine:true},bench:{...init.bench,coolant:90,oilTemp:90,thermal:{...initialCooling(90),blockTemp:96,thermostat:.55}},turbo:{...init.turbo,boost:profile.boost*(c.preboost||0)}};
 return {engine,spec,config,state};
};
const runVehicle=(profile,faults,seconds)=>{const {config,state:init}=vehicleSetup(profile);let s=init;const c={...config,faults};const trace=[];
 for(let i=0;i<Math.round(seconds*100);i++){s=stepSimulation(s,c,.01);trace.push(s);}
 return {state:s,trace};};

test('v3.6 faults default to off and leave the live solver bit-identical',()=>{
 assert.deepEqual(FAULT_KEYS,['misfire','boostLeak','overheat']);
 assert.deepEqual(FAULT_DEFAULTS,{misfire:0,boostLeak:0,overheat:0});
 assert.deepEqual(sanitizeFaults(),FAULT_DEFAULTS);
 assert.deepEqual(sanitizeFaults({misfire:NaN,boostLeak:-5,overheat:250}),{misfire:0,boostLeak:0,overheat:100});
 assert.deepEqual(sanitizeFaults({misfire:'50'}),{misfire:50,boostLeak:0,overheat:0});
 assert.equal(faultActive(FAULT_DEFAULTS),false);assert.equal(faultActive({overheat:1}),true);
 const off=faultTorqueScale({faults:undefined,timeSec:2,coolant:120,blockTemp:130});
 assert.equal(off.scale,1);assert.equal(off.misfire.active,false);assert.equal(off.limp.active,false);assert.equal(off.boostLeak.active,false);
 assert.equal(misfireEffect(0,1.2).torqueScale,1);assert.equal(coolingFaultScale(0),1);assert.equal(limpScale(0,140,160).scale,1);
 assert.equal(boostLeakFactor(0,'single').limitScale,1);
 const profile=findVehicle('elantra-n');
 const a=runVehicle(profile,undefined,3),b=runVehicle(profile,{misfire:0,boostLeak:0,overheat:0},3);
 assert.deepEqual(b.state,a.state,'explicit all-zero faults must not change a single value');
 // Existing benchmark anchor stays exactly where v3.5.0 left it.
 const gt=runVehicleBenchmark(findVehicle('gt3-992'));
 assert.ok(Math.abs(gt.seconds-3.4)<.05,`GT3 0–100 ${gt.seconds}`);
});

test('misfire fault reduces torque, pulses RPM and drives misfire audio pops',()=>{
 const off=misfireEffect(0,1);assert.equal(off.active,false);assert.equal(off.rpmJitter,0);assert.equal(off.vibration,0);
 let sum=0,lo=1,hi=0,jmin=0,jmax=0;const N=400;
 for(let i=0;i<N;i++){const t=i*.02,e=misfireEffect(100,t,true);sum+=e.torqueScale;lo=Math.min(lo,e.torqueScale);hi=Math.max(hi,e.torqueScale);jmin=Math.min(jmin,e.rpmJitter);jmax=Math.max(jmax,e.rpmJitter);
  assert.ok(Number.isFinite(e.torqueScale)&&e.torqueScale>=.05&&e.torqueScale<=1);assert.ok(e.vibration>=.55&&e.vibration<=1);}
 const mean=sum/N;
 assert.ok(Math.abs(mean-(1-MISFIRE.meanLoss))<.03,`mean misfire torque ${mean}`);
 assert.ok(hi-lo>.3,'torque pulsates');
 assert.ok(jmax>.6*MISFIRE.rpmFlutter&&jmin<-.6*MISFIRE.rpmFlutter&&jmin<0&&jmax>0&&Math.abs(jmax)<=MISFIRE.rpmFlutter+1e-9&&Math.abs(jmin)<=MISFIRE.rpmFlutter+1e-9,'RPM jitter is signed and bounded');
 assert.equal(misfireEffect(100,1,false).torqueScale,1,'no misfire while the engine is not running');
 assert.ok(Math.abs(misfirePulse(0))<=1&&Math.abs(misfirePulse(3.33))<=1&&Number.isFinite(misfirePulse(NaN)));
 const p0=audioParams({engine:ENGINES.find(e=>e.id==='i4'),rpm:3200,throttle:.8}),p1=audioParams({engine:ENGINES.find(e=>e.id==='i4'),rpm:3200,throttle:.8,misfire:.8});
 assert.equal(p0.misfirePopHz,0);assert.equal(p0.misfirePopGain,0);
 assert.ok(p1.misfirePopHz>0&&p1.misfirePopGain>0);assert.equal(p1.boostLeakHissGain,0);
 // Neutral full-throttle: misfire drags RPM down and adds flutter.
 const engine=ENGINES.find(e=>e.id==='single'),spec=getSpec(engine);
 const runNeutral=f=>{let s=initialSimulation(engine);const c={engine,ignition:true,selector:'N',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'none',boostLimit:0,tune:defaultTune(),faults:{misfire:f}};for(let i=0;i<400;i++)s=stepSimulation(s,c,.01);return s;};
 const healthy=runNeutral(0),misfire=runNeutral(80);
 assert.ok(healthy.power.rpm>8800,`healthy rpm ${healthy.power.rpm}`);
 assert.ok(misfire.power.rpm<healthy.power.rpm-400,`misfire rpm ${misfire.power.rpm}`);
 const driveHealthy=runVehicle(findVehicle('elantra-n'),undefined,4).state,driveMisfire=runVehicle(findVehicle('elantra-n'),{misfire:60},4).state;
 assert.ok(driveMisfire.vehicle.speed<driveHealthy.vehicle.speed*.99,'misfire slows the car');
});

test('boost leak lowers boost and output only for forced-induction engines (NA is unaffected)',()=>{
 assert.deepEqual(boostLeakFactor(0,'single'),{limitScale:1,active:false,lossPct:0});
 const na=boostLeakFactor(100,'none');assert.equal(na.limitScale,1);assert.equal(na.active,false);assert.equal(na.lossPct,0);
 assert.equal(hasBoost('none'),false);assert.equal(hasBoost('single'),true);assert.equal(hasBoost('quad'),true);
 const leak=boostLeakFactor(80,'single');assert.ok(leak.active&&leak.limitScale<.4&&leak.limitScale>0);assert.ok(leak.lossPct>0);
 assert.equal(BOOST_LEAK.limitLoss,.82);
 const p0=audioParams({engine:ENGINES.find(e=>e.id==='i4'),rpm:4500,throttle:1,boost:1.1}),p1=audioParams({engine:ENGINES.find(e=>e.id==='i4'),rpm:4500,throttle:1,boost:1.1,boostLeak:.9});
 assert.equal(p0.boostLeakHissGain,0);assert.ok(p1.boostLeakHissGain>0&&p1.boostLeakHissHz>=1800&&p1.boostLeakHissHz<=5200);
 const elantra=findVehicle('elantra-n');
 const healthy=runVehicle(elantra,undefined,12).state,leaked=runVehicle(elantra,{boostLeak:100},12).state;
 assert.ok(leaked.turbo.boost<healthy.turbo.boost*.5,`boost ${leaked.turbo.boost} vs ${healthy.turbo.boost}`);
 assert.ok(leaked.output.kw<healthy.output.kw*.8,`kW ${leaked.output.kw} vs ${healthy.output.kw}`);
 assert.ok(leaked.vehicle.speed<healthy.vehicle.speed,'leak slows the car');
 // Naturally aspirated: the leak fault changes nothing.
 const gt3=findVehicle('gt3-992');
 const a=runVehicle(gt3,undefined,4).state,b=runVehicle(gt3,{boostLeak:100},4).state;
 assert.equal(a.turbo.boost,0);assert.equal(b.turbo.boost,0);
 assert.ok(Math.abs(a.vehicle.speed-b.vehicle.speed)<1e-9&&Math.abs(a.output.kw-b.output.kw)<1e-9,'NA engine ignores boost leak');
});

test('overheat fault degrades cooling, raises knock risk and drops into limp mode',()=>{
 assert.equal(OVERHEAT.coolingLoss,.85,`cooling loss ${OVERHEAT.coolingLoss}`);
 assert.ok(Math.abs(coolingFaultScale(100)-.15)<1e-9);assert.ok(coolingFaultScale(50)<1&&coolingFaultScale(50)>0);
 assert.deepEqual(LIMP.liquid,[112,124]);
 assert.equal(limpScale(0,140,160,'liquid').scale,1);assert.equal(limpScale(100,100,105,'liquid').active,false);
 const limp=limpScale(100,130,150,'liquid');assert.ok(limp.active&&limp.scale<.5);
 assert.ok(limpScale(100,100,150,'liquid').active,'block temperature alone can trigger limp (block − 35)');
 assert.ok(limpScale(100,185,190,'air').active,'air-cooled band');
 // Standalone cooling: the fault reduces heat rejection.
 const profile=findVehicle('elantra-n'),engine=vehicleEngine(profile),spec=getSpec(engine);
 const p={rpm:3800,combustion:true},r={thermalKW:350},o={kw:105},warm={...initialCooling(100),blockTemp:110,thermostat:1,fan:1};
 const loop=(tune)=>{let s=warm;for(let i=0;i<200;i++)s=stepCooling(s,s.coolant,p,r,o,spec,tune,.1);return s;};
 const normal=loop({...defaultTune(),roadSpeed:25}),faulty=loop({...defaultTune(),roadSpeed:25,coolingFault:1});
 assert.ok(faulty.coolant>normal.coolant+2,`fault coolant ${faulty.coolant} vs normal ${normal.coolant}`);
 assert.equal(loop({...defaultTune(),roadSpeed:25,coolingFault:0}).coolant,normal.coolant,'0 fault is identity');
 // Knock risk rises once hot with a cooling fault, and stays unchanged when fault = 0.
 const charge={manifoldBar:1.5};
 assert.equal(knockRisk(spec,charge,{...defaultTune(),coolingFault:0},115),knockRisk(spec,charge,defaultTune(),115));
 assert.ok(knockRisk(spec,charge,{...defaultTune(),coolingFault:1},115)>knockRisk(spec,charge,defaultTune(),115));
 // Live run: 25 s of full throttle with 100 % cooling fault overheats and limits power.
 const out=runVehicle(profile,{overheat:100},25),healthy=runVehicle(profile,undefined,25);
 assert.ok(out.state.bench.coolant>110,`coolant ${out.state.bench.coolant}`);
 assert.ok(out.state.bench.coolant>healthy.state.bench.coolant+12);
 const peak=Math.max(...out.trace.slice(0,1200).map(s=>s.output.kw)),late=out.state.output.kw;
 assert.ok(late<peak*.8,`limp power ${late} vs peak ${peak}`);
 assert.ok(out.state.bench.knock>healthy.state.bench.knock+.05,`knock ${out.state.bench.knock} vs ${healthy.state.bench.knock}`);
 assert.ok(late<healthy.state.output.kw,'limp output below healthy engine');
});

test('fault diagnostics summarise active faults, estimated loss and NA boost-leak notice',()=>{
 const clean=diagnoseFaults({faults:FAULT_DEFAULTS,spec:{coolingType:'liquid',fuel:'Gasoline'},bench:{coolant:92,thermal:{blockTemp:96}},turbo:{boost:.3},power:{combustion:true},boostLimit:1.2,turboType:'single'});
 assert.equal(clean.count,0);assert.equal(clean.sev,'ok');assert.equal(clean.lossPct,0);assert.equal(clean.statusKey,'fault.status.ok');assert.deepEqual(clean.active,[]);
 assert.equal(clean.items.length,3);for(const it of clean.items){assert.equal(it.active,false);assert.ok(STRINGS.en[it.symptomKey]&&STRINGS.ko[it.symptomKey]&&STRINGS.en[it.causeKey]&&STRINGS.ko[it.causeKey]);}
 const busy=diagnoseFaults({faults:{misfire:50,boostLeak:80,overheat:20},spec:{coolingType:'liquid',fuel:'Gasoline'},bench:{coolant:118,thermal:{blockTemp:124}},turbo:{boost:.4},power:{combustion:true},boostLimit:1.2,turboType:'single'});
 assert.equal(busy.count,3);assert.equal(busy.sev,'danger');assert.equal(busy.limpActive,true);assert.equal(busy.statusKey,'fault.status.limp');
 assert.ok(busy.lossPct>30&&busy.lossPct<80,`combined loss ${busy.lossPct}`);
 assert.ok(busy.badgeValue.includes('3'));
 const misfireItem=busy.items.find(x=>x.id==='misfire');assert.equal(misfireItem.lossPct,Math.round(50*MISFIRE.meanLoss));
 assert.ok(busy.items.find(x=>x.id==='boostLeak').lossPct>0);
 assert.ok(busy.items.find(x=>x.id==='overheat').limpActive&&busy.items.find(x=>x.id==='overheat').lossPct>0);
 const naDiag=diagnoseFaults({faults:{boostLeak:100},spec:{coolingType:'liquid'},bench:{coolant:90,thermal:{blockTemp:95}},turbo:{boost:0},power:{combustion:true},boostLimit:0,turboType:'none'});
 const leakItem=naDiag.items.find(x=>x.id==='boostLeak');
 assert.equal(leakItem.applicable,false);assert.equal(leakItem.active,false);assert.equal(leakItem.noticeKey,'fault.boostLeak.na');assert.equal(naDiag.count,0);
 const air=diagnoseFaults({faults:{overheat:100},spec:{coolingType:'air'},bench:{coolant:185,thermal:{blockTemp:195}},turbo:{},power:{combustion:true},turboType:'none'});
 assert.ok(air.limpActive&&air.count===1);
 for(const k of ['fault.status.ok','fault.status.active','fault.status.limp','fault.boostLeak.na']){assert.ok(STRINGS.en[k]&&STRINGS.ko[k],k);}
});

test('drag solver returns finite, consistent 0–100, 0–60, 400 m and trap times for all 9 stock vehicles',()=>{
 const vehicles=dragVehicles();assert.equal(vehicles.length,11);
 for(const v of vehicles){
  const r=runDrag(v.key);
  assert.equal(r.valid,true,v.id);assert.equal(r.key,v.key);
  for(const x of [r.zeroTo100,r.zeroTo60mph,r.quarterSeconds,r.trapKmh,r.peakKmh,r.peakG])assert.ok(Number.isFinite(x)&&x>0,`${v.id} ${x}`);
  assert.ok(r.zeroTo100<r.quarterSeconds,`${v.id} 0–100 ${r.zeroTo100} vs ¼ ${r.quarterSeconds}`);
  assert.ok(r.trapKmh>100&&r.trapKmh<350,`${v.id} trap ${r.trapKmh}`);
  assert.ok(r.trapKmh<r.peakKmh,`${v.id} trap below peak`);
  assert.ok(r.samples.length>60,`${v.id} samples ${r.samples.length}`);
  for(let i=1;i<r.samples.length;i++){assert.ok(r.samples[i].t>=r.samples[i-1].t,`${v.id} time monotonic`);assert.ok(r.samples[i].distance>=r.samples[i-1].distance-1e-6,`${v.id} distance monotonic`);}
  const last=r.samples.at(-1);assert.ok(Math.abs(last.distance-DRAG_DISTANCE)<.01,`${v.id} finish distance`);assert.ok(Math.abs(last.t-r.quarterSeconds)<.01);
  assert.deepEqual(sampleAt(r,0),{t:0,distance:0,kmh:0,gear:1,rpm:r.samples[0].rpm});
  const mid=sampleAt(r,r.quarterSeconds/2);assert.ok(mid.distance>0&&mid.distance<DRAG_DISTANCE&&mid.kmh>0&&mid.kmh<r.peakKmh);
  const end=sampleAt(r,r.quarterSeconds+5);assert.equal(end.distance,DRAG_DISTANCE);
  const again=runDrag(v.key);assert.deepEqual(again,r,`${v.id} deterministic`);
 }
 const chiron=runDrag('vehicle:chiron'),prius=runDrag('vehicle:prius-le');
 assert.ok(chiron.quarterSeconds<10,'Chiron quarter mile under 10 s');assert.ok(prius.quarterSeconds>14,'Prius quarter mile over 14 s');
 assert.ok(chiron.trapKmh>prius.trapKmh);
});

test('drag results agree with the existing benchmark solver and reject generic engines',()=>{
 for(const id of ['gt3-992','m340i','chiron']){
  const profile=findVehicle(id),drag=runDrag('vehicle:'+id),bench=runVehicleBenchmark(profile);
  assert.ok(Math.abs(drag.zeroTo100-bench.seconds)<.12,`${id} drag ${drag.zeroTo100} vs benchmark ${bench.seconds}`);
 }
 // Rollout cars: the drag race reports a standing start without rollout deduction.
 const elantra=findVehicle('elantra-n'),dragE=runDrag('vehicle:elantra-n');
 assert.ok(dragE.zeroTo60mph>elantra.benchmark.seconds,'Elantra drag 0–60 includes the 1-ft rollout (no deduction)');
 const generic=runDrag('engine:v8c');assert.equal(generic.valid,false);assert.equal(generic.reason,'no-road-model');
 assert.equal(dragEntry('engine:v8c'),null);assert.ok(dragEntry('vehicle:gt3-992'));
 const d=defaultDragKeys('vehicle:gt3-992');assert.equal(d.a,'vehicle:gt3-992');assert.notEqual(d.b,d.a);assert.ok(dragEntry(d.b));
 const d0=defaultDragKeys('');assert.ok(dragEntry(d0.a)&&dragEntry(d0.b)&&d0.a!==d0.b);
 const kmhAtTrapSpan=DRAG_TRAP_SPAN>0&&DRAG_DISTANCE>DRAG_TRAP_SPAN&&Math.abs(KMH_60MPH-96.56064)<1e-9;assert.ok(kmhAtTrapSpan);
});

test('drag battle picks the winner, reports Δs and Δkm/h and duration',()=>{
 const battle=runDragBattle('vehicle:mustang-gt','vehicle:gt3-992');
 assert.equal(battle.valid,true);
 assert.equal(battle.winner,'b');assert.equal(battle.winnerKey,'vehicle:gt3-992');assert.equal(battle.result.key,'vehicle:gt3-992');
 assert.ok(battle.deltaSeconds<0,'B − A is negative because the GT3 is quicker');
 assert.ok(Math.abs(battle.absDeltaSeconds-Math.abs(battle.deltaSeconds))<1e-9);
 assert.ok(battle.absDeltaSeconds>.2&&battle.absDeltaSeconds<3);
 assert.ok(battle.deltaTrapKmh>0,'GT3 traps faster');
 assert.equal(battle.duration,Math.max(battle.a.quarterSeconds,battle.b.quarterSeconds));
 const same=runDragBattle('vehicle:gt3-992','vehicle:gt3-992');assert.equal(same.winner,null);assert.equal(same.deltaSeconds,0);
 const bad=runDragBattle('engine:v8c','vehicle:gt3-992');assert.equal(bad.valid,false);assert.equal(bad.winner,null);
});

test('v3.6 fault and drag UI strings are complete in Korean and English',()=>{
 const keys=['app.subtitle','fault.button','fault.title','fault.sub','fault.close','fault.resetAll','fault.status.ok','fault.status.active','fault.status.limp','fault.intensity','fault.toggleOn','fault.toggleOff','fault.active.title','fault.active.none','fault.loss','fault.summary','fault.limpNote','fault.tempNow','fault.section','fault.sectionNote','fault.simpleNote','fault.symptom','fault.cause','fault.misfire','fault.boostLeak','fault.overheat','fault.misfire.symptom','fault.misfire.cause','fault.boostLeak.symptom','fault.boostLeak.cause','fault.boostLeak.na','fault.overheat.symptom','fault.overheat.cause','fault.proNote','compare.tab.compare','compare.tab.drag','drag.title','drag.sub','drag.a','drag.b','drag.notice','drag.start','drag.restart','drag.readyTitle','drag.speed','drag.progress','drag.metric.0to100','drag.metric.0to60','drag.metric.quarter','drag.metric.trap','drag.winner','drag.tie','drag.deltaTime','drag.deltaTimeValue','drag.deltaTrap','drag.deltaTrapValue','drag.finished','drag.note'];
 for(const k of keys){assert.ok(STRINGS.en[k]&&STRINGS.en[k].length>0,'en '+k);assert.ok(STRINGS.ko[k]&&STRINGS.ko[k].length>0,'ko '+k);}
 assert.ok(translate('ko','app.subtitle').includes('V4.40'));assert.ok(translate('en','app.subtitle').includes('V4.40'));
 assert.equal(translate('ko','drag.winner',{name:'911 GT3'}),'911 GT3 승리!');
 assert.ok(translate('ko','fault.summary',{n:2,loss:35}).includes('2개'));
 assert.ok(STRINGS.ko['fault.misfire'].includes('실화')&&STRINGS.en['drag.title'].includes('Drag'));
});
