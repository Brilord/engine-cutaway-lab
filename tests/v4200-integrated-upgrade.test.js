// v4.2.0 — manual clutch & H-pattern/sequential shifter, true parallel F1 V6 hybrid (MGU-K/ERS + DRS),
// run replay & PNG stats card, cooling/thermal cutaway + Boxer Flat-6 3D engine, tactile spring accelerator pedal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune,initialBench} from '../src/core/sim/bench.js';
import {vehicleSpec,initialVehicle} from '../src/core/drivetrain/vehicle.js';
import {gearCount,speedAtRPM,shaftRPM} from '../src/core/drivetrain/transmission.js';
import {clutchEngagement,clutchBitePoint,clutchReleasePoint,clutchInBite,manualDriveState,effectiveEngagement,hPatternGate,nearestGateSlot,evaluateShift,CLUTCH} from '../src/core/drivetrain/clutch.js';
import {manualShiftKind,manualGearCount} from '../src/core/drivetrain/manualMode.js';
import {ERS_MODES,ERS_CONFIG,initialErs,stepErs,drsEligible,drsDragFactor,normalizeErsMode,ersViewModel} from '../src/core/drivetrain/ers.js';
import {createReplay,makeReplayFrame,recordReplayFrame,replayFrameAt,replayDuration,replayMonitorHistory,buildReplaySnapshot,statsCardModel,REPLAY} from '../src/core/sim/replay.js';
import {thermalViewModel,tempRgb,tempHex,tempFraction} from '../src/core/engine/thermalView.js';
import {stepCooling,initialCooling} from '../src/core/engine/cooling.js';
import {runPowertrainChecks,runEngineDynoAudit} from '../src/core/analysis/powertrainChecks.js';
import {exhaustCharacter,audioParams,audioActive} from '../src/audio/model/index.js';
import {ELECTRIC_NOISE} from '../src/audio/model/params.js';
import {searchCatalog} from '../src/core/data/powertrainCatalog.js';
import {findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {springStep,simulateRelease,dragTarget,PEDAL_SPRING} from '../src/ui/pedalSpring.js';
import {crossedKickdown,PEDAL_KICKDOWN,PEDAL_ZONES} from '../src/ui/accelPedal.js';
import {HAPTICS_PATTERN,createHaptics} from '../src/platform/haptics.js';
import {drawStatsCard,CARD_SIZE} from '../src/features/replay/statsCard.js';
import {buildBoxerStage,updateBoxerStage,boxerPistonTravel,BOXER_GEOM} from '../src/render/assemblies/boxerScene.js';
import * as thermalScene from '../src/render/assemblies/thermalScene.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {readSrc,readRoot} from './source-reader.js';
const src=p=>readSrc(p),root=p=>readRoot(p);
const E=id=>ENGINES.find(e=>e.id===id),SPEC=id=>getSpec(E(id));
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+a+' != '+b);
const run=(s,c,n)=>{for(let i=0;i<n;i++)s=stepSimulation(s,c,.01);return s;};
const baseCfg=(e,over={})=>{const sp=getSpec(e);return {engine:e,ignition:true,selector:'D',targetRPM:sp.maxRPM,throttle:1,brake:0,mode:'auto',load:1,turboType:e.hybrid?'single':'none',boostLimit:e.id==='f1_v6t'?1.35:0,tune:defaultTune(),...over}};

