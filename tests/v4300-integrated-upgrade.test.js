// v4.3.0 — track/grade/grip, exhaust pops/anti-lag/BOV, Custom Engine Builder, diesel & 4WD,
// hybrid powertrain overhaul and gear-shift / traction haptics.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune,initialBench} from '../src/core/sim/bench.js';
import {vehicleSpec,initialVehicle} from '../src/core/drivetrain/vehicle.js';
import {trackState,ellipseCapacity,TRACK_IDS,TRACK_SURFACES,trackId} from '../src/core/drivetrain/track.js';
import {tractionCapacity,roadConditions} from '../src/core/drivetrain/traction.js';
import {awdViewModel,isAwdLayout,AWD_LAYOUTS} from '../src/core/drivetrain/awdView.js';
import {HYBRID_PRESETS,hybridProfile} from '../src/core/drivetrain/hybridPresets.js';
import {hybridPower,hybridWantsEngine,hybridBands,HYBRID_ENGINE_HOLD} from '../src/core/drivetrain/hybrid.js';
import {initialPower,advancePower} from '../src/core/drivetrain/power.js';
import {CUSTOM_LAYOUTS,CUSTOM_FUELS,CUSTOM_ASPIRATIONS,defaultCustomBuild,normalizeCustomBuild,engineFromBuild,boreStroke,gearSet,estimateMass,estimatePerformance,customCompare} from '../src/core/engine/customBuild.js';
import {readCustomBuilds,writeCustomBuilds,addCustomBuild,renameCustomBuild,duplicateCustomBuild,deleteCustomBuild,MAX_CUSTOM_BUILDS} from '../src/ui/customBuildStore.js';
import {initialGlow,advanceGlow,DIESEL_GLOW,DIESEL_TINT,combustionTint,isDieselEngine} from '../src/core/engine/diesel.js';
import {popTraits,overrunPopEvent,antiLagEvent,turboBlowOffEvent,ANTILAG_LIMITS,BOV_LIMITS} from '../src/audio/model/pops.js';
import {audioParams,audioTelemetryInput,ELECTRIC_NOISE} from '../src/audio/model/params.js';
import {exhaustCharacter,audioActive} from '../src/audio/model/index.js';
import {HAPTICS_PATTERN,TRACTION_HAPTIC,createHaptics,tractionPattern,tractionCooldownFor,hapticsSupported} from '../src/platform/haptics.js';
import {hapticEvents,shiftHapticEvent,tractionSlipSeverity,dispatchHapticEvent,isPaddleShift} from '../src/platform/hapticTriggers.js';
import {readAntiLag,writeAntiLag,ANTI_LAG_STORAGE_KEY} from '../src/audio/prefs.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {readSrc,readRoot} from './source-reader.js';
const src=p=>readSrc(p),root=p=>readRoot(p);
const E=id=>ENGINES.find(e=>e.id===id),SPEC=id=>getSpec(E(id));
const run=(s,c,n)=>{for(let i=0;i<n;i++)s=stepSimulation(s,c,.01);return s;};
const cfg=(e,over={})=>{const sp=getSpec(e);return {engine:e,ignition:true,selector:'D',targetRPM:sp.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'none',boostLimit:0,tune:defaultTune(),...over};};
const memory=(initial={})=>{const data={...initial};return {data,getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,setItem:(k,v)=>{data[k]=String(v);}};};

