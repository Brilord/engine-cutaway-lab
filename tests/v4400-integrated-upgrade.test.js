// v4.4.0 — new engine types (Twin-Turbo V12 flagship, Supercharged V8, Inline-5 Turbo, VR6),
// fixed high-pitched turbo/supercharger audio and realistic gear-shift haptics on every path.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES,cylinders} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune,dynoSweep,initialBench} from '../src/core/sim/bench.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {vehicleEngine,findVehicle} from '../src/core/data/vehicleProfiles.js';
import {CATALOG,searchCatalog,engineChipName,engineFamily} from '../src/core/data/powertrainCatalog.js';
import {ENGINE_OPERATING_PROFILES,DYNO_ENVELOPES,baselineInduction} from '../src/core/data/engineOperatingProfiles.js';
import {ENGINE_TANKS,tankLiters} from '../src/core/data/fuelTanks.js';
import {applicationFor} from '../src/core/data/vehicleApplications.js';
import {runEngineDynoAudit,runPowertrainChecks} from '../src/core/analysis/powertrainChecks.js';
import {gearCount,speedAtRPM} from '../src/core/drivetrain/transmission.js';
import {audioParams,audioTelemetryInput,audioAudibility,richExhaustHarmonics,exhaustCharacter,TURBO_AUDIO,isForcedInductionEngine} from '../src/audio/model/index.js';
import {ELECTRIC_NOISE} from '../src/audio/model/params.js';
import {popTraits,turboBlowOffEvent,BOV_LIMITS} from '../src/audio/model/pops.js';
import {renderExhaustOffline,buildBankTables,bandShares} from '../src/audio/offline/audioOffline.js';
import {HAPTICS_PATTERN,SHIFT_MIN_GAP_MS,hPatternShiftPattern,createHaptics,hapticsSupported,tractionPattern} from '../src/platform/haptics.js';
import {hapticEvents,shiftHapticEvent,selectorHapticEvent,dispatchHapticEvent,isPaddleShift,isMotorcycle,hPatternSmoothness} from '../src/platform/hapticTriggers.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {readSrc,readRoot} from './source-reader.js';
const src=p=>readSrc(p),root=p=>readRoot(p);
const E=id=>ENGINES.find(e=>e.id===id);
const group=(arr,g)=>arr.filter((_,i)=>i%g===0);
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+' '+a+' vs '+b);
const run=(s,c,n)=>{for(let i=0;i<n;i++)s=stepSimulation(s,c,.01);return s;};
const cfg=(e,over={})=>{const sp=getSpec(e),ind=baselineInduction(e);return {engine:e,ignition:true,selector:'D',targetRPM:sp.maxRPM,throttle:0,brake:0,mode:'auto',load:0,turboType:ind.type,boostLimit:ind.boost,tune:defaultTune(),...over};};
const NEW_IDS=['v12_tt','v8_sc','i5_turbo','vr6_32'];

// ===================== 1. New engine types =====================
test('v4.4.0 catalog: four distinct new engines are added with no duplicate id, name, layout spec or sound character',()=>{
 for(const id of NEW_IDS){
  const e=E(id);assert.ok(e,'engine '+id);
  assert.equal(ENGINES.filter(x=>x.id===id).length,1,id+' unique');
  assert.ok(ENGINE_OPERATING_PROFILES[id]&&DYNO_ENVELOPES[id],id+' operating + dyno envelope');
  assert.ok(ENGINE_TANKS[id]>0&&applicationFor(id),id+' tank + vehicle application');
  assert.ok(CATALOG.some(x=>x.key==='engine:'+id),id+' in catalog');
  assert.ok(searchCatalog(id).some(x=>x.key==='engine:'+id),id+' id search');
  assert.equal(exhaustCharacter(e,'').id,id,id+' dedicated exhaust character');
  assert.ok(engineChipName(e),id+' chip name');
 }
 assert.equal(CATALOG.length,53);assert.equal(CATALOG.filter(x=>x.kind==='engines').length,42);
 // no duplicates against the existing catalog (names, spec fingerprints, ids)
 const names=ENGINES.map(e=>e.name.toLowerCase());assert.equal(new Set(names).size,ENGINES.length,'no duplicate engine names');
 const fingerprint=e=>{const s=getSpec(e);return [e.layout,s.cylinders,Math.round(s.cc/25),s.compression,s.maxRPM].join('|');};
 assert.equal(new Set(ENGINES.map(fingerprint)).size,ENGINES.length,'no duplicate architecture/spec fingerprint');
 // search by human words finds each new engine
 for(const [q,id] of [['twin turbo v12','v12_tt'],['twin-turbo','v12_tt'],['supercharged','v8_sc'],['roots','v8_sc'],['inline 5 turbo','i5_turbo'],['i5','i5_turbo'],['vr6','vr6_32'],['narrow angle','vr6_32']])
  assert.ok(searchCatalog(q).some(x=>x.key==='engine:'+id),q+' → '+id);
 assert.equal(engineFamily(E('v12_tt')),'V / W');assert.equal(engineFamily(E('i5_turbo')),'Inline / single');assert.equal(engineFamily(E('vr6_32')),'V / W');
});