// ===================== manual clutch & H-pattern shifter =====================
test('v4.2.0 clutch: progressive bite curve is monotonic, 1 when released, 0 when floored, with a real slip window',()=>{
 assert.equal(clutchEngagement(0),1);assert.equal(clutchEngagement(1),0);
 assert.equal(clutchEngagement(clutchBitePoint()),1);assert.equal(clutchEngagement(clutchReleasePoint()),0);
 assert.equal(clutchBitePoint(),CLUTCH.biteStart);assert.equal(clutchReleasePoint(),CLUTCH.biteEnd);
 let prev=1;for(let p=0;p<=1.0001;p+=.01){const e=clutchEngagement(p);assert.ok(e<=prev+1e-12&&e>=0&&e<=1,'monotonic '+p);prev=e;}
 assert.ok(clutchEngagement(.55)>.15&&clutchEngagement(.55)<.85,'progressive inside bite window');
 assert.equal(clutchInBite(.42),false);assert.equal(clutchInBite(.55),true);assert.equal(clutchInBite(.74),false);
 assert.equal(clutchEngagement(NaN),1,'invalid pedal is safe');
});
test('v4.2.0 clutch: dumping at idle stalls (assist off), revving launches through slip, tall-gear lugging bogs; auto-clutch prevents stall',()=>{
 const dump=manualDriveState({pedal:0,throttle:0,rpm:800,shaft:0,idle:800,gear:1,assist:false});
 assert.equal(dump.stall,true,'clutch dumped at idle stalls');assert.ok(dump.bog===false);
 const launch=manualDriveState({pedal:0,throttle:.6,rpm:1600,shaft:0,idle:800,gear:1,assist:false});
 assert.equal(launch.stall,false,'revving prevents stall');assert.ok(launch.multiplier>0);
 const slip=manualDriveState({pedal:.55,throttle:.6,rpm:1500,shaft:200,idle:800,gear:1,assist:false});
 assert.ok(slip.slipping&&slip.multiplier>0&&slip.multiplier<1,'partial bite slips and transmits partial torque');
 assert.ok(slip.target>200&&slip.target<=1600+1,'launch target blends toward revs during slip');
 const bog=manualDriveState({pedal:.1,throttle:.5,rpm:900,shaft:700,idle:800,gear:4,assist:false});
 assert.equal(bog.bog,true,'lugging a tall gear at low speed bogs');assert.ok(bog.multiplier<.6);
 const assist=manualDriveState({pedal:0,throttle:0,rpm:800,shaft:0,idle:800,gear:1,assist:true});
 assert.equal(assist.stall,false,'auto-clutch assist holds the pedal to prevent a stall');assert.ok(assist.engagement<1);
 const eff=effectiveEngagement({pedal:0,rpm:800,shaft:0,idle:800,assist:true});assert.ok(eff.autoPedal>0);
});
test('v4.2.0 H-pattern gate: slots cover N, 1..n and R, and nearestGateSlot snaps to the dragged knob',()=>{
 const g=hPatternGate(6);assert.equal(g.slots.filter(s=>s.kind==='gear').length,6);
 assert.ok(g.slots.some(s=>s.kind==='neutral'&&s.label==='N'));assert.ok(g.slots.some(s=>s.kind==='reverse'&&s.id===-1&&s.label==='R'));
 const top=g.slots.find(s=>s.id===1),next=g.slots.find(s=>s.id===2);
 assert.equal(top.row,0);assert.equal(next.row,1);assert.equal(top.col,next.col,'1 and 2 share the first vertical rail');
 const third=g.slots.find(s=>s.id===3);assert.ok(third.col>top.col,'3 moves to the next gate column');
 assert.equal(nearestGateSlot(g,top.col,top.row).id,1);
 assert.equal(nearestGateSlot(g,next.col,next.row).id,2);
 assert.equal(nearestGateSlot(g,-99,0).id,1,'edges clamp to an end slot');
});
test('v4.2.0 shift verdict: H-pattern needs clutch, assist or rev-match; over-rev refused; sequential shifts clutchless with blip',()=>{
 const base={current:2,target:3,gearCount:6,rpm:2600,shaft:2500,pedal:0,assist:false,needsClutch:true,revCeiling:8000,shaftAt:g=>g===3?3400:g===2?2500:1500};
 assert.equal(evaluateShift(base).reason,'grind','no clutch at mismatch → grind');assert.equal(evaluateShift(base).grind,true);
 assert.equal(evaluateShift({...base,pedal:1}).accepted,true,'clutch disengaged → accepted');
 assert.equal(evaluateShift({...base,assist:true}).reason,'assist');
 assert.equal(evaluateShift({...base,rpm:3500,shaftAt:g=>(g===3?3600:1500)}).reason,'revmatch','rev-matched clutchless shift accepted');
 assert.equal(evaluateShift({...base,needsClutch:false,shaftAt:g=>(g===3?3400:1500)}).reason,'clutchless');
 const down=evaluateShift({...base,current:4,target:2,needsClutch:false,shaftAt:g=>(g===2?7000:1500)});assert.equal(down.blip,true);
 const over=evaluateShift({...base,target:1,pedal:1,shaftAt:()=>{return 9000;}});assert.equal(over.accepted,false);assert.equal(over.reason,'overrev');
 assert.equal(evaluateShift({...base,target:3,current:3}).reason,'same');
 assert.equal(evaluateShift({...base,target:9}).accepted,false);
});
test('v4.2.0 manual H simulation: clutch launch, clutch-held upshift, grind rejection, stall and re-ignition',()=>{
 const e=E('flat6'),sp=getSpec(e),v=vehicleSpec(sp),
  c={engine:e,ignition:true,selector:'M',targetRPM:sp.maxRPM,throttle:0,brake:0,mode:'auto',load:1,turboType:'none',boostLimit:0,tune:defaultTune(),clutch:1,clutchAssist:false,hPattern:true,manualSeq:0,manualTarget:null};
 let s=run(initialSimulation(e),c,150);
 assert.equal(s.power.phase,'running','engine runs with the clutch disengaged');assert.ok(s.vehicle.speed<.01);
 // launch: rev to ~40 % throttle, feed the clutch through the bite window
 let cc={...c,throttle:.5};s=run(s,{...cc,clutch:.62},25);s=run(s,{...cc,clutch:.36},25);s=run(s,{...cc,clutch:0},150);
 assert.ok(s.vehicle.speed>1.5,'clutch launch moves the car '+s.vehicle.speed.toFixed(2));assert.equal(s.vehicle.gear,1);assert.ok(s.power.rpm>700);
 // shift without clutch at a mismatched rpm → rejected with grind feedback, gear stays 1
 const before=s;
 s=stepSimulation({...s,power:{...s.power,rpm:5000,combustion:true},vehicle:{...s.vehicle,speed:1.2}},{...cc,manualSeq:1,manualTarget:2,clutch:0},.01);
 assert.equal(s.vehicle.gear,1,'clutchless mismatch rejected');assert.ok(s.vehicle.grindTimer>0,'grind feedback');
 // with the clutch pressed the same shift engages 2nd
 s=stepSimulation(s,{...cc,manualSeq:2,manualTarget:2,clutch:1},.01);
 assert.equal(s.vehicle.gear,2,'clutch-held shift engages 2nd');
 // stall: dump the clutch at idle in 1st
 let st=run(initialSimulation(e),{...c,clutch:1},150);assert.equal(st.power.phase,'running');
 st=run(st,{...c,clutch:0,throttle:0},30);
 assert.equal(st.power.phase,'stalled','dumped clutch stalls');assert.equal(st.power.rpm,0);assert.equal(st.output.kw,0);
 // re-ignite: clutch in, ignition off then on
 st=run(st,{...c,clutch:1,ignition:false},5);st=run(st,{...c,clutch:1,ignition:true},120);
 assert.equal(st.power.phase,'running','re-ignites after stall');
 // auto-clutch assist keeps it running when dumped
 const a=run(initialSimulation(e),{...c,clutch:0,throttle:0,clutchAssist:true},60);assert.notEqual(a.power.phase,'stalled');
 assert.ok(before.vehicle.gear===1);
});
test('v4.2.0 manual kind & sequential paddles: cars get H-pattern, F1/bikes/DCT cars get sequential',()=>{
 assert.equal(manualShiftKind(E('flat6'),SPEC('flat6')),'hpattern');
 assert.equal(manualShiftKind(E('i4'),SPEC('i4')),'hpattern');
 assert.equal(manualShiftKind(E('f1_v10'),SPEC('f1_v10')),'sequential');
 assert.equal(manualShiftKind(E('f1_v6t'),SPEC('f1_v6t')),'none');
 assert.equal(manualShiftKind(E('bike_i4'),SPEC('bike_i4')),'sequential');
 assert.equal(manualShiftKind(E('bike_vtwin'),SPEC('bike_vtwin')),'sequential');
 assert.ok(manualShiftKind(E('f1_v6t'),SPEC('f1_v6t'))==='none'&&E('f1_v6t').hybrid,'F1 hybrid uses auto/paddle hybrid drive');
 assert.ok(manualGearCount(E('flat6'),SPEC('flat6'))===6);
 // sequential F1 V10 {M}: clutchless paddle upshift works through the shiftRequest queue
 const f=E('f1_v10'),fs=getSpec(f),fc={...baseCfg(f,{selector:'M',throttle:1}),hPattern:false,clutch:0,clutchAssist:false,manualSeq:0};
 let s=run(initialSimulation(f),fc,150);assert.equal(s.vehicle.gear,1);
 s=stepSimulation({...s,vehicle:{...s.vehicle,shiftCooldown:0,shiftTime:0,shiftRequest:1}},fc,.01);
 assert.equal(s.vehicle.gear,2,'sequential paddle upshift');assert.ok(s.vehicle.shiftTime>0&&s.vehicle.shiftTime<=.05,'F1 shift cut is very fast');
});