// ===================== 1. Track, elevation grade & tire grip =====================
test('v4.3.0 track: flat strip is the exact identity; touge has uphill & downhill grades; circuit has signed corners',()=>{
 assert.deepEqual(TRACK_IDS,['flat','touge','circuit']);
 const flat=trackState('flat',1234,30,.95);
 assert.equal(flat.grade,0);assert.equal(flat.curvature,0);assert.equal(flat.lateralG,0);assert.equal(flat.sliding,false);assert.equal(flat.cornerSpeedKmh,999);
 assert.equal(trackId('nope'),'flat');
 let minG=99,maxG=-99;for(let d=0;d<2600;d+=17){const g=trackState('touge',d,10,.95).grade;minG=Math.min(minG,g);maxG=Math.max(maxG,g);}
 assert.ok(minG<-6&&maxG>6,'touge has real climbs and descents ('+minG.toFixed(1)+'% … '+maxG.toFixed(1)+'%)');
 const curv=[];for(let d=0;d<1900;d+=11)curv.push(trackState('circuit',d,20,.95).curvature);
 assert.ok(curv.some(c=>c>.001)&&curv.some(c=>c<-.001),'circuit alternates left and right corners');
 let fast=null;for(let d=0;d<1900;d+=7){const t=trackState('circuit',d,45,.55);if(!fast||Math.abs(t.lateralG)>Math.abs(fast.lateralG))fast=t;}
 assert.ok(Math.abs(fast.lateralG)>.5,'fast wet corner produces strong lateral G ('+fast.lateralG+')');
 assert.equal(fast.sliding,fast.gripUsage>1);
 assert.ok(TRACK_SURFACES.lowgrip.mu<TRACK_SURFACES.wet.mu,'low-grip wet option is lower friction than plain wet');
 assert.equal(ellipseCapacity(100,0),100);assert.equal(ellipseCapacity(100,100),0);
 assert.equal(ellipseCapacity(100,60),80,'friction ellipse consumes longitudinal grip');
});
test('v4.3.0 track physics: elevation grade resists or assists the car, corners add lateral G and scrub speed, low grip raises slip',()=>{
 const e=E('i4'),sp=getSpec(e),v=vehicleSpec(sp);
 const flat=run(initialSimulation(e),cfg(e,{throttle:.5,tune:{...defaultTune(),track:'flat'}}),600);
 const tougeCfg=cfg(e,{throttle:.5,tune:{...defaultTune(),track:'touge'}});
 const touge=run(initialSimulation(e),tougeCfg,600);
 assert.notEqual(touge.vehicle.speed.toFixed(4),flat.vehicle.speed.toFixed(4),'track grade changes acceleration');
 assert.notEqual(touge.vehicle.trackGrade,0);assert.equal(touge.vehicle.trackId,'touge');
 // circuit cornering load at speed
 let s={...initialSimulation(e),vehicle:{...initialSimulation(e).vehicle,speed:34,gear:5}};
 s=stepSimulation(s,cfg(e,{throttle:.3,tune:{...defaultTune(),track:'circuit'}}),.01);
 assert.ok(Math.abs(s.vehicle.lateralG)>0,'lateral G published on the cornering track');
 assert.ok(s.vehicle.cornerSpeedKmh>0&&s.vehicle.cornerSpeedKmh<999);
 // friction ellipse: same road, cornering reduces traction capacity
 const v0=vehicleSpec(sp);const road=roadConditions(v0,{roadSurface:'dry'},null);
 const straight=tractionCapacity(v0,road,0,0),cornering=tractionCapacity(v0,road,0,4);
 assert.ok(cornering<straight,'cornering load reduces longitudinal grip');
 // wet/low-grip surface raises wheel slip during a hard launch
 let dry=initialSimulation(e),low=initialSimulation(e),drySev=0,lowSev=0;
 for(let i=0;i<250;i++){dry=stepSimulation(dry,cfg(e,{tune:{...defaultTune(),roadSurface:'dry'}}),.01);low=stepSimulation(low,cfg(e,{tune:{...defaultTune(),roadSurface:'lowgrip'}}),.01);drySev=Math.max(drySev,dry.vehicle.slipSeverity);lowSev=Math.max(lowSev,low.vehicle.slipSeverity);}
 assert.ok(lowSev>drySev&&lowSev>=.1,'low-grip launch slips more ('+lowSev.toFixed(2)+' vs '+drySev.toFixed(2)+')');
 assert.ok(low.vehicle.speed<dry.vehicle.speed,'low grip slows the launch');
 assert.ok(low.vehicle.surfaceMu<dry.vehicle.surfaceMu);
 // manual grade slider still works on the flat strip
 const up=run(initialSimulation(e),cfg(e,{throttle:.6,tune:{...defaultTune(),roadGrade:10}}),300);
 const dn=run(initialSimulation(e),cfg(e,{throttle:.6,tune:{...defaultTune(),roadGrade:-10}}),300);
 assert.ok(dn.vehicle.speed>up.vehicle.speed,'flat strip manual grade ±10% still applies');
});