test('v4.4.0 Twin-Turbo V12 flagship: 6.0 L 60° V12 biturbo, muscular low-mid torque, 7-speed DCT, RWD grand tourer',()=>{
 const e=E('v12_tt'),sp=getSpec(e),v=vehicleSpec(sp);
 assert.equal(e.order.length,12);assert.equal(sp.cylinders,12);assert.equal(sp.layout||e.layout,'V · 60° twin-turbo');
 near(sp.cc,5957,3,'6.0 L displacement');assert.equal(sp.compression,9);assert.equal(sp.maxRPM,7200);assert.equal(sp.fuel,'Gasoline');
 const ind=baselineInduction(e);assert.equal(ind.type,'twin');assert.equal(ind.boost,1.05);assert.equal(isForcedInductionEngine(e),true);
 assert.equal(v.layout,'RWD');assert.equal(gearCount(v),7);assert.equal(v.transmission.kind,'clutch');
 near(v.mass,1720,1);assert.ok(v.finalDrive>=2.4&&v.finalDrive<=5,'final drive '+v.finalDrive);
 for(let g=2;g<=gearCount(v);g++)assert.ok(v.gears[g-1]<v.gears[g-2],'monotonic gear '+g);
 for(let i=1;i<v.gears.length;i++)assert.ok(v.gears[i-1]/v.gears[i]>=1.19,'progressive step '+(v.gears[i-1]/v.gears[i]).toFixed(3));
 assert.ok(v.gears.at(-1)<1,'top gear overdrive');near(speedAtRPM(7200,7,v),440,1);
 assert.equal(tankLiters(e),90);
 const audit=runEngineDynoAudit(e);assert.equal(audit.pass,true,JSON.stringify(audit));
 assert.ok(audit.peakKW>540&&audit.peakKW<660,'twin-turbo V12 power '+audit.peakKW);
 assert.ok(audit.peakNm>1000&&audit.peakNm<1200,'twin-turbo V12 torque '+audit.peakNm);
 const pts=dynoSweep(e,'twin',1.05,defaultTune(),initialBench(90));
 const low=pts.find(p=>p.rpm>=2000),peakT=Math.max(...pts.map(p=>p.torque));
 assert.ok(low.torque/peakT>.8,'muscular low-mid torque: 2,000 rpm has '+(100*low.torque/peakT).toFixed(0)+' % of peak');
 const chk=runPowertrainChecks(e);assert.equal(chk.passed,chk.total,chk.checks.filter(c=>!c.pass).map(c=>c.label).join(', '));
 assert.equal(exhaustCharacter(e).id,'v12_tt');assert.ok(exhaustCharacter(e).lowBody>1.25&&exhaustCharacter(e).howl<1,'deep low-mid character');
});

test('v4.4.0 extra engine types: supercharged V8, odd-fire I5 turbo and narrow-angle VR6 run clean in the live solver',()=>{
 const expectations={v8_sc:{cc:6176,cyl:8,type:'roots',rpm:6500,layout:'RWD',gears:8,tank:66,kw:480,nm:974},i5_turbo:{cc:2480,cyl:5,type:'single',rpm:7000,layout:'AWD',gears:7,tank:55,kw:308,nm:492},vr6_32:{cc:3189,cyl:6,type:'none',rpm:6500,layout:'AWD',gears:6,tank:55,kw:185,nm:320}};
 for(const [id,x] of Object.entries(expectations)){
  const e=E(id),sp=getSpec(e),v=vehicleSpec(sp),ind=baselineInduction(e);
  near(sp.cc,x.cc,3,id+' displacement');assert.equal(sp.cylinders,x.cyl);assert.equal(sp.maxRPM,x.rpm);assert.equal(ind.type,x.type,id+' induction');
  assert.equal(v.layout,x.layout);assert.equal(gearCount(v),x.gears);assert.equal(tankLiters(e),x.tank);
  for(let i=1;i<v.gears.length;i++)assert.ok(v.gears[i-1]/v.gears[i]>=1.19,id+' step');
  assert.ok(v.gears.at(-1)<1&&v.finalDrive>2.4&&v.finalDrive<5,id+' gearing');
  const audit=runEngineDynoAudit(e);assert.equal(audit.pass,true,id+' '+JSON.stringify(audit));
  near(audit.peakKW,x.kw,40,id+' peak kW');near(audit.peakNm,x.nm,70,id+' peak Nm');
  const chk=runPowertrainChecks(e);assert.equal(chk.passed,chk.total,id+': '+chk.checks.filter(c=>!c.pass).map(c=>c.label).join(', '));
 }
 // VR6 narrow angle: cylinders stagger in a tight 15° V (bank half-angle 7.5°)
 assert.equal(E('vr6_32').bankAngle,7.5);assert.ok(Math.abs(Math.abs(cylinders(E('vr6_32'))[0].angle)-7.5*Math.PI/180)<1e-9);
 // supercharged V8 makes most of its torque down low for instant response
 const v8pts=dynoSweep(E('v8_sc'),'roots',1.0,defaultTune(),initialBench(90)),v8low=v8pts.find(p=>p.rpm>=1600),v8peak=Math.max(...v8pts.map(p=>p.torque));
 assert.ok(v8low.torque/v8peak>.7,'supercharged V8 instant low-end torque '+(100*v8low.torque/v8peak).toFixed(0)+' %');
 // I5 odd-fire character: half-order rumble present like the NA inline five
 assert.ok(exhaustCharacter(E('i5_turbo')).id==='i5_turbo'&&exhaustCharacter(E('i5_turbo')).quirky>.05);
});