// ===================== true parallel F1 V6 hybrid: MGU-K/ERS + DRS =====================
test('v4.2.0 F1 parallel hybrid: MGU-K torque sums with the V6 on the driveline, ERS modes/deploy and harvesting work',()=>{
 const h=E('f1_v6t'),sp=getSpec(h),hp=sp.hybridProfile;
 assert.equal(hp.parallel,true);assert.equal(hp.mgukKW,120);assert.equal(hp.drsDragReduction,.22);
 assert.deepEqual(ERS_MODES,['recharge','balanced','overtake']);
 assert.equal(normalizeErsMode('charge'),'recharge');assert.equal(normalizeErsMode('auto'),'balanced');
 const c=baseCfg(h,{mode:'overtake'});
 let s=run(initialSimulation(h),c,300); // 3 s WOT
 assert.ok(s.output.kw>360&&s.power.motorKW>50,'ICE + MGU-K summed output '+s.output.kw.toFixed(1)+' + '+s.power.motorKW.toFixed(1));
 assert.ok(s.output.hp>.745699872*360,'hp consistent with combined kW');
 near(s.output.torque-hp.iceKW*1000/Math.max(1,s.power.rpm*Math.PI/30),Math.min(320,s.power.motorKW*1000/Math.max(120,s.power.rpm*Math.PI/30)),25,'MGU-K torque adds to the ICE torque');
 assert.ok(s.power.batteryKW>=0&&s.power.soc<90,'overtake deploys from the ERS store');
 const modes={};for(const m of ERS_MODES){let x=run(initialSimulation(h),baseCfg(h,{mode:m}),200);modes[m]=x.power.motorKW;}
 assert.ok(modes.overtake>modes.balanced&&modes.balanced>modes.recharge,'mode deployment '+JSON.stringify(modes));
 assert.equal(modes.recharge,0);
 // braking/lift-off harvesting refills the store
 let fast=run(initialSimulation(h),baseCfg(h,{mode:'balanced'}),400);const soc0=fast.power.soc;
 const regen=run(fast,{...baseCfg(h,{mode:'recharge',throttle:0,brake:.8})},80);
 assert.ok(regen.power.regenKW>0&&regen.power.soc>soc0,'regen harvest raises SoC '+soc0.toFixed(2)+' → '+regen.power.soc.toFixed(2));
 // ERS unit model bounds
 assert.equal(stepErs(initialErs(hp),{mode:'overtake',throttle:1,speed:80,dt:.05,profile:hp}).deployKW,120);
 assert.ok(stepErs({...initialErs(hp),soc:3},{mode:'overtake',throttle:1,speed:80,dt:.05,profile:hp}).deployKW<=6,'empty store tapers deployment');
});
test('v4.2.0 F1 DRS: opens only above the speed/throttle threshold, cuts drag, and Overtake + DRS reaches 335–345 km/h',()=>{
 assert.equal(drsEligible({drs:true,throttle:1,speed:40}),false);assert.equal(drsEligible({drs:true,throttle:1,speed:60}),true);
 assert.equal(drsEligible({drs:true,throttle:.1,speed:80}),false);assert.equal(drsEligible({drs:false,throttle:1,speed:80}),false);
 assert.equal(drsDragFactor(true,{drsDragReduction:.22}),.78);assert.equal(drsDragFactor(false,{}),1);
 const h=E('f1_v6t'),hp=getSpec(h).hybridProfile;
 const tops={};
 for(const [mode,drs] of [['overtake',true],['balanced',true],['overtake',false],['balanced',false],['recharge',true]]){
  let s=initialSimulation(h),top=0,seenDrs=false;
  for(let i=0;i<4500;i++){s=stepSimulation(s,baseCfg(h,{mode,drs}),.01);top=Math.max(top,s.vehicle.speed*3.6);if(s.power.drsActive)seenDrs=true;}
  tops[mode+(drs?'+DRS':'')]=+top.toFixed(1);if(drs)assert.ok(seenDrs,mode+' DRS opened above threshold');
 }
 assert.ok(tops['overtake+DRS']>=335&&tops['overtake+DRS']<=345,'Overtake + DRS top 45 s = '+tops['overtake+DRS']);
 assert.ok(tops['balanced+DRS']>tops['balanced'],'DRS adds top speed');
 assert.ok(tops['overtake+DRS']>tops['overtake'],'DRS adds top speed in overtake');
 assert.ok(tops['balanced']<315&&tops['balanced']>285,'non-DRS balanced realistic '+tops['balanced']);
 assert.ok(tops['overtake+DRS']>305,'far beyond v4.1.0 series approximation (~305 km/h)');
 assert.ok(tops['overtake+DRS']>tops['balanced+DRS']&&tops['balanced+DRS']>tops['recharge+DRS'],'modes ordered '+JSON.stringify(tops));
 // runtime performance + drivetrain checks still pass all 15
 const r=runPowertrainChecks(h);assert.equal(r.passed,r.total,r.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));
 assert.ok(r.regenWh>0,'braking regenerates');
 const vm=ersViewModel({power:{...initialSimulation(h).power,soc:72,motorKW:80,regenKW:0,drs:true,throttle:1},spec:getSpec(h),vehicle:{speed:80},mode:'overtake'});
 assert.equal(vm.parallel,true);assert.equal(vm.drsActive,true);assert.equal(vm.mode,'overtake');
});