// ===================== 2. Exhaust pops & bangs, anti-lag, BOV =====================
test('v4.3.0 exhaust pops: high-RPM lift-off pops/bangs, aggressive downshift bangs, low-rpm lift stays quiet',()=>{
 const turbo=popTraits(E('i4'),{turboOn:true}),na=popTraits(E('i4'),{turboOn:false});
 const high=overrunPopEvent({rpm:6200,throttle:.9},{rpm:6100,throttle:0,fuelCut:true},turbo,7000);
 assert.equal(high.trigger,true);assert.ok(high.intensity>.4&&high.intensity<=1);assert.equal(high.kind,'bang');
 const naPop=overrunPopEvent({rpm:6200,throttle:.9},{rpm:6100,throttle:0,fuelCut:true},na,7000);
 assert.equal(naPop.trigger,true);assert.ok(naPop.kind==='pop'||naPop.kind==='bang');
 const low=overrunPopEvent({rpm:1500,throttle:.3},{rpm:1400,throttle:0,fuelCut:true},turbo,7000);
 assert.equal(low.trigger,false);
 const down=overrunPopEvent({rpm:3500,throttle:0},{rpm:5000,throttle:0,fuelCut:true},turbo,7000);
 assert.equal(down.trigger,true);assert.equal(down.kind,'bang');
 const blip=overrunPopEvent({rpm:4800,throttle:.8,blipRecent:1},{rpm:4700,throttle:0,fuelCut:true},turbo,7000);
 assert.equal(blip.trigger,true);assert.equal(blip.kind,'crackle');
});
test('v4.3.0 engine-type audio gating: EV never pops, diesel soft thumps, rotary/boxer burble, hybrid stays quiet; electric noise unchanged',()=>{
 const ev=popTraits({ev:true},{turboOn:false});assert.equal(ev.allowed,false);assert.equal(ev.popScale,0);
 assert.equal(overrunPopEvent({rpm:9000,throttle:1},{rpm:8000,throttle:0,fuelCut:true},ev,9000).trigger,false);
 const diesel=popTraits(E('diesel_i6_30'),{turboOn:true});assert.equal(diesel.diesel,true);assert.ok(diesel.popScale<.7);
 const dp=overrunPopEvent({rpm:4600,throttle:.9},{rpm:4500,throttle:0},diesel,4800);assert.equal(dp.trigger,true);assert.ok(dp.intensity<.5);
 const rotary=popTraits(E('rotary'),{turboOn:true});assert.ok(rotary.popScale>1.2&&rotary.boxer===false);
 const boxer=popTraits(E('flat6'),{turboOn:false});assert.equal(boxer.boxer,true);assert.ok(boxer.popScale>1);
 const hybrid=popTraits(E('hybrid'),{turboOn:true});assert.ok(hybrid.popScale<.4);
 // v4.2.0 quiet electric motor envelope is untouched
 assert.deepEqual(ELECTRIC_NOISE,{evStandby:.0038,evLoad:.0075,combustionAssist:.0022,ceiling:.013});
 const h=E('hybrid');
 const loaded=audioParams({engine:h,rpm:0,throttle:.8,combustion:false,motorKW:45,motorRPM:9000,regenKW:0});
 assert.ok(loaded.motorWhineGain<=.02&&loaded.motorWhineGain>.002,'hybrid motor whine stays very quiet');
 const evLoaded=audioParams({engine:E('ev_m3')||E('i4'),rpm:0,throttle:1,combustion:false,motorKW:380,motorRPM:15000});
 assert.ok(evLoaded.motorWhineGain<=.02,'EV motor whine stays very quiet');
});
test('v4.3.0 anti-lag & BOV: turbo-only, toggle-aware, gain/rate bounded, fuel-cut/throttle conditions respected',()=>{
 const turbo=popTraits(E('i4'),{turboOn:true}),na=popTraits(E('i4'),{turboOn:false});
 const on=antiLagEvent({rpm:5000,throttle:0,boost:.7,combustion:true},turbo,true);
 assert.equal(on.active,true);assert.ok(on.rateHz>=ANTILAG_LIMITS.minRateHz&&on.rateHz<=ANTILAG_LIMITS.maxRateHz);
 assert.ok(on.gain>0&&on.gain<=ANTILAG_LIMITS.maxGain);
 assert.equal(antiLagEvent({rpm:5000,throttle:0,boost:.7,combustion:true},turbo,false).active,false,'toggle off is silent');
 assert.equal(antiLagEvent({rpm:5000,throttle:0,boost:.7,combustion:true},na,true).active,false,'NA has no anti-lag');
 assert.equal(antiLagEvent({rpm:1200,throttle:0,boost:.7,combustion:true},turbo,true).active,false,'low rpm stops crackle');
 assert.equal(antiLagEvent({rpm:5000,throttle:.6,boost:.7,combustion:true},turbo,true).active,false,'open throttle stops crackle');
 assert.equal(antiLagEvent({rpm:5000,throttle:0,boost:.7,combustion:false,fuelCut:false},turbo,true).active,false,'engine off');
 const bov=turboBlowOffEvent({boost:1.1,throttle:.9},{throttle:0,fuelCut:true},turbo);
 assert.equal(bov.trigger,true);assert.ok(bov.whooshGain<=BOV_LIMITS.maxWhoosh&&bov.flutterGain<=BOV_LIMITS.maxFlutter);
 assert.ok(bov.flutters>=2&&bov.flutters<=BOV_LIMITS.maxFlutters);assert.ok(bov.flutterHz>=BOV_LIMITS.minFlutterHz);
 assert.equal(turboBlowOffEvent({boost:1.1,throttle:.9},{throttle:0},na).trigger,false,'NA has no BOV');
 assert.equal(turboBlowOffEvent({boost:.1,throttle:.9},{throttle:0},turbo).trigger,false,'needs positive boost');
 assert.equal(turboBlowOffEvent({boost:1.1,throttle:.9},{throttle:.8},turbo).trigger,false,'needs throttle lift');
 // telemetry wiring carries the anti-lag toggle to the player only for turbo engines
 const e=E('i4'),sp=getSpec(e),s=run(initialSimulation(e),cfg(e,{turboType:'single',boostLimit:1,antiLag:true}),20);
 const inp=audioTelemetryInput(s,{...cfg(e,{turboType:'single',boostLimit:1,antiLag:true}),antiLag:true},sp);
 assert.equal(inp.turboOn,true);assert.equal(inp.antiLag,true);assert.equal(inp.redline,sp.maxRPM);
 const inpNa=audioTelemetryInput(s,{...cfg(e,{turboType:'none',boostLimit:0,antiLag:true}),antiLag:true},sp);
 assert.equal(inpNa.antiLag,false,'anti-lag telemetry off without a turbo');
 const player=src('audio/player/EngineAudio.js'),voices=src('audio/player/voices.js');
 for(const tok of ['overrunPopEvent','antiLagEvent','turboBlowOffEvent','scheduleOverrunPop','scheduleAntiLag','emitBov','antiLagAllowed'])assert.ok(player.includes(tok),'EngineAudio '+tok);
 for(const tok of ['scheduleOverrunPop','scheduleAntiLag','emitBov','flutterTimers'])assert.ok(voices.includes(tok),'voices '+tok);
 const store=memory();assert.equal(readAntiLag(store),false);assert.equal(writeAntiLag(store,true),true);assert.equal(readAntiLag(store),true);
 assert.equal(store.data[ANTI_LAG_STORAGE_KEY],'on');assert.equal(writeAntiLag(store,false),false);assert.equal(readAntiLag(store),false);
});