// ===================== 2. Turbo high-pitch fix =====================
const TURBO_POWERTRAINS=[...['elantra-n','m340i','g70-33t','chiron','rx7-fd','tesla-m3p'].slice(0,5).map(id=>vehicleEngine(findVehicle(id))),E('f1_v6t'),E('v12_tt'),E('v8_sc'),E('i5_turbo')];

test('v4.4.0 turbo audio budget: whistle frequency ceiling/gain and exhaust cutoff are dramatically lowered',()=>{
 assert.ok(TURBO_AUDIO.whistleMaxHz<=1400,'whistle ceiling '+TURBO_AUDIO.whistleMaxHz);
 assert.ok(TURBO_AUDIO.whistleRpmScale<.006,'whistle slope '+TURBO_AUDIO.whistleRpmScale);
 assert.ok(TURBO_AUDIO.whistleGainCeiling<=.05,'whistle gain ceiling '+TURBO_AUDIO.whistleGainCeiling);
 assert.ok(TURBO_AUDIO.cutoffScale<.8&&TURBO_AUDIO.cutoffCeilingHz<=4200);
 assert.ok(TURBO_AUDIO.howlScale<.7&&TURBO_AUDIO.sheenScale<.6);
 assert.ok(TURBO_AUDIO.spoolHz>=400&&TURBO_AUDIO.spoolMaxHz<=1100,'warm spool band');
 assert.ok(TURBO_AUDIO.bovWhooshHz<=900&&TURBO_AUDIO.bovFlutterMaxHz<=1000,'BOV stays warm');
 for(const e of TURBO_POWERTRAINS){
  const sp=getSpec(e),rpm=sp.maxRPM;
  const p=audioParams({engine:e,rpm,throttle:1,load:1,manifoldBar:2.6,boost:1.4,turboShaftRPM:150000,turboOn:true});
  assert.equal(p.turboAudio,true,e.id+' forced-induction tone path active');
  assert.ok(p.turboWhistleHz<=TURBO_AUDIO.whistleMaxHz,e.id+' whistle '+p.turboWhistleHz);
  assert.ok(p.turboWhistleGain<=TURBO_AUDIO.whistleGainCeiling+.0001,e.id+' whistle gain '+p.turboWhistleGain);
  assert.ok(p.cutoffHz<=TURBO_AUDIO.cutoffCeilingHz+1,e.id+' warm cutoff '+p.cutoffHz);
  assert.ok(p.turboSpoolGain>0&&p.turboSpoolHz>=TURBO_AUDIO.spoolHz&&p.turboSpoolHz<=TURBO_AUDIO.spoolMaxHz,e.id+' spool whoosh '+p.turboSpoolGain);
  // old v4.3.0 formula was 300 + shaft*0.018 (≈3,000 Hz) and .05 boost (0.07 gain at 1.4 bar): now well under half
  const oldHz=Math.min(6200,300+150000*.018),oldGain=1.4*.05;
  assert.ok(p.turboWhistleHz<oldHz*.45,e.id+' whistle pitch cut: '+p.turboWhistleHz+' vs old '+oldHz);
  assert.ok(p.turboWhistleGain<oldGain*.6,e.id+' whistle gain cut: '+p.turboWhistleGain+' vs old '+oldGain);
 }
 // whistle frequency never climbs past the ceiling even at an extreme turbine speed
 const high=audioParams({engine:E('i4'),rpm:7000,throttle:1,load:1,boost:2,turboShaftRPM:9999999,turboOn:true});
 assert.ok(high.turboWhistleHz<=TURBO_AUDIO.whistleMaxHz&&high.turboWhistleGain<=TURBO_AUDIO.whistleGainCeiling+1e-6);
 // f1_v6t (highest-revving turbo) is now warm: low cutoff, softened howl and sheen
 const f1=audioParams({engine:E('f1_v6t'),rpm:15000,throttle:1,load:1,manifoldBar:2.6,boost:1.4,turboShaftRPM:150000,turboOn:true});
 assert.ok(f1.cutoffHz<=TURBO_AUDIO.cutoffCeilingHz+1);assert.ok(f1.howlGain<=.7,'F1 V6T howl softened '+f1.howlGain);assert.ok(f1.v12SheenGain<=.09,'F1 V6T sheen softened '+f1.v12SheenGain);
 // turbo warmth also lifts the low-mid body relative to the same engine without forced induction
 const i4=E('i4');
 const na=audioParams({engine:i4,rpm:6000,throttle:1,load:1,manifoldBar:1,boost:0,turboShaftRPM:0,turboOn:false});
 const boosted=audioParams({engine:i4,rpm:6000,throttle:1,load:1,manifoldBar:2.4,boost:1.4,turboShaftRPM:150000,turboOn:true});
 assert.ok(boosted.cutoffHz<na.cutoffHz*.8,'turbo low-pass warmer');
 assert.ok(boosted.howlGain<na.howlGain*.7,'turbo howl tucked in');
 assert.ok(boosted.lowBodyGain>na.lowBodyGain&&boosted.punchGain>na.punchGain,'turbo low-mid body lifted');
});