// ===================== run replay & PNG stats card =====================
test('v4.2.0 replay: 20 Hz recording, nearest-frame scrub lookup, monitor history and snapshot rebuild',()=>{
 const e=E('f1_v6t'),c=baseCfg(e,{mode:'overtake',drs:true}),sp=getSpec(e);
 let s=initialSimulation(e);const r=createReplay();
 for(let i=0;i<500;i++){s=stepSimulation(s,c,.01);recordReplayFrame(r,makeReplayFrame(s,c,s.meter.seconds));}
 assert.equal(r.sampleSeconds,.05);assert.ok(r.frames.length>=95&&r.frames.length<=102,'20 Hz frames over 5 s: '+r.frames.length);
 assert.ok(replayDuration(r)>4.5&&replayDuration(r)<=5.2);
 const f=r.frames[10];assert.ok(f.rpm>0&&f.torque>0&&f.fuelUsedL>=0&&f.throttle===1);
 assert.equal(replayFrameAt(r,-5),r.frames[0]);assert.equal(replayFrameAt(r,999),r.frames.at(-1));
 const mid=replayFrameAt(r,f.t);assert.ok(Math.abs(mid.t-f.t)<.03);
 // bounded buffer
 const small=createReplay();for(let i=0;i<REPLAY.maxFrames+50;i++)recordReplayFrame(small,{t:i*.05,rpm:1000});
 assert.equal(small.frames.length,REPLAY.maxFrames);assert.equal(small.full,true);
 // monitor history has 60 sparkline points with finite values
 const hist=replayMonitorHistory(r,replayDuration(r));assert.equal(hist.length,60);assert.ok(hist.every(h=>Number.isFinite(h.rpm)&&Number.isFinite(h.hp)&&Number.isFinite(h.fuel)));
 // snapshot rebuild drives gauges/scene-shaped data
 const snap=buildReplaySnapshot(mid,{engine:e,spec:sp,base:s});
 assert.equal(snap.power.rpm,mid.rpm);assert.ok(Math.abs(snap.vehicle.speed-mid.speedKmh/3.6)<1e-9);assert.equal(snap.output.kw,mid.kw);assert.equal(snap.vehicle.gear,mid.gear);assert.equal(snap.fuel.usedL,mid.fuelUsedL);assert.equal(snap.bench.coolant,mid.coolant);
});
test('v4.2.0 stats card: summary model, mock-canvas drawing, PNG export canvas helper and replay UI wiring',()=>{
 const e=E('flat6'),sp=getSpec(e),v=vehicleSpec(sp),c=baseCfg(e,{selector:'D'});
 let s=initialSimulation(e);const r=createReplay();
 for(let i=0;i<3000;i++){s=stepSimulation(s,c,.01);recordReplayFrame(r,makeReplayFrame(s,c,s.meter.seconds));}
 const m=statsCardModel({replay:r,engine:e,spec:sp,vehicleName:'Flat-6 test coupe',transmissionName:v.transmission.label});
 assert.equal(m.engineName,'Boxer Flat-6 4.0');assert.ok(m.peakHP>300&&m.peakHP<700,'peak hp '+m.peakHP);assert.ok(m.peakTorque>300);
 assert.ok(m.topSpeedKmh>20,'top speed recorded '+m.topSpeedKmh);assert.ok(m.zeroTo100!=null&&m.zeroTo100>1&&m.zeroTo100<12,'0–100 '+m.zeroTo100);
 assert.ok(m.fuelUsedL>0&&m.kmPerL!=null&&m.series.length>=10&&m.frames>250);
 // manual frames: no 0–100 if never reached
 const slow=createReplay();[0,.05,.1].forEach((t,i)=>recordReplayFrame(slow,{t,speedKmh:i*5,rpm:1000,hp:100,kw:75,torque:200,fuelLph:10,fuelUsedL:0,distanceM:i*10}));
 const m2=statsCardModel({replay:slow,engine:e,spec:sp});assert.equal(m2.zeroTo100,null);
 // draw with a mock 2D context: verifies the canvas API calls and text content without a DOM
 const calls=[],texts=[];const grad={addColorStop(){}};
 const ctx=new Proxy({createLinearGradient:()=>grad,fillText:(t)=>{texts.push(String(t));}},{get:(o,k)=>{if(k in o)return o[k];if(k==='fillStyle'||k==='strokeStyle'||k==='font'||k==='lineWidth'||k==='lineJoin'||k==='lineCap'||k==='textAlign')return o[k];return (...a)=>{calls.push(k);};},set:(o,k,v)=>{o[k]=v;return true;}});
 const out=drawStatsCard(ctx,m,CARD_SIZE.w,CARD_SIZE.h);
 assert.equal(out.tiles,6);assert.equal(out.width,1200);assert.equal(out.height,675);
 const joined=texts.join(' | ');
 for(const tok of ['ENGINE CUTAWAY LAB','Boxer Flat-6 4.0','PEAK POWER','PEAK TORQUE','TOP SPEED','0–100 km/h','FUEL USED','SPEED','ENGINE RPM','POWER / TORQUE'])assert.ok(joined.includes(tok),'card text '+tok);
 assert.ok(calls.includes('stroke')&&calls.includes('fill'),'draws shapes');
 const card=src('features/replay/statsCard.js'),panel=src('features/replay/ReplayPanel.jsx');
 for(const tok of ['renderStatsCardCanvas','toDataURL','drawStatsCard'])assert.ok(card.includes(tok),'statsCard '+tok);
 for(const tok of ['replay-panel','replay-play','replay-stop','replay-scrub','replay-rate','replay-card-canvas','replay-download','toBlob','engine-lab-stats-card.png'])assert.ok(panel.includes(tok),'ReplayPanel '+tok);
 const hook=src('app/controller/useReplay.js'),rt=src('app/controller/useLabRuntime.js');
 for(const tok of ['replayToggle','replaySeek','replayStop','applyFrame','replayMonitorHistory','buildReplaySnapshot','statsCardModel'])assert.ok(hook.includes(tok),'useReplay '+tok);
 assert.ok(rt.includes('recordReplayFrame(replayRef.current,makeReplayFrame')&&rt.includes('!c.replayActive'));
 assert.ok(src('app/workspaces/DriveWorkspace.jsx').includes('<ReplayPanel lab={lab}/>'));
});