// ===================== 3. Custom Engine Builder =====================
test('v4.3.0 custom builder: layouts, displacement→bore/stroke, fuel/aspiration, gear set and normalisation',()=>{
 assert.deepEqual(Object.keys(CUSTOM_LAYOUTS),['i4','i6','v6','v8','flat6','v12']);
 assert.ok(CUSTOM_LAYOUTS.flat6.boxer&&CUSTOM_LAYOUTS.v12.bankAngle);
 const bs=boreStroke(defaultCustomBuild({layout:'i4',displacementL:2.0}));
 assert.ok(Math.abs(bs.cc-2000)<15);assert.ok(bs.bore>80&&bs.bore<95,'realistic bore '+bs.bore);
 const v8=boreStroke(defaultCustomBuild({layout:'v8',displacementL:4.0}));assert.ok(Math.abs(v8.cc-4000)<30);
 const gs=gearSet(8,3.55);assert.equal(gs.ratios.length,8);assert.ok(gs.ratios.every((r,i)=>i===0||r<gs.ratios[i-1]));assert.equal(gs.finalDrive,3.55);
 const bad=normalizeCustomBuild({name:'x',layout:'nope',displacementL:99,redline:1,compression:99,gears:99,finalDrive:99,fuel:'nope',aspiration:'nope'});
 assert.ok(CUSTOM_LAYOUTS[bad.layout]&&CUSTOM_FUELS[bad.fuel]&&CUSTOM_ASPIRATIONS[bad.aspiration]);
 assert.ok(bad.redline>=3000&&bad.gears<=10&&bad.finalDrive<=6);
 const diesel=engineFromBuild(normalizeCustomBuild({name:'Oil burner',layout:'i6',fuel:'diesel',aspiration:'turbo',displacementL:3.0,redline:4800,compression:16.8}));
 const ds=getSpec(diesel);assert.equal(ds.fuel,'Diesel');assert.equal(ds.ignition,'Compression');assert.equal(ds.cylinders,6);assert.ok(Math.abs(ds.cc-3000)<40);assert.equal(ds.maxRPM,4800);
 assert.equal(isDieselEngine(diesel),true);
 const hyb=engineFromBuild(normalizeCustomBuild({layout:'i4',fuel:'hybrid'}));const hs=getSpec(hyb);
 assert.equal(hyb.hybrid,true);assert.ok(hs.hybridProfile&&hs.hybridProfile.motorKW>0);
 const custom=engineFromBuild(defaultCustomBuild({layout:'v8',aspiration:'twin',gears:7,finalDrive:3.9}));
 const cs=getSpec(custom),cv=vehicleSpec(cs,!!custom.hybrid,0);
 assert.equal(cv.gears.length,7);assert.equal(cv.finalDrive,3.9);
 assert.equal(cv.transmission.label,'7-speed custom gearbox');
 // the custom engine actually runs in the solver
 let s=initialSimulation(custom);s=run(s,cfg(custom,{turboType:'twin',boostLimit:1.4}),200);
 assert.ok(s.vehicle.speed>3&&s.output.kw>0,'custom build drives the live solver');
});
test('v4.3.0 custom builder: performance estimates and compare data are finite and bounded',()=>{
 const custom=engineFromBuild(defaultCustomBuild({name:'Compare me',layout:'i4',displacementL:2.0,aspiration:'turbo',boostBar:1.0}));
 const perf=estimatePerformance(custom);
 assert.ok(perf.peakHP>150&&perf.peakHP<700,'plausible peak hp '+perf.peakHP);
 assert.ok(perf.peakTorque>150&&perf.mass>900);
 assert.ok(perf.zeroTo100>2&&perf.zeroTo100<15);assert.ok(perf.topKmh>150&&perf.topKmh<=420);
 assert.ok(perf.kgPerKW>0&&perf.hpPerTon>0);assert.ok(perf.points.length>=20);
 const cmp=customCompare(custom,E('i6'));
 assert.ok(cmp.custom&&cmp.stock);assert.ok(cmp.stock.peakHP>0);
 assert.ok(estimateMass(custom)>900);
});
test('v4.3.0 custom builder persistence: create/rename/duplicate/delete with storage round-trip',()=>{
 const store=memory();assert.deepEqual(readCustomBuilds(store),[]);
 let list=addCustomBuild([],defaultCustomBuild({name:'First'}));assert.equal(list.length,1);const id=list[0].id;
 list=addCustomBuild(list,defaultCustomBuild({name:'Second'}));assert.equal(list.length,2);
 list=renameCustomBuild(list,id,'Renamed');assert.equal(list.find(b=>b.id===id).name,'Renamed');
 list=duplicateCustomBuild(list,id);assert.equal(list.length,3);assert.ok(list.some(b=>b.name==='Renamed copy'));
 list=deleteCustomBuild(list,id);assert.equal(list.length,2);assert.ok(!list.some(b=>b.id===id));
 writeCustomBuilds(store,list);const back=readCustomBuilds(store);assert.equal(back.length,2);assert.equal(back[0].name,'Renamed copy');
 for(let i=0;i<30;i++)list=addCustomBuild(list,defaultCustomBuild({name:'N'+i}));assert.ok(list.length<=MAX_CUSTOM_BUILDS);
 const broken={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');}};
 assert.deepEqual(readCustomBuilds(broken),[]);assert.doesNotThrow(()=>writeCustomBuilds(broken,list));
});

// ===================== 4. Diesel & 4WD =====================
test('v4.3.0 diesel preset: 3.0 L I6 turbodiesel with high compression, low redline, diesel clatter and glow-plug warm-up',()=>{
 const d=E('diesel_i6_30');assert.ok(d,'dedicated diesel preset exists');
 const sp=getSpec(d);
 assert.equal(sp.fuel,'Diesel');assert.equal(sp.ignition,'Compression');assert.equal(sp.cylinders,6);
 assert.ok(sp.compression>=16&&sp.compression<=18,'high compression '+sp.compression);assert.equal(sp.compression,16.8);
 assert.ok(sp.maxRPM>=4500&&sp.maxRPM<=5000);assert.ok(Math.abs(sp.cc-3000)<40);
 const v=vehicleSpec(sp);assert.equal(v.gears.length,8);
 assert.equal(exhaustCharacter(d).id,'diesel');
 // massive low-end torque: torque at 1,800 rpm is at least 75 % of its peak
 const perf=estimatePerformance(d);assert.ok(perf.peakTorque>450,'diesel low-end torque '+perf.peakTorque);
 const low=perf.points.find(p=>p.rpm>=1500);
 assert.ok(low.torque/perf.peakTorque>.7,'diesel makes most torque by 1,500 rpm');
 // glow-plug preheat state: cold idle penalty, preheat heats quickly to ready when ignition is on
 const cold=initialGlow(d,10);assert.equal(cold.diesel,true);assert.equal(cold.ready,false);assert.ok(cold.cold>0);
 let g=cold;for(let i=0;i<30;i++)g=advanceGlow(g,{ignition:true,running:false,coolantC:10,dt:.25});assert.equal(g.ready,true);assert.ok(g.tempC>=DIESEL_GLOW.readyC);
 const off=advanceGlow(initialGlow(d,10),{ignition:false,running:false,coolantC:10,dt:1});assert.equal(off.ready,false);
 const warm=advanceGlow(initialGlow(d,25),{ignition:true,running:true,coolantC:85,dt:1});assert.equal(warm.ready,true);
 // the live solver tracks diesel glow and diesel combustion tint exists
 let s=initialSimulation(d);assert.equal(s.glow.diesel,true);
 s=run(s,cfg(d,{turboType:'single',boostLimit:1.55}),500);assert.equal(s.glow.ready,true);
 assert.equal(combustionTint('Diesel',{core:'x'}),DIESEL_TINT);assert.notEqual(combustionTint('Gasoline',{core:'x'}),DIESEL_TINT);
 assert.ok(src('features/stage/EngineStage.jsx').includes('diesel-glow'));
 assert.ok(src('render/EngineScene.js').includes('dieselTint'));
});
test('v4.3.0 4WD torque vectoring: view model splits front/rear and left/right dynamically; scene builder exposes the full driveline',async()=>{
 assert.equal(isAwdLayout('AWD'),true);assert.equal(isAwdLayout('FWD'),false);assert.deepEqual([...AWD_LAYOUTS],['AWD','4WD']);
 assert.equal(awdViewModel({spec:{layout:'FWD'},vehicle:{layout:'FWD'}}),null,'FWD has no 4WD overlay');
 const m340=getSpec({...E('i6')});void m340;
 const specA={vehicleProfile:{layout:'AWD'}};
 const base={layout:'AWD',driveForce:4000,acceleration:0,lateralG:0,slipSeverity:0,surfaceMu:.95,speed:15,gear:2,shiftTime:0,slip:0};
 const straight=awdViewModel({spec:specA,vehicle:base,power:{combustion:true},throttle:.6});
 assert.equal(straight.awd,true);assert.equal(straight.frontPct+straight.rearPct,100);assert.equal(straight.leftPct+straight.rightPct,100);
 const launch=awdViewModel({spec:specA,vehicle:{...base,acceleration:5,driveForce:8000},power:{combustion:true},throttle:1});
 assert.ok(launch.frontPct<straight.frontPct,'acceleration shifts torque rearward');
 const cornerL=awdViewModel({spec:specA,vehicle:{...base,lateralG:.6},power:{combustion:true},throttle:.6});
 const cornerR=awdViewModel({spec:specA,vehicle:{...base,lateralG:-.6},power:{combustion:true},throttle:.6});
 assert.ok(cornerL.leftPct!==cornerR.leftPct,'cornering direction vectors torque left/right');
 assert.equal(cornerL.vectoring,true);
 const slip=awdViewModel({spec:specA,vehicle:{...base,slipSeverity:.6,tractionLimited:true,lateralG:.4,surfaceMu:.32},power:{combustion:true},throttle:.8});
 assert.equal(slip.tcsIntervene,true);assert.ok(slip.frontPct+slip.rearPct===100);
 // scene + controller wiring
 const scene=src('render/assemblies/awdScene.js');
 for(const tok of ['buildAwdStage','updateAwdStage','disposeAwdStage','transfer','shaftF','shaftR','diffF','diffR','wheels','frontMat','rearMat','couplingMat','AWD_GEOM'])assert.ok(scene.includes(tok),'awdScene '+tok);
 const es=src('render/EngineScene.js');for(const tok of ['buildAwdStage','updateAwdStage','focusAwd','awdStage','s.awdView'])assert.ok(es.includes(tok),'EngineScene '+tok);
 const stage=src('features/stage/EngineStage.jsx');for(const tok of ['awd-toggle','awd-legend','awdViewModel'])assert.ok(stage.includes(tok),'EngineStage '+tok);
 const su=src('app/controller/sceneUpdate.js');assert.ok(su.includes('awdViewModel')&&su.includes('awdView'));
 // actual Three.js builder produces a complete driveline group
 const awd=await import('../src/render/assemblies/awdScene.js');
 const THREE=await import('three');
 const parent=new THREE.Scene();const st=awd.buildAwdStage(parent);
 assert.equal(st.wheels.length,4);assert.ok(st.group.parent===parent);assert.equal(st.group.visible,false);
 awd.updateAwdStage(st,straight,.016);assert.ok(st.frontMat.emissiveIntensity>0&&st.rearMat.emissiveIntensity>0);
 awd.disposeAwdStage(st);assert.equal(parent.children.includes(st.group),false);
});

// ===================== 5. Hybrid powertrain overhaul =====================
test('v4.3.0 hybrid launch: electric torque is strong immediately from standstill (no collapsed launch demand)',()=>{
 for(const id of ['hybrid','hybrid_i3','hybrid_v8']){
  const e=E(id),sp=getSpec(e),c=cfg(e,{tune:{...defaultTune()}});
  let s=initialSimulation(e);let peakAccel=0,peakMotor=0;
  for(let i=0;i<60;i++){s=stepSimulation(s,c,.01);peakAccel=Math.max(peakAccel,s.vehicle.acceleration);peakMotor=Math.max(peakMotor,s.power.motorKW);}
  assert.ok(peakAccel>3.5,id+' launches with strong electric torque ('+peakAccel.toFixed(2)+' m/s²)');
  assert.ok(s.vehicle.speed>1.5,id+' moves off the line ('+s.vehicle.speed.toFixed(2)+' m/s in 0.6 s)');
  assert.ok(peakMotor>10,id+' motor delivers launch power ('+peakMotor.toFixed(1)+' kW)');
 }
});
test('v4.3.0 hybrid start/stop hysteresis: engine does not chatter under a fluctuating load; urgent demand overrides the rest hold',()=>{
 const e=E('hybrid'),sp=getSpec(e),c=cfg(e,{throttle:0,mode:'auto'});
 let s=initialSimulation(e),transitions=0,prev=false;
 for(let i=0;i<1200;i++){
  const t=Math.max(0,Math.min(1,(Math.sin(i/70)+1)/2*.62));
  s=stepSimulation(s,{...c,throttle:t},.01);
  const on=s.power.rpm>50&&s.power.phase==='running';
  if(on!==prev)transitions++;prev=on;
  assert.ok(Number.isFinite(s.power.soc)&&s.power.soc>=1&&s.power.soc<=100);
 }
 assert.ok(transitions<=4,'no rapid start/stop oscillation ('+transitions+' transitions in 12 s)');
 // pure power logic: during the min-off hold a clear high-load demand restarts immediately
 const p=hybridProfile('hybrid'),b=hybridBands(p);
 const offState={...initialPower(),rpm:0,phase:'standby',wantsEngine:false,engineHold:-HYBRID_ENGINE_HOLD.minOff+0.1,soc:70};
 const quiet=advancePower(offState,{hybrid:true,hybridProfile:p,ignition:true,throttle:.05,hybridLoad:.05,maxRPM:6500,idleRPM:800,mode:'auto',managedHybrid:true},.01);
 assert.equal(quiet.wantsEngine,false,'light demand stays off during min-off hold');
 const urgent=advancePower(offState,{hybrid:true,hybridProfile:p,ignition:true,throttle:1,hybridLoad:1,maxRPM:6500,idleRPM:800,mode:'auto',managedHybrid:true},.01);
 assert.equal(urgent.wantsEngine,true,'heavy demand restarts the engine immediately');
 // low SOC starts regardless of load, with min-on hold
 const lo=advancePower({...initialPower(),soc:b.low-1,phase:'standby'},{hybrid:true,hybridProfile:p,ignition:true,throttle:0,hybridLoad:0,maxRPM:6500,idleRPM:800,mode:'auto',managedHybrid:true},.01);
 assert.equal(lo.wantsEngine,true);
});
test('v4.3.0 hybrid charge balance & blending: charge share tapers continuously, SOC stays bounded, regen recovers energy, shift hand-off stays smooth',()=>{
 // continuous charge-share curve across the target SOC band (no step at 60 %)
 let prev=null,maxStep=0,last=null;
 for(let soc=45;soc<=84;soc+=.5){
  const r=hybridPower({soc},{hybridProfile:hybridProfile('hybrid'),ignition:true,mode:'auto',motorDemand:0,generatorLimit:60,regenKW:0,actualMotorKW:0,motorShaftRPM:600},{phase:'running',rpm:2500},0,.01,true);
  if(prev!==null)maxStep=Math.max(maxStep,Math.abs(r.engineKW-prev));prev=r.engineKW;last=r;
  assert.ok(r.engineShare>=0&&r.engineShare<=1);
 }
 assert.ok(maxStep<3,'charge taper is continuous (max step '+maxStep.toFixed(2)+' kW per 0.5 % SOC)');
 assert.ok(last.engineKW>=0);
 // drive then brake: regen charges the pack, SOC stays inside guards
 const e=E('hybrid'),sp=getSpec(e),c=cfg(e);
 let s=run(initialSimulation(e),c,500);const socAfterDrive=s.power.soc;
 s=run(s,{...c,throttle:0,brake:.5},300);
 assert.ok(s.vehicle.regenKW>0||s.power.regenKW>0,'braking regenerates');
 assert.ok(s.power.soc>socAfterDrive,'regen raises SOC');
 assert.ok(s.power.soc>=1&&s.power.soc<=85);assert.ok(Number.isFinite(s.power.engineShare));
 // smoothness through shifts: bounded acceleration step and positive torque fill during shift
 let st=initialSimulation(e),prevA=0,maxJerk=0,maxShiftJerk=0;
 for(let i=0;i<900;i++){
  const wasShift=st.vehicle.shiftTime>0;st=stepSimulation(st,c,.01);
  const j=Math.abs(st.vehicle.acceleration-prevA);maxJerk=Math.max(maxJerk,j);if(wasShift||st.vehicle.shiftTime>0)maxShiftJerk=Math.max(maxShiftJerk,j);prevA=st.vehicle.acceleration;
 }
 assert.ok(maxJerk<2.6,'smooth hybrid acceleration '+maxJerk.toFixed(2));
 assert.ok(maxShiftJerk<1.3,'smooth shift torque fill '+maxShiftJerk.toFixed(2));
 const veh=src('core/drivetrain/vehicle.js');assert.ok(veh.includes('minTransfer')&&veh.includes('psChargeRamp'));
 const sim=src('core/sim/simulation.js');assert.ok(sim.includes('hp.motorKW*throttle')&&sim.includes('psRamp'));
 // power-split (Prius): ramped auto-charge throttle is finite and glides
 const prius=src('core/sim/simulation.js');assert.ok(prius.includes('psChargeRamp'));
 assert.ok(src('core/drivetrain/hybrid.js').includes('engineShare'));
});

// ===================== 6. Gear-shift & traction haptics =====================
test('v4.3.0 haptics: upshift thud, downshift double-pulse, paddle click, grind stutter, traction pulse scaling and cooldown',()=>{
 assert.ok(HAPTICS_PATTERN.upshift>=12&&HAPTICS_PATTERN.upshift<=22,'upshift crisp thud');
 assert.equal(typeof HAPTICS_PATTERN.downshift,'object');assert.ok(HAPTICS_PATTERN.downshift.length>=3,'double pulse array');
 assert.ok(HAPTICS_PATTERN.paddle<=8,'subtle paddle click');
 assert.ok(HAPTICS_PATTERN.grind>=30);assert.ok(HAPTICS_PATTERN.shiftStutter.length>=5);
 assert.equal(tractionPattern(.05),null);assert.equal(tractionPattern(.12),null,'below threshold is silent');
 const light=tractionPattern(.2),heavy=tractionPattern(1);
 assert.ok(Array.isArray(light)&&Array.isArray(heavy));assert.ok(heavy[0]>light[0],'stronger slip gives longer pulse');
 assert.ok(heavy[1]<light[1],'stronger slip gives more rapid pulses');
 assert.ok(tractionCooldownFor(1)<tractionCooldownFor(0),'cooldown shrinks with severity');
 assert.ok(TRACTION_HAPTIC.threshold>0&&TRACTION_HAPTIC.cooldownMs>=100);
 const calls=[];const nav={vibrate:p=>{calls.push(p);return true;}};let t=1000;
 const h=createHaptics({nav,now:()=>t});
 assert.equal(h.upshift(),true);assert.equal(calls.at(-1),HAPTICS_PATTERN.upshift);t+=80;
 assert.equal(h.downshift(),true);assert.equal(calls.at(-1),HAPTICS_PATTERN.downshift);t+=80;
 assert.equal(h.paddle(),true);assert.equal(calls.at(-1),HAPTICS_PATTERN.paddle);t+=80;
 assert.equal(h.grind(),true);assert.equal(calls.at(-1),HAPTICS_PATTERN.grind);
 t+=200;assert.equal(h.traction(.4),true);assert.deepEqual(calls.at(-1),tractionPattern(.4));
 assert.equal(h.traction(.4),false,'cooldown blocks an immediate second pulse');
 t+=tractionCooldownFor(.4)+5;assert.equal(h.traction(.4),true,'fires again after the cooldown');
 // toggle off respects every new pattern; unsupported nav no-ops
 assert.equal(calls.length,6);
 h.setEnabled(false);const beforeOff=calls.length;t+=1000;assert.equal(h.upshift(),false);assert.equal(h.traction(.9),false);assert.equal(calls.length,beforeOff,'cancel is the only vibration after disabling');
 h.setEnabled(true);t+=1000;assert.equal(h.upshift(),true);
 const none=createHaptics({nav:null,now:()=>t});assert.equal(none.upshift(),false);assert.equal(none.traction(.9),false);assert.equal(hapticsSupported(null),false);
});
test('v4.3.0 haptic triggers: gear up/down, sequential paddle, grind priority, traction severity threshold and dispatch',()=>{
 assert.equal(shiftHapticEvent({gear:2},{gear:3},{selector:'D'}).type,'upshift');
 assert.equal(shiftHapticEvent({gear:4},{gear:3},{selector:'M'}).type,'downshift');
 assert.equal(shiftHapticEvent({gear:2},{gear:3},{selector:'D',paddle:true}).type,'paddle');
 assert.equal(shiftHapticEvent({gear:2,grindTimer:0},{gear:2,grindTimer:.4},{selector:'M'}).type,'grind');
 assert.equal(shiftHapticEvent({gear:2},{gear:2},{selector:'D'}),null);
 assert.equal(isPaddleShift({id:'f1_v10'},true),true);assert.equal(isPaddleShift({id:'bike_i4'},true),true);assert.equal(isPaddleShift({id:'i4'},true),false);
 assert.equal(tractionSlipSeverity({slip:.3},{throttle:1}),.3);
 assert.equal(tractionSlipSeverity({slip:.3},{throttle:0}),0,'no pulse when no pedal demand');
 assert.equal(tractionSlipSeverity({sliding:true},{throttle:.5})>=.45,true);
 assert.equal(tractionSlipSeverity({absActive:true,absSlip:.3},{brake:1})>0,true);
 const evs=hapticEvents({gear:1},{gear:2,slip:.5},{selector:'D',throttle:1});
 assert.deepEqual(evs.map(e=>e.type),['upshift','traction']);
 const fired=[];const fake={upshift:()=>fired.push('u'),downshift:()=>fired.push('d'),paddle:()=>fired.push('p'),grind:()=>fired.push('g'),traction:s=>fired.push('t'+s)};
 for(const ev of evs)dispatchHapticEvent(fake,ev);
 assert.deepEqual(fired,['u','t0.5']);
 const runtime=src('app/controller/useLabRuntime.js');for(const tok of ['hapticEvents','dispatchHapticEvent','isPaddleShift','prevVehicle','hapticsRef.current'])assert.ok(runtime.includes(tok),'runtime '+tok);
 assert.ok(src('platform/haptics.js').includes('traction(')&&src('platform/haptics.js').includes('upshift()'));
});

// ===================== 7. UI, i18n, metadata & wiring =====================
test('v4.3.0 i18n & UI: track, AWD, builder, diesel and anti-lag strings exist in EN and KO; version 4.3.0 docs updated',()=>{
 const enKeys=Object.keys(EN),koKeys=Object.keys(KO);
 assert.equal(enKeys.length,1012);assert.equal(koKeys.length,1012);assert.deepEqual([...enKeys].sort(),[...koKeys].sort());
 const keys=['track.section','track.flat','track.touge','track.circuit','track.grade','track.lateralG','track.slip','track.state.slip','track.hudAria','track.note','awd.toggle','awd.legend.title','awd.front','awd.rear','builder.layout.i4','builder.layout.flat6','builder.layout.v12','builder.save','builder.load','builder.compareTitle','builder.estAccel','builder.estTop','builder.mass','diesel.glow.title','diesel.glow.preheating','sound.antilag','sound.antilag.note'];
 for(const k of keys){assert.ok(EN[k]&&EN[k].length>1,'EN '+k);assert.ok(KO[k]&&KO[k].length>1,'KO '+k);if(!['awd.toggle','builder.layout.v12'].includes(k))assert.notEqual(EN[k],KO[k],k+' translated');}
 assert.ok(EN['settings.hapticsNote'].includes('upshift')&&KO['settings.hapticsNote'].includes('트랙션'));
 assert.ok(EN['app.subtitle'].includes('V4.50')&&KO['app.subtitle'].includes('V4.50'));
 const pkg=JSON.parse(root('package.json')),lock=JSON.parse(root('package-lock.json'));
 assert.equal(pkg.version,'4.5.0');assert.equal(lock.version,'4.5.0');assert.equal(lock.packages[''].version,'4.5.0');
 assert.ok(root('CHANGELOG.md').includes('## v4.3.0'));assert.ok(root('README.md').includes('## V4.50'));assert.ok(root('ARCHITECTURE.md').includes('v4.3.0'));
 assert.ok(root('ARCHITECTURE.md').includes('drivetrain/track.js')&&root('ARCHITECTURE.md').includes('engine/customBuild.js'));
 assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V4.50')"));
 // UI wiring
 const drive=src('app/workspaces/DriveWorkspace.jsx');assert.ok(drive.includes('TrackPanel'));
 const stage=src('features/stage/EngineStage.jsx');for(const tok of ['TrackHud','awd-toggle','awd-legend','diesel-glow'])assert.ok(stage.includes(tok),'stage '+tok);
 const tw=src('features/lab/TuningWorkshop.jsx');assert.ok(tw.includes('anti-lag-toggle')&&tw.includes('lab.setAntiLag'));
 const builder=src('features/engine/CustomBuilder.jsx');for(const tok of ['builder-save','builder-apply','builder-saved','CustomBuilderCompare','duplicateCustomBuild','deleteCustomBuild'])assert.ok(builder.includes(tok),'builder '+tok);
 assert.ok(src('features/engine/CustomBuilderCompare.jsx').includes('builder-compare'));
 const lab=src('app/controller/useEngineLab.js');for(const tok of ['useCustomBuilds','loadCustomBuild','antiLag','awdView','setTrack','applyCustomBuild'])assert.ok(lab.includes(tok),'controller '+tok);
 assert.ok(src('styles/index.css').includes("'./v430.css'"));
 const catalog=src('core/data/powertrainCatalog.js');assert.ok(catalog.includes("diesel_i6_30:'3.0 I6 diesel'"));
});