test('v4.4.0 turbo harmonics: upper-harmonic rolloff and warm spectral render (high band share drops)',()=>{
 const share=h=>{let low=0,high=0;for(let k=1;k<=h.harmonics;k++){const m=Math.hypot(h.real[k],h.imag[k]);if(k<=12)low+=m;if(k>=40)high+=m;}return high/Math.max(1e-9,low);};
 for(const e of TURBO_POWERTRAINS){
  const clone={...e,vehicleProfile:{...(e.vehicleProfile||{}),induction:'none'},boostConfig:undefined};
  assert.equal(isForcedInductionEngine(clone),false,e.id+' clone is naturally aspirated');
  const forced=share(richExhaustHarmonics(e,{harmonics:256})),plain=share(richExhaustHarmonics(clone,{harmonics:256}));
  assert.ok(forced<plain,e.id+' upper harmonics rolled off: '+forced.toFixed(3)+' < '+plain.toFixed(3));
 }
 // FFT of the rendered exhaust at high rpm shows energy shifted down (turbo vs NA I4 baseline)
 const SR=22050;
 const render=(e,rpm,boost)=>{const p=audioParams({engine:e,rpm,throttle:1,load:1,manifoldBar:boost?2.4:1,boost:boost||0,turboShaftRPM:boost?150000:0,turboOn:!!boost,combustion:true,fuelCut:false,exhaustPreset:'stock'});const frames=Array.from({length:130},(_,i)=>({t:i*.01,p}));const wav=renderExhaustOffline({frames,sampleDt:.01,tables:buildBankTables(e,''),engine:e,vehicleId:'',sampleRate:SR,volume:.55});return bandShares(wav.subarray(Math.floor(.4*SR),Math.floor(1.15*SR)),SR,[{id:'low',lo:40,hi:250},{id:'mid',lo:250,hi:1200},{id:'high',lo:3000,hi:9000}]);};
 // use the same I4 engine in both renders so only the turbo tone path differs
 const i4=E('i4');const naR=render(i4,6500,0),tbR=render(i4,6500,1.4);
 assert.ok(tbR.high<naR.high,'turbo render has less >3 kHz energy: '+tbR.high+' vs '+naR.high);
 assert.ok(tbR.low+tbR.mid>naR.low+naR.mid,'turbo render stays in the low-mid band');
});

test('v4.4.0 BOV & flutter stay warm/bounded and the v4.2.0 quiet electric noise budget is untouched',()=>{
 const turbo=popTraits(E('i4'),{turboOn:true});
 const bov=turboBlowOffEvent({boost:1.2,throttle:.9},{throttle:0,fuelCut:true},turbo);
 assert.equal(bov.trigger,true);
 assert.equal(bov.whooshHz,TURBO_AUDIO.bovWhooshHz);assert.ok(bov.whooshHz<=BOV_LIMITS.whooshHz&&bov.whooshHz<=900);
 assert.ok(bov.flutterBandMinHz>=300&&bov.flutterBandMaxHz<=1000&&bov.flutterBandMaxHz>=bov.flutterBandMinHz);
 assert.ok(bov.whooshGain<=BOV_LIMITS.maxWhoosh&&bov.flutterGain<=BOV_LIMITS.maxFlutter);
 const voices=src('audio/player/voices.js'),engineAudio=src('audio/player/EngineAudio.js'),noise=src('audio/player/graph/noiseLayers.js');
 assert.ok(voices.includes("'whoosh'")&&!voices.includes('1500,.9'),'BOV whoosh moved away from a 1.5 kHz high-pass');
 assert.ok(voices.includes('bov.whooshHz')&&voices.includes('bov.flutterBandMinHz'));
 assert.ok(!engineAudio.includes("ignition-cut'?1500"),'ignition-cut crack lowered from 1.5 kHz');
 assert.ok(noise.includes('spoolSrc')&&noise.includes('spoolFilter')&&noise.includes('turboSpoolGain'),'warm spool-air layer wired');
 assert.ok(engineAudio.includes('this.spoolSrc'),'spool source disposed');
 // v4.2.0 ultra-quiet electric motor envelope is exactly unchanged and stays far below any turbo gain
 assert.deepEqual(ELECTRIC_NOISE,{evStandby:.0038,evLoad:.0075,combustionAssist:.0022,ceiling:.013});
 for(const e of [E('hybrid'),vehicleEngine(findVehicle('tesla-m3p'))]){const p=audioParams({engine:e,rpm:0,throttle:1,combustion:false,motorKW:380,motorRPM:15000,boost:1.4,turboShaftRPM:150000,turboOn:true});assert.ok(p.motorWhineGain<=ELECTRIC_NOISE.ceiling+1e-9,e.id+' motor whine ceiling');}
 assert.ok(TURBO_AUDIO.whistleGainCeiling>ELECTRIC_NOISE.ceiling,'sanity: turbo budget constants are separate');
});