// ===================== cooling / thermal cutaway + Boxer Flat-6 =====================
test('v4.2.0 thermal: view model maps live cooling physics to tints, flow, glow and overheat cue',()=>{
 const e=E('i4'),sp=getSpec(e);
 const hot=initialCooling(25);hot.coolant=122;hot.blockTemp=170;hot.radiatorOutlet=70;hot.pumpLpm=60;hot.fan=1;hot.thermostat=1;hot.heatKW=90;hot.rejectedKW=75;
 const vm=thermalViewModel({bench:{thermal:hot,coolant:122,exhaust:850},spec:sp,power:{combustion:true,rpm:5000},ignition:true});
 assert.equal(vm.status,'overheat');assert.equal(vm.labelKey,'thermal.state.overheat');assert.ok(vm.flow>0.5&&vm.fanSpeed===1&&vm.coolantHeat>.9&&vm.exhaustHeat>.5&&vm.rejecting);
 assert.notEqual(vm.coolantHex,vm.radiatorOutletHex,'hot outlet vs cool return colours differ');
 const cold=thermalViewModel({bench:{thermal:initialCooling(25),coolant:25},spec:sp,power:{},ignition:false});
 assert.equal(cold.status,'warm');assert.equal(cold.flow,0);assert.ok(cold.jacketHeat<.05);
 assert.equal(tempHex(25).length,7);assert.deepEqual(tempRgb(25),[0x2f,0x8f,0xd8]);assert.deepEqual(tempRgb(200),tempRgb(180));assert.ok(tempFraction(120)>tempFraction(60));
 // cooling solver still closes its energy balance with the new overlay untouched
 const r=stepCooling(initialCooling(90),90,{rpm:4000,combustion:true},{thermalKW:120}, {kw:35}, sp, defaultTune(), .05);
 assert.ok(Math.abs(r.energyResidualKJ)<1e-6&&r.coolant>=90);
 const ts=src('render/assemblies/thermalScene.js'),scene=src('render/EngineScene.js'),hud=src('features/stage/ThermalHud.jsx'),stage=src('features/stage/EngineStage.jsx'),su=src('app/controller/sceneUpdate.js');
 for(const tok of ['buildThermalStage','updateThermalStage','disposeThermalStage','radiator','jacketMat','exhaustMats','hotCurve','coldCurve','fanAngle','flowSpeed'])assert.ok(ts.includes(tok),'thermalScene '+tok);
 for(const tok of ['buildThermalStage','updateThermalStage','thermalViewModel','s.thermal','this.thermalStage'])assert.ok(scene.includes(tok),'EngineScene '+tok);
 assert.ok(thermalScene.disposeThermalStage&&thermalScene.updateThermalStage&&thermalScene.setThermalStageVisible);
 for(const tok of ['thermal-hud','thermal-coolant','thermal-warning','thermalViewModel'])assert.ok(hud.includes(tok),'ThermalHud '+tok);
 for(const tok of ['thermal-toggle','<ThermalHud lab={lab}/>','setThermalView','thermalLegend'])assert.ok(stage.includes(tok),'EngineStage '+tok);
 assert.ok(su.includes('thermal:!!c.thermalView'));
});
test('v4.2.0 Boxer Flat-6: dedicated preset, 4.0 L 9,000 rpm specs, firing order, dyno/checks, manual box and boxer audio',()=>{
 const e=E('flat6');assert.ok(e,'flat6 exists');assert.equal(e.boxer,true);assert.equal(e.bankAngle,90);assert.equal(e.layout,'Opposed · 180° Flat-6');
 assert.deepEqual(e.order,[1,6,2,4,3,5]);assert.equal(e.order.length,6);
 const sp=getSpec(e);near(sp.cc,3996,6,'4.0 L flat-six');assert.equal(sp.maxRPM,9000);assert.equal(sp.compression,13.5);assert.ok(sp.liters>3.9&&sp.liters<4.1);
 assert.equal(sp.idleRPM,850);
 const d=runEngineDynoAudit(e);assert.ok(d.pass,'dyno envelope '+JSON.stringify(d));assert.ok(d.peakKW>340&&d.peakKW<420,'peak '+d.peakKW.toFixed(1));assert.ok(d.peakNm>400,'torque '+d.peakNm.toFixed(0));
 const v=vehicleSpec(sp);assert.equal(gearCount(v),6);assert.equal(v.transmission.kind,'clutch');assert.equal(v.layout,'RWD');assert.equal(v.mass,1340);assert.ok(v.finalDrive>3.5&&v.finalDrive<5);
 const r=runPowertrainChecks(e);assert.equal(r.passed,r.total,r.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));
 assert.equal(manualShiftKind(e,sp),'hpattern');
 assert.ok(searchCatalog('flat 6').some(x=>x.key==='engine:flat6')&&searchCatalog('boxer').some(x=>x.key==='engine:flat6'));
 // distinct boxer exhaust character + harmonics
 const ch=exhaustCharacter(e,'');assert.equal(ch.id,'flat6');assert.ok(ch.burble>1.2&&ch.howl>1.3&&ch.lowThrob>.1,'boxer burble + high-rev scream');
 const p=audioParams({engine:e,rpm:7000,throttle:.9,load:.9});for(const [k,val] of Object.entries(p))if(typeof val==='number')assert.ok(Number.isFinite(val),'audio finite '+k);
 assert.ok(p.firingHz>300,'6-cyl 7,000 rpm firing');
 // geometry: mirrored opposition — both pistons reach max at θ=0 and min at θ=π, and refit the mirror
 const maxZ=boxerPistonTravel(0),minZ=boxerPistonTravel(Math.PI);near(maxZ,BOXER_GEOM.L+BOXER_GEOM.R,1e-9);near(minZ,BOXER_GEOM.L-BOXER_GEOM.R,1e-9);
 near(boxerPistonTravel(.7),boxerPistonTravel(-.7),1e-9);
 const bs=src('render/assemblies/boxerScene.js'),scene=src('render/EngineScene.js');
 for(const tok of ['buildBoxerStage','updateBoxerStage','boxerPistonTravel','BOXER_GEOM','crank throw','opposed','positionBar','cylinderState','piston','chamber','copper','fly'])assert.ok(bs.includes(tok),'boxerScene '+tok);
 for(const tok of ['buildBoxerStage','updateBoxerStage','engine.boxer','this.boxer'])assert.ok(scene.includes(tok),'EngineScene boxer '+tok);
 assert.equal(typeof buildBoxerStage,'function');assert.equal(typeof updateBoxerStage,'function');
});