// ===================== 3. Realistic gear-shift haptics =====================
test('v4.4.0 haptic vocabulary: distinct multi-pulse patterns for every gear-change path',()=>{
 const P=HAPTICS_PATTERN;
 assert.equal(P.upshift,16);assert.ok(Array.isArray(P.upshiftHard)&&P.upshiftHard.length===3&&P.upshiftHard[0]>P.upshift,'hard upshift is punchier');
 assert.ok(P.downshift.length>=3&&P.downshiftBlip.length>=5&&P.downshiftBlip[0]<=P.downshift[0],'rev-match blip + engagement multi-pulse');
 assert.ok(P.paddle<=8&&P.paddleShift.length===3&&P.paddleShift[0]<=8,'DCT/F1 tight click-thump');
 assert.ok(P.motoShift.length===3&&P.motoShift[0]>=10&&P.motoShift[2]>=16,'motorcycle clunk-kick');
 assert.ok(P.neutral.length===3&&P.reverse.length===3&&P.neutral[0]<12&&P.neutral[1]>=20,'soft double-tick detent');
 assert.notDeepEqual(P.neutral,P.reverse,'Neutral and Reverse detents are distinct');
 assert.ok(P.grind>=30&&P.shiftStutter.length>=5,'grind stutter');
 // H-pattern gate detent + clutch-bite thunk scales with clutch smoothness
 const smooth=hPatternShiftPattern(1),dumped=hPatternShiftPattern(0),mid=hPatternShiftPattern(.5);
 assert.equal(smooth.length,3);assert.equal(smooth[0],P.hGateDetent);
 assert.ok(smooth[1]>0&&smooth[1]<dumped[1]&&mid[1]<=dumped[1],'gap widens when the clutch is dumped');
 assert.ok(smooth[2]<mid[2]&&mid[2]<dumped[2],'thunk grows as smoothness falls');
 assert.deepEqual(hPatternShiftPattern(NaN),smooth);assert.ok(hPatternShiftPattern(99)[2]===P.hGateDetent+4,'clamped');
 assert.ok(hPatternSmoothness({clutchAssist:true})>hPatternSmoothness({clutch:.9}));
 assert.ok(hPatternSmoothness({clutch:.2})>hPatternSmoothness({clutch:.9}),'pedal floored can dump the clutch');
 // controller fires every shift family and allows rapid consecutive shifts, but blocks same-instant duplicate buzz
 const calls=[];let t=1000;const nav={vibrate:p=>{calls.push(p);return true;}};const h=createHaptics({nav,now:()=>t});
 assert.equal(h.paddleShift(),true);assert.deepEqual(calls.at(-1),P.paddleShift);t+=30;
 assert.equal(h.paddleShift(),true,'second quick paddle downshift fires too');assert.equal(calls.length,2);
 assert.equal(h.paddleShift(),false,'same-instant (<12 ms) duplicate is gated');assert.equal(calls.length,2);
 t+=SHIFT_MIN_GAP_MS+5;assert.equal(h.upshiftHard(),true);assert.deepEqual(calls.at(-1),P.upshiftHard);
 t+=20;assert.equal(h.downshiftBlip(),true);assert.deepEqual(calls.at(-1),P.downshiftBlip);
 t+=20;assert.equal(h.moto(),true);assert.deepEqual(calls.at(-1),P.motoShift);
 t+=20;const s0=h.lastShiftAt;assert.equal(h.hpattern(0),true);assert.deepEqual(calls.at(-1),hPatternShiftPattern(0));assert.ok(h.lastShiftAt>=s0);
 t+=20;assert.equal(h.neutral(),true);assert.deepEqual(calls.at(-1),P.neutral);
 t+=20;assert.equal(h.reverse(),true);assert.deepEqual(calls.at(-1),P.reverse);
 t+=20;assert.equal(h.grind(),true);assert.deepEqual(calls.at(-1),P.grind);
 // toggle off → no calls; unsupported navigator → graceful false
 h.setEnabled(false);const before=calls.length;t+=100;assert.equal(h.paddleShift(),false);assert.equal(h.hpattern(0),false);assert.equal(h.neutral(),false);assert.equal(calls.length,before,'cancel only after disabling');
 h.setEnabled(true);t+=100;assert.equal(h.upshift(),true);
 const none=createHaptics({nav:null,now:()=>t});assert.equal(none.paddleShift(),false);assert.equal(none.hpattern(0),false);assert.equal(hapticsSupported(null),false);assert.equal(tractionPattern(.05),null);
});