// ===================== high-quality finger accelerator pedal =====================
test('v4.2.0 pedal: spring-damper return eases back without jump/overshoot, drag target is direct, kickdown detent at 90 %',()=>{
 const rel=simulateRelease(1,700,16);
 assert.equal(rel.value,0,'settles at idle');assert.equal(rel.velocity,0);
 for(let i=1;i<rel.trace.length;i++)assert.ok(rel.trace[i]<=rel.trace[i-1]+1e-9&&rel.trace[i]>=0,'monotonic bounded return');
 const first=rel.trace[1];assert.ok(first<1&&first>.9,'first frame moves gradually, no instant jump: '+first);
 assert.ok(rel.trace[10]<.9&&rel.trace[10]>.15,'eases through mid travel: '+rel.trace[10]);
 const half=rel.trace.findIndex(v=>v<=.5);assert.ok(half>0&&half<25,'half travel within ~400 ms: frame '+half);
 // direct drag snaps without momentum
 const d=dragTarget(.8);assert.deepEqual(d,{value:.8,velocity:0});
 assert.equal(dragTarget(5).value,1);assert.equal(dragTarget('x').value,0);
 // spring pulls to a held target too
 let st={value:.2,velocity:0};for(let i=0;i<20;i++)st=springStep(st,16,{target:.6});assert.ok(st.value>.5&&st.value<=.6+1e-9);
 assert.ok(PEDAL_SPRING.stiffness>0&&PEDAL_SPRING.maxStepMs<=40);
 assert.equal(PEDAL_KICKDOWN,.9);assert.deepEqual(PEDAL_ZONES.slice(-2),[.9,1]);
 assert.equal(crossedKickdown(.8,.95),true);assert.equal(crossedKickdown(.92,.99),false,'fires once per crossing');assert.equal(crossedKickdown(.95,.5),false);
 // haptics: new firmer kickdown + grind patterns exist and fire
 const calls=[],nav={vibrate:p=>{calls.push(p);return true;}};let t=0;const h=createHaptics({nav,now:()=>t});
 assert.ok(HAPTICS_PATTERN.kickdown>HAPTICS_PATTERN.milestone);assert.ok(HAPTICS_PATTERN.grind>=30);
 assert.equal(h.kickdown(),true);assert.equal(calls.at(-1),HAPTICS_PATTERN.kickdown);t+=100;assert.equal(h.grind(),true);assert.equal(calls.at(-1),HAPTICS_PATTERN.grind);
 // pedal component + CSS: ribbed pad, hinge, travel detents, kickdown zone, pointer capture hook, vibration guard
 const acc=src('features/engine/Accelerator.jsx'),hook=src('ui/useProgressivePedal.js'),css=src('styles/v420.css'),index=src('styles/index.css');
 for(const tok of ['pedalPad','pedalPadFace','pedalHinge','pedalTravel','travelFill','PEDAL_ZONES','PEDAL_KICKDOWN','data-kickdown','springStep','useProgressivePedal','onPointerUp={onCancel}','data-throttle={v.toFixed(2)}','--throttle'])assert.ok(acc.includes(tok),'Accelerator '+tok);
 for(const tok of ['setPointerCapture','touch-action','onPointerMove'])assert.ok(hook.includes(tok)||css.includes(tok),'pointer capture/touch '+tok);
 assert.ok(css.includes('rotateX(calc(8deg')&&css.includes('repeating-linear-gradient')&&css.includes('.kickdown')&&css.includes('.clutchPedal')&&css.includes('.hShifter'));
 assert.ok(css.includes('-webkit-touch-callout:none'));
 assert.ok(index.includes("@import './v420.css';"));
 const wb=src('app/Workbench.jsx'),pedals=src('features/drive/Pedals.jsx');
 for(const tok of ['ClutchPedal','lab.setClutch','lab.hPattern','onPress={lab.pressAccelerator}','onRelease={lab.releaseAccelerator}'])assert.ok(wb.includes(tok),'Workbench '+tok);
 for(const tok of ['HShifter','ClutchPedal','manualShiftKind','onPress={pressAccelerator}','onDrag={dragAccelerator}','onRelease={releaseAccelerator}','onCancel={releaseThrottle}'])assert.ok(pedals.includes(tok),'Pedals '+tok);
 const hs=src('features/drive/HShifter.jsx'),cp=src('features/drive/ClutchPedal.jsx'),mh=src('features/drive/ManualHShifter.jsx');
 for(const tok of ['hPatternGate','nearestGateSlot','gateKnob','gate-','onSelect'])assert.ok(hs.includes(tok),'HShifter '+tok);
 for(const tok of ['springStep','clutchBitePoint','clutchReleasePoint','data-testid="clutch-pedal"','setPointerCapture'])assert.ok(cp.includes(tok),'ClutchPedal '+tok);
 for(const tok of ['HShifter','clutch-assist','manual-h-pattern','clutch-state'])assert.ok(mh.includes(tok),'ManualHShifter '+tok);
});