test('v4.4.0 haptic triggers cover Auto, manual H-pattern, paddle/DCT/F1, motorcycle, hybrid, Neutral/Reverse and grind',()=>{
 // Auto upshift: normal vs WOT/redline hard
 assert.equal(shiftHapticEvent({gear:2},{gear:3},{selector:'D',throttle:.3,rpmShare:.4}).type,'upshift');
 assert.equal(shiftHapticEvent({gear:2},{gear:3},{selector:'D',throttle:.9,rpmShare:.6}).type,'upshiftHard');
 assert.equal(shiftHapticEvent({gear:2},{gear:3},{selector:'D',throttle:.3,rpmShare:.9}).type,'upshiftHard');
 // Auto downshift: throttle downshift vs lift-off rev-match blip
 assert.equal(shiftHapticEvent({gear:4},{gear:3},{selector:'D',throttle:.5}).type,'downshift');
 assert.equal(shiftHapticEvent({gear:4},{gear:3},{selector:'D',throttle:.05}).type,'downshiftBlip');
 // sequential / DCT / F1 / motorcycle
 assert.equal(shiftHapticEvent({gear:3},{gear:4},{selector:'M',paddle:true}).type,'paddle');
 assert.equal(shiftHapticEvent({gear:3},{gear:4},{selector:'D',paddle:true}).type,'paddle');
 assert.equal(shiftHapticEvent({gear:3},{gear:2},{selector:'M',moto:true}).type,'moto');
 assert.equal(isMotorcycle(E('bike_i4')),true);assert.equal(isMotorcycle(E('i4')),false);
 assert.equal(isPaddleShift(E('f1_v10'),true,'M'),true);assert.equal(isPaddleShift(E('i4'),false,'M'),true);
 assert.equal(isPaddleShift(E('i4'),true,'D'),false,'automatic road car upshift is not a paddle shift');
 assert.equal(isPaddleShift(E('f1_v10'),true,'D'),true,'F1 keeps the tight paddle character even in auto');
 assert.equal(isPaddleShift(E('hybrid'),true,'M'),false,'hybrid multi-gear shifts use the up/down patterns');
 // manual H-pattern gate: manualSeq bump fires even when gear number stays the same (N→1)
 const gate=shiftHapticEvent({gear:1,manualSeq:0},{gear:1,manualSeq:1},{selector:'M',hPattern:true,clutch:1,clutchAssist:false});
 assert.equal(gate.type,'hpattern');assert.equal(gate.smoothness,.35);
 const gentle=shiftHapticEvent({gear:1,manualSeq:0},{gear:1,manualSeq:1},{selector:'M',hPattern:true,clutchAssist:true});
 assert.ok(gentle.smoothness>gate.smoothness,'clutch assist gives a softer thunk');
 // Neutral / Reverse / drive engagement selector cues; D↔M mode switches stay silent
 assert.equal(selectorHapticEvent('D','N').type,'neutral');assert.equal(selectorHapticEvent('P','R').type,'reverse');
 assert.equal(selectorHapticEvent('N','R').type,'reverse');assert.equal(selectorHapticEvent('R','D').type,'neutral');
 assert.equal(selectorHapticEvent('N','D').type,'neutral');assert.equal(selectorHapticEvent('D','M'),null);assert.equal(selectorHapticEvent('M','M'),null);
 // grind takes priority over a gear change or gate slot
 assert.equal(shiftHapticEvent({gear:2,grindTimer:0},{gear:3,grindTimer:.4,manualSeq:1},{selector:'M',hPattern:true}).type,'grind');
 assert.equal(shiftHapticEvent({gear:2},{gear:2},{selector:'D'}),null,'no change, no buzz');
 assert.equal(shiftHapticEvent({gear:2},{gear:3},{selector:'N'}),null,'Neutral is handled by the selector cue');
 // events + dispatch
 const events=hapticEvents({gear:1},{gear:2,slip:.5},{selector:'D',throttle:.3,rpmShare:.4});
 assert.deepEqual(events.map(e=>e.type),['upshift','traction']);
 const fired=[];const fake={upshift:()=>fired.push('u'),upshiftHard:()=>fired.push('uh'),downshift:()=>fired.push('d'),downshiftBlip:()=>fired.push('db'),paddleShift:()=>fired.push('p'),moto:()=>fired.push('m'),hpattern:s=>fired.push('h'+s),neutral:()=>fired.push('n'),reverse:()=>fired.push('r'),grind:()=>fired.push('g'),traction:s=>fired.push('t'+s)};
 for(const ev of events)dispatchHapticEvent(fake,ev);
 for(const ev of [{type:'upshiftHard'},{type:'downshiftBlip'},{type:'paddle'},{type:'moto'},{type:'hpattern',smoothness:.9},{type:'neutral'},{type:'reverse'},{type:'grind'}])dispatchHapticEvent(fake,ev);
 assert.deepEqual(fired,['u','t0.5','uh','db','p','m','h0.9','n','r','g']);
 // legacy v4.3.0 fake without the new methods still works
 const legacy=[];const old={upshift:()=>legacy.push('u'),downshift:()=>legacy.push('d'),paddle:()=>legacy.push('p'),grind:()=>legacy.push('g'),traction:s=>legacy.push('t'+s)};
 for(const ev of [{type:'paddle'},{type:'downshiftBlip'},{type:'upshiftHard'},{type:'traction',severity:.5}])dispatchHapticEvent(old,ev);
 assert.deepEqual(legacy,['p','d','u','t0.5']);
});