// ===================== v4.2.0 quieter electric motor / inverter audio =====================
test('v4.2.0 electric motor noise: inverter/MGU-K whine is ~17 dB quieter than v3.18 across EV, hybrid and F1 MGU-K',()=>{
 const h=E('hybrid'),f1=E('f1_v6t');
 assert.ok(ELECTRIC_NOISE.evStandby<=.005&&ELECTRIC_NOISE.evLoad<=.01&&ELECTRIC_NOISE.combustionAssist<=.003&&ELECTRIC_NOISE.ceiling<=.015,'tiny noise budget');
 const standby=audioParams({engine:h,rpm:0,throttle:0,combustion:false,motorKW:0,motorRPM:0,regenKW:0});
 const loaded=audioParams({engine:h,rpm:0,throttle:1,combustion:false,motorKW:60,motorRPM:12000,regenKW:0});
 assert.ok(standby.motorWhineGain>0&&standby.motorWhineGain<=.005,'EV standby almost silent '+standby.motorWhineGain);
 assert.ok(loaded.motorWhineGain>standby.motorWhineGain&&loaded.motorWhineGain<=.013,'full-load EV faint whir '+loaded.motorWhineGain);
 const oldStandby=.028,oldLoaded=.028+.050*1,oldAssist=.016;
 const db=a=>20*Math.log10(a);
 assert.ok(db(oldStandby/standby.motorWhineGain)>=15,'EV standby reduction '+db(oldStandby/standby.motorWhineGain).toFixed(1)+' dB (v3.18 → v4.2.0)');
 assert.ok(db(oldLoaded/loaded.motorWhineGain)>=15,'EV full-load reduction '+db(oldLoaded/loaded.motorWhineGain).toFixed(1)+' dB');
 // combustion running: motor assist (incl. F1 MGU-K 120 kW in parallel with the ICE) is a whisper
 const f1wot=audioParams({engine:f1,rpm:12000,throttle:1,load:1,combustion:true,motorKW:120,motorRPM:12000,regenKW:0});
 assert.ok(f1wot.motorWhineGain>0&&f1wot.motorWhineGain<=.005,'F1 MGU-K whine whisper '+f1wot.motorWhineGain);
 assert.ok(db(oldAssist/f1wot.motorWhineGain)>=15,'combustion assist reduction '+db(oldAssist/f1wot.motorWhineGain).toFixed(1)+' dB');
 assert.ok(f1wot.exhaustGain>.8&&f1wot.running,'F1 exhaust untouched');
 // pure EV (Tesla-style) stays softly alive but near-silent, and silent when off
 const tesla=vehicleEngine(findVehicle('tesla-m3p'));const ev=audioParams({engine:tesla,rpm:0,throttle:1,combustion:false,motorKW:200,motorRPM:12000});
 assert.equal(ev.exhaustGain,0);assert.ok(ev.motorWhineGain>0&&ev.motorWhineGain<=.013,'EV faint whir '+ev.motorWhineGain);
 assert.equal(audioActive({ignition:false,power:{combustion:false,phase:'off',motorKW:0,regenKW:0},engine:tesla}),false);
 // softer oscillator: triangle fundamental + darker low-pass, gain still driven by motorWhineGain
 const layer=src('audio/player/graph/motorLayer.js');
 assert.ok(layer.includes("this.motorOsc.type='triangle'")&&!layer.includes("this.motorOsc.type='sawtooth'"),'harsh sawtooth inverter whine removed');
 assert.ok(layer.includes('smooth(this.motorGain.gain,p.motorWhineGain,ctx,.2)'));
 const params=src('audio/model/params.js');
 assert.ok(params.includes('ELECTRIC_NOISE.evStandby+ELECTRIC_NOISE.evLoad')&&params.includes('ELECTRIC_NOISE.combustionAssist')&&params.includes('ceiling:.013'));
});