test('v4.4.0 real solver shifts fire the right pattern on every path (auto, H-pattern, paddle, bike, hybrid, queued double shift)',()=>{
 // i4 automatic: accelerate until the box upshifts and confirm the runtime event type
 const i4=E('i4');let s=initialSimulation(i4),prev=s.vehicle;const cAuto=cfg(i4,{throttle:1,load:.5});let autoTypes=[];
 for(let i=0;i<700;i++){s=stepSimulation(s,cAuto,.01);if(s.vehicle.gear!==prev.gear){const ev=hapticEvents(prev,s.vehicle,{selector:'D',throttle:1,rpmShare:s.power.rpm/getSpec(i4).maxRPM});autoTypes.push(ev[0]?.type);prev=s.vehicle;}}
 assert.ok(autoTypes.length>=2&&autoTypes.every(t=>t==='upshift'||t==='upshiftHard'),'auto shifts '+autoTypes.join(','));
 // queued rapid double upshift: two gear changes and two distinct haptic events
 s={...s,vehicle:{...s.vehicle,shiftCooldown:0,shiftTime:0,shiftRequest:2}};prev=s.vehicle;const cMan=cfg(i4,{selector:'M',throttle:0});let shifts=0,types=[];
 for(let i=0;i<160;i++){s=stepSimulation(s,cMan,.01);if(s.vehicle.gear!==prev.gear){shifts++;const ev=hapticEvents(prev,s.vehicle,{selector:'M',paddle:true,hPattern:false,throttle:0});types.push(ev[0]?.type);prev=s.vehicle;}}
 assert.equal(shifts,2,'quick double shift lands both gears ('+types.join(',')+')');assert.deepEqual(types,['paddle','paddle']);assert.equal(s.vehicle.shiftRequest,0);
 // manual H-pattern (flat6): clutch floored gate shift → hpattern event with heavy thunk
 const f6=E('flat6');let h=initialSimulation(f6);const hc=cfg(f6,{selector:'D'});h=run(h,hc,80);let hp=h.vehicle;
 h=stepSimulation(h,{...cfg(f6,{selector:'M',clutch:1,clutchAssist:false,manualSeq:1,manualTarget:2}),ignition:true},.01);
 const hEv=hapticEvents(hp,h.vehicle,{selector:'M',hPattern:true,clutch:1,clutchAssist:false});
 assert.equal(h.vehicle.gear,2);assert.equal(hEv[0].type,'hpattern');assert.equal(hEv[0].smoothness,.35);
 // F1 automatic upshifts keep the tight paddle pattern (step-by-step capture)
 const f1=E('f1_v10'),fsp=getSpec(f1);let f2=initialSimulation(f1),f2prev=f2.vehicle,fEvents=[];const fD=cfg(f1,{throttle:1,load:.3});
 for(let i=0;i<1200;i++){f2=stepSimulation(f2,fD,.01);if(f2.vehicle.gear!==f2prev.gear){const ev=hapticEvents(f2prev,f2.vehicle,{selector:'D',paddle:isPaddleShift(f1,true,'D'),throttle:1,rpmShare:f2.power.rpm/fsp.maxRPM});if(ev[0])fEvents.push(ev[0].type);f2prev=f2.vehicle;}}
 assert.ok(fEvents.length>=1&&fEvents.every(t=>t==='paddle'),'F1 shifts use the tight paddle pattern: '+fEvents.join(','));
 // F1 manual downshift through the queued shiftRequest path → paddle event
 let fm={...f2,vehicle:{...f2.vehicle,shiftCooldown:0,shiftTime:0,shiftRequest:-1}};let fmPrev=fm.vehicle;fm=run(fm,cfg(f1,{selector:'M',throttle:0}),30);
 assert.ok(fm.vehicle.gear<fmPrev.gear,'F1 manual downshift legal at this speed');
 const fmEv=hapticEvents(fmPrev,fm.vehicle,{selector:'M',paddle:true,hPattern:false,throttle:0});
 assert.equal(fmEv[0].type,'paddle');
 // motorcycle in M: sequential shift → moto clunk-kick
 const bk=E('bike_i4'),bsp=getSpec(bk);let b=initialSimulation(bk),bprev=b.vehicle;const bD=cfg(bk,{throttle:1,load:.4});
 for(let i=0;i<220;i++){b=stepSimulation(b,bD,.01);if(b.vehicle.gear!==bprev.gear)bprev=b.vehicle;}
 b={...b,vehicle:{...b.vehicle,shiftCooldown:0,shiftTime:0,shiftRequest:1}};bprev=b.vehicle;b=stepSimulation(b,cfg(bk,{selector:'M',throttle:.7}),.01);
 assert.ok(b.vehicle.gear>bprev.gear);
 const bEv=hapticEvents(bprev,b.vehicle,{selector:'M',moto:true,paddle:true,hPattern:false,throttle:.7});
 assert.equal(bEv[0].type,'moto');
 // hybrid multi-gear automatic shift
 const hy=E('hybrid'),hsp=getSpec(hy);let hs=initialSimulation(hy),hprev=hs.vehicle;const hyC=cfg(hy,{throttle:1,mode:'charge',load:.5});let hyTypes=[];
 for(let i=0;i<900;i++){hs=stepSimulation(hs,hyC,.01);if(hs.vehicle.gear!==hprev.gear){const ev=hapticEvents(hprev,hs.vehicle,{selector:'D',paddle:isPaddleShift(hy,true,'D'),throttle:1,rpmShare:hs.power.rpm/hsp.maxRPM});if(ev[0])hyTypes.push(ev[0].type);hprev=hs.vehicle;}}
 assert.ok(hyTypes.length>=1&&hyTypes.every(t=>t==='upshift'||t==='upshiftHard'),'hybrid shifts '+hyTypes.join(','));
 // runtime/controller wiring: every shift goes through one dispatch, selector cue fires in changeSelector
 const runtime=src('app/controller/useLabRuntime.js');for(const tok of ['hapticEvents','dispatchHapticEvent','isPaddleShift','prevVehicle','hapticsRef.current','hPattern:!!c.hPattern','rpmShare','grindHandled','prevEngineKey'])assert.ok(runtime.includes(tok),'runtime '+tok);
 const lab=src('app/controller/useEngineLab.js');for(const tok of ['selectorHapticEvent(prev,v)','dispatchHapticEvent(hapticsRef.current','grindSeq','grindFeedback'])assert.ok(lab.includes(tok),'controller '+tok);
 assert.ok(!lab.includes("hapticsRef.current?.shift()"),'legacy duplicate shift tick removed from UI handlers');
 const hap=src('platform/haptics.js');for(const tok of ['upshiftHard()','downshiftBlip()','paddleShift()','moto()','hpattern(smoothness','neutral()','reverse()','SHIFT_MIN_GAP_MS'])assert.ok(hap.includes(tok),'haptics '+tok);
});

// ===================== 4. i18n, metadata & docs =====================
test('v4.4.0 i18n/docs: EN and KO cover new engine names/descriptions/characters and haptic notes; version 4.4.0',()=>{
 const ek=Object.keys(EN),kk=Object.keys(KO);
 assert.equal(ek.length,1012);assert.equal(kk.length,1012);assert.deepEqual([...ek].sort(),[...kk].sort());
 for(const id of NEW_IDS){
  for(const pre of ['engine.name.','engine.desc.','sound.character.']){
   const k=pre+id;assert.ok(EN[k]&&EN[k].length>3,'EN '+k);assert.ok(KO[k]&&KO[k].length>3,'KO '+k);
   if(pre!=='engine.name.')assert.notEqual(EN[k],KO[k],k+' translated');
  }
  assert.ok(KO['engine.name.'+id].match(/[가-힣]/),'KO engine name uses Korean '+id);
 }
 assert.ok(EN['settings.hapticsNote'].includes('H-pattern')&&EN['settings.hapticsNote'].includes('Neutral or Reverse')&&EN['settings.hapticsNote'].includes('paddle'));
 assert.ok(KO['settings.hapticsNote'].includes('H패턴')&&KO['settings.hapticsNote'].includes('중립')&&KO['settings.hapticsNote'].includes('패들'));
 assert.ok(EN['app.subtitle'].includes('V4.50')&&EN['app.subtitle'].includes('Maximum graphics'));
 assert.ok(KO['app.subtitle'].includes('V4.50')&&KO['app.subtitle'].includes('최고 화질'));
 // UI consumes the localized new-engine names/descriptions
 assert.ok(src('features/garage/Showroom.jsx').includes("'engine.name.'+engine.id"));
 assert.ok(src('app/workspaces/EngineeringWorkspace.jsx').includes("'engine.desc.'+lab.engine.id"));
 // metadata & docs
 const pkg=JSON.parse(root('package.json')),lock=JSON.parse(root('package-lock.json'));
 assert.equal(pkg.version,'4.5.0');assert.equal(lock.version,'4.5.0');assert.equal(lock.packages[''].version,'4.5.0');
 assert.ok(root('CHANGELOG.md').includes('## v4.4.0'));assert.ok(root('README.md').includes('## V4.50'));assert.ok(root('ARCHITECTURE.md').includes('v4.4.0'));
 assert.ok(root('ARCHITECTURE.md').includes('turboTone.js'));
 assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V4.50')")&&root('scripts/smoke.mjs').includes("count(),42")&&root('scripts/smoke.mjs').includes('Show all 53'));
});