// ===================== i18n, controller, version docs =====================
test('v4.2.0 i18n & wiring: 808 EN/KO keys, new strings translated, controller keys and docs updated',()=>{
 const ek=Object.keys(EN),kk=Object.keys(KO);assert.equal(ek.length,1012);assert.equal(kk.length,1012);assert.deepEqual([...ek].sort(),[...kk].sort());
 const keys=['pedal.slideHint','pedal.kickdown','pedal.clutch','pedal.clutchAria','gear.hPatternAria','gear.gateAria','gear.hPattern','manual.section','manual.enterHint','manual.hTitle','manual.stalled','manual.grinding','manual.clutchOpen','manual.clutchBite','manual.clutchEngaged','manual.autoClutch','manual.gearNow','manual.note','ers.title','ers.mode.recharge','ers.mode.balanced','ers.mode.overtake','ers.modeAria','ers.soc','ers.deploy','ers.regen','ers.drsOpen','ers.harvesting','ers.deploying','ers.standby','ers.drsActive','ers.drsArmed','ers.drsClosed','ers.deployedWh','ers.harvestedWh','ers.drag','ers.dragOpen','ers.dragClosed','ers.note','ers.hudAria','thermal.title','thermal.toggle','thermal.toggleAria','thermal.state.overheat','thermal.state.hot','thermal.state.normal','thermal.state.warm','thermal.coolant','thermal.block','thermal.radOut','thermal.exhaust','thermal.rejected','thermal.pump','thermal.legend.cold','thermal.legend.hot','thermal.legend.jacket','thermal.legend.exhaust','thermal.overheat','thermal.hudAria','replay.title','replay.section','replay.frames','replay.full','replay.play','replay.pause','replay.stop','replay.speed','replay.scrubAria','replay.peak','replay.top','replay.fuel','replay.cardAria','replay.download','replay.note'];
 for(const k of keys){assert.ok(EN[k]&&EN[k].length>1,'EN '+k);assert.ok(KO[k]&&KO[k].length>1,'KO '+k);assert.notEqual(EN[k],KO[k],k+' translated');}
 assert.ok(EN['app.subtitle'].includes('V4.50')&&KO['app.subtitle'].includes('V4.50'));
 assert.ok(EN['app.subtitle'].includes('Maximum graphics')&&KO['app.subtitle'].includes('최고 화질'));
 const lab=src('app/controller/useEngineLab.js');
 for(const tok of ['clutch,setClutch,clutchAssist,setClutchAssist,hPattern,selectGate,thermalView,setThermalView,drs,setDrs','replayMeta:replay.replayMeta','statsCard:replay.statsCard','evaluateShift','selectGate(g)','useReplay({','replayRef','onReplayRecord','manualSeq','Math.round(g)','grindFeedback'])assert.ok(lab.includes(tok),'useEngineLab '+tok);
 const dw=src('app/workspaces/DriveWorkspace.jsx');
 for(const tok of ['ErsPanel','ReplayPanel','ManualHShifter','spec.hybridProfile?.parallel'])assert.ok(dw.includes(tok),'DriveWorkspace '+tok);
 const stage=src('features/stage/EngineStage.jsx');for(const tok of ['<ErsHud lab={lab}/>','<ThermalHud lab={lab}/>','transmission-toggle','thermal-toggle'])assert.ok(stage.includes(tok),'EngineStage '+tok);
 const pkg=JSON.parse(root('package.json'));assert.equal(pkg.version,'4.5.0');
 const lock=JSON.parse(root('package-lock.json'));assert.equal(lock.version,'4.5.0');assert.equal(lock.packages[''].version,'4.5.0');
 assert.ok(root('CHANGELOG.md').includes('## v4.2.0'));assert.ok(root('README.md').includes('## V4.20'));assert.ok(root('ARCHITECTURE.md').includes('v4.2.0'));
 assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V4.50')"));
});
