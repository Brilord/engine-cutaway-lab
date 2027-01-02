// v4.5.0 — time attack & ghost lap, muffler tuning & 3-band EQ, EV/hybrid battery current cutaway &
// fast charge, auto 60 fps graphics scaling, haptic intensity & pedal calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {baselineInduction} from '../src/core/data/engineOperatingProfiles.js';
import {vehicleEngine,findVehicle} from '../src/core/data/vehicleProfiles.js';
import {TIME_ATTACK,armTimeAttack,createTimeAttack,sampleTimeAttack,buildGhost,ghostAt,ghostTimeAtDistance,liveDelta,speedTrace,bestLapKey,lapLengthFor,bestSectorTimes,lapSummary,SECTOR_COUNT} from '../src/core/sim/timeAttack.js';
import {readTimeAttackStore,writeBestLap,clearBestLap,bestLapFor,sanitizeLapRecord,MAX_BEST_LAPS} from '../src/ui/timeAttackPrefs.js';
import {audioParams,audioTelemetryInput,TURBO_AUDIO,MUFFLER_PRESET_IDS,MUFFLER_PRESETS,MUFFLER_LIMITS,normalizeMuffler,mufflerPresetValues,mufflerTuning,turboCutoffCeiling} from '../src/audio/model/index.js';
import {ELECTRIC_NOISE as EN_BUDGET} from '../src/audio/model/params.js';
import {readMufflerTuning,writeMufflerTuning,readMufflerUserPresets,writeMufflerUserPresets,sanitizeUserMufflers,MAX_USER_MUFFLERS} from '../src/audio/prefs.js';
import {BATTERY_THERMAL,initialBatteryThermal,stepBatteryThermal,fastChargePower,batteryThermalView,batteryLevel} from '../src/core/drivetrain/batteryThermal.js';
import {GRAPHICS_MODES,GRAPHICS_MODE_QUALITY,normalizeGraphicsMode,qualityForMode,modeForQuality,readGraphicsMode,writeGraphicsMode,initialAutoState,autoGraphicsStep,graphicsStatusModel,AUTO_GRAPHICS} from '../src/render/model/autoGraphics.js';
import {scaleHapticPattern,createHaptics,HAPTICS_PATTERN,HAPTICS_INTENSITY_DEFAULT} from '../src/platform/haptics.js';
import {PEDAL_CALIBRATION_DEFAULTS,PEDAL_CURVE_IDS,normalizePedalCalibration,applyPedalCalibration,pedalExponent,pedalTravelForThrottle,pedalCurvePreview} from '../src/ui/pedalCalibration.js';
import {readPedalCalibration,writePedalCalibration,readHapticsIntensity,writeHapticsIntensity} from '../src/ui/prefs.js';
import {statsCardModel} from '../src/core/sim/replay.js';
import {drawStatsCard,CARD_SIZE} from '../src/features/replay/statsCard.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {readSrc,readRoot} from './source-reader.js';
const src=p=>readSrc(p),root=p=>readRoot(p);
const E=id=>ENGINES.find(e=>e.id===id);
const mem=()=>{const d={};return {d,getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=String(v);},removeItem:k=>{delete d[k];}};};
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+': '+a+' vs '+b);
const cfg=(e,over={})=>{const sp=getSpec(e),ind=baselineInduction(e);return {engine:e,ignition:true,selector:'D',targetRPM:sp.maxRPM,throttle:0,brake:0,mode:'auto',load:0,turboType:ind.type,boostLimit:ind.boost,tune:defaultTune(),...over};};
// Drive a whole lap at constant speed (m/s) from distance 0: 20 Hz samples every `speed/20` m.
const runLap=(track,speed,dur=0,t0=100,best=null)=>{let st=armTimeAttack(track);const total=lapLengthFor(track),dt=1/20;
 let ev0=sampleTimeAttack(st,{t:t0,distanceM:0,speedKmh:speed*3.6},best);assert.equal(ev0.status,'running');st=ev0;
 const n=Math.ceil(total/speed/dt)+1;for(let i=1;i<=n;i++){const t=t0+i*dt;st=sampleTimeAttack(st,{t,distanceM:Math.min(total,speed*(t-t0)),speedKmh:speed*3.6},best);if(st.status==='finished')break;if(dur&&st.elapsed>dur)break;}
 return st;};

test('v4.5.0 time attack: armed → starts on movement, three sectors with interpolated splits, finish result',()=>{
 assert.deepEqual(TIME_ATTACK.sectorFractions.length,SECTOR_COUNT);assert.equal(SECTOR_COUNT,3);
 assert.equal(lapLengthFor('flat'),1000);assert.equal(lapLengthFor('touge'),2600);assert.equal(lapLengthFor('circuit'),1900);assert.equal(lapLengthFor('unknown'),TIME_ATTACK.defaultLapM);
 const armed=armTimeAttack('flat');assert.equal(armed.status,'armed');
 assert.equal(sampleTimeAttack(armed,{t:10,distanceM:0,speedKmh:0}),armed,'parked car keeps the timer armed');
 const started=sampleTimeAttack(armed,{t:100,distanceM:0,speedKmh:12});assert.equal(started.status,'running');assert.equal(started.startT,100);assert.equal(started.lastEvent.type,'started');
 const done=runLap('flat',10); // 10 m/s over 1000 m → 100 s
 assert.equal(done.status,'finished');assert.equal(done.splits.length,3);assert.equal(done.sectorTimes.length,3);
 near(done.result.lapTime,100,.05,'lap time');near(done.sectorTimes[0],100/3,.06,'sector 1');near(done.sectorTimes[2],100/3,.06,'sector 3');
 assert.equal(done.result.isNewBest,true);assert.equal(done.result.previousBest,null);assert.equal(done.progress,1);
 assert.equal(done.lastEvent.type,'finished');assert.equal(sampleTimeAttack(done,{t:999,distanceM:1500,speedKmh:10}),done,'finished lap is frozen until reset');
 // reset while running (vehicle reset → distance drops below the start line): back to armed
 const moved=sampleTimeAttack(armTimeAttack('flat'),{t:100,distanceM:100,speedKmh:12});assert.equal(moved.status,'running');
 const run=sampleTimeAttack(moved,{t:105,distanceM:150,speedKmh:36});assert.equal(run.status,'running');assert.equal(run.progress>0,true);
 assert.equal(sampleTimeAttack(run,{t:106,distanceM:1,speedKmh:0}).status,'armed');
 // touge/circuit lap lengths drive the finish distance
 assert.equal(runLap('touge',20).status,'finished');assert.equal(runLap('circuit',16).lastEvent.type,'finished');
});

test('v4.5.0 ghost comparison: best-lap ghost trace, sector deltas, live time/distance/speed gap, speed trace',()=>{
 const bestLap=runLap('flat',10),ghost=buildGhost(bestLap);
 assert.equal(ghost.lapTime,100);assert.equal(ghost.splits.length,3);assert.ok(ghost.samples.length>=2&&ghost.samples.length<=TIME_ATTACK.maxGhostSamples);
 assert.deepEqual(bestSectorTimes(ghost).length,3);
 near(ghostAt(ghost,50).distanceM,500,1.5,'ghost distance at 50 s');near(ghostAt(ghost,50).speedKmh,36,.2,'ghost speed');
 near(ghostTimeAtDistance(ghost,333.33),33.33,.1,'ghost time at sector 1');assert.equal(ghostTimeAtDistance(ghost,2000),null,'past the ghost finish');
 // slower lap (9 m/s) runs behind the ghost: positive time delta, negative distance delta at the same clock
 let st=armTimeAttack('flat');st=sampleTimeAttack(st,{t:0,distanceM:0,speedKmh:9*3.6},ghost);
 for(let i=1;i<=400;i++){st=sampleTimeAttack(st,{t:i/20,distanceM:9*(i/20),speedKmh:9*3.6},ghost);if(i===200)break;}
 const d=liveDelta(st,ghost);assert.ok(d.timeDelta>0,'slower lap is behind: '+d.timeDelta);assert.ok(d.distanceDelta<0,'covered less distance: '+d.distanceDelta);assert.ok(d.speedDeltaKmh<0,'slower speed delta');
 assert.ok(d.ghostProgress!=null&&d.ghostProgress>st.progress,'ghost marker ahead');
 // finish behind the ghost: per-sector deltas positive, not a new best
 const slow=runLap('flat',9,0,0,ghost);assert.equal(slow.result.isNewBest,false);assert.ok(slow.result.deltaToBest>10,'delta to best '+(slow.result.deltaToBest));
 assert.equal(slow.sectorDeltas.length,3);assert.ok(slow.sectorDeltas.every(x=>x>0),'sector deltas behind');
 // faster lap (11 m/s) is a new best with negative sector deltas
 const fast=runLap('flat',11,0,0,ghost);assert.equal(fast.result.isNewBest,true);assert.ok(fast.sectorDeltas.every(x=>x<0),'sector deltas ahead');near(fast.result.lapTime,1000/11,.05);
 const tr=speedTrace(fast.samples);assert.equal(tr.length,TIME_ATTACK.tracePoints);assert.ok(tr.every(v=>v>0&&Number.isFinite(v)));
 const sum=lapSummary(fast);assert.equal(sum.lapTime,fast.result.lapTime);assert.equal(sum.track,'flat');assert.equal(lapSummary(createTimeAttack('flat')),null);
});

test('v4.5.0 time attack storage: best lap per powertrain × track, faster-only overwrite, bounded store, PNG card lap data',()=>{
 const s=mem(),ghost=buildGhost(runLap('flat',10));
 assert.equal(bestLapFor(s,'elantra-n','flat'),null);assert.equal(bestLapFor(s,'elantra-n','touge'),null);
 const r1=writeBestLap(s,'elantra-n','flat',ghost);assert.equal(r1.lapTime,100);assert.equal(bestLapFor(s,'elantra-n','flat').lapTime,100);
 assert.equal(bestLapKey('elantra-n','flat'),'elantra-n|flat');
 const slower=writeBestLap(s,'elantra-n','flat',{...ghost,lapTime:101.5});assert.equal(slower.lapTime,100,'slower lap never overwrites the best');
 const faster=writeBestLap(s,'elantra-n','flat',{...ghost,lapTime:96.2});assert.equal(faster.lapTime,96.2);assert.equal(bestLapFor(s,'elantra-n','flat').lapTime,96.2);
 writeBestLap(s,'m340i','flat',ghost);assert.equal(bestLapFor(s,'m340i','flat').lapTime,100);assert.equal(bestLapFor(s,'elantra-n','flat').lapTime,96.2,'powertrains keep separate best laps');
 writeBestLap(s,'elantra-n','touge',{...ghost,lapTime:210});assert.equal(bestLapFor(s,'elantra-n','touge').lapTime,210);
 clearBestLap(s,'elantra-n','flat');assert.equal(bestLapFor(s,'elantra-n','flat'),null);assert.equal(bestLapFor(s,'elantra-n','touge').lapTime,210,'other entries survive');
 assert.equal(sanitizeLapRecord({lapTime:-5}),null);assert.equal(sanitizeLapRecord({lapTime:10,splits:[1,2,3,4],samples:[[1,2,3],[1e9,-5,1],'x']}).samples.length,1,'out-of-range ghost samples dropped');
 for(let i=0;i<MAX_BEST_LAPS+6;i++)writeBestLap(s,'eng'+i,'flat',{...ghost,lapTime:50+i});
 assert.equal(Object.keys(readTimeAttackStore(s).laps).length,MAX_BEST_LAPS,'store stays bounded to '+MAX_BEST_LAPS);
 const m=statsCardModel({replay:{frames:[]},engine:E('elantra-n'),lap:lapSummary(runLap('flat',10))});
 assert.ok(m.lap&&m.lap.lapTime===100,'stats card model carries the lap');
 const texts=[];const ctx=new Proxy({},{get:(t,k)=>{if(k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='measureText')return()=>({width:10});if(k in t)return t[k];return (...a)=>{if(k==='fillText')texts.push(String(a[0]));};},set:(t,k,v)=>{t[k]=v;return true;}});
 const out=drawStatsCard(ctx,{...m,lap:{...m.lap,isNewBest:true,sectorDeltas:[-.2,.1,.05]}},CARD_SIZE.w,CARD_SIZE.h);
 assert.equal(out.tiles,6);assert.ok(texts.some(x=>x.includes('1:40.00')),'lap time drawn: '+texts.filter(x=>x.includes('s')).slice(0,5));
 assert.ok(texts.some(x=>x.includes('NEW BEST')),'new best banner drawn');assert.ok(texts.some(x=>x.includes('S1 SECTOR'))&&texts.some(x=>x.includes('S3 SECTOR')),'sector strip drawn');
 const card=src('features/replay/statsCard.js');for(const tok of ['m.lap','sectorTimes','SECTOR','TIME ATTACK'])assert.ok(card.includes(tok),'statsCard lap token '+tok);
 assert.ok(src('app/workspaces/DriveWorkspace.jsx').includes('TimeAttackPanel')&&src('features/stage/EngineStage.jsx').includes('TimeAttackHud'));
 assert.ok(src('app/controller/useLabRuntime.js').includes('onTimeAttackSample')&&src('app/controller/useReplay.js').includes('lapSummary'));
});

test('v4.5.0 muffler presets & 3-band EQ: bounded voicings, safety clamps for turbo whistle/cutoff and EV quiet budget',()=>{
 assert.deepEqual(MUFFLER_PRESET_IDS,['stock','sport','titanium','straight']);
 const P=MUFFLER_PRESETS;assert.ok(P.stock.level<P.sport.level&&P.sport.level<P.titanium.level&&P.titanium.level<P.straight.level,'louder up the range');
 assert.ok(P.straight.cutoff>P.sport.cutoff&&P.straight.pop>P.sport.pop&&P.titanium.resonance>P.stock.resonance);
 assert.deepEqual(mufflerPresetValues('titanium'),{preset:'titanium',eqLow:-.5,eqMid:2,eqHigh:2.5,resonance:.5});
 assert.deepEqual(normalizeMuffler({preset:'nope',eqLow:99,eqMid:-99,eqHigh:'x',resonance:5}),{preset:'stock',eqLow:9,eqMid:-9,eqHigh:0,resonance:1});
 const id=mufflerTuning({preset:'stock',eqLow:0,eqMid:0,eqHigh:0,resonance:0});
 assert.equal(id.level,1);assert.equal(id.cutoffScale,1);assert.equal(id.drive,1);assert.equal(id.pop,1);assert.equal(id.resonanceDb,0);assert.equal(id.highDb,0);
 const st=mufflerTuning({preset:'straight',eqLow:1,eqMid:1,eqHigh:3,resonance:.5});assert.ok(st.level>1&&st.cutoffScale>1&&st.pop>1&&st.resonanceDb>0&&st.resonanceQ>.6);
 // forced-induction safety: high shelf trimmed to <= +2 dB, low-pass ceiling bounded, NA keeps +9 dB
 const tr=mufflerTuning({preset:'straight',eqLow:9,eqMid:9,eqHigh:9,resonance:1},{forcedInduction:true});
 assert.ok(tr.highDb<=MUFFLER_LIMITS.turboEqHighMaxDb&&tr.turboEqTrimmed,'turbo high EQ trimmed '+tr.highDb);
 const na=mufflerTuning({preset:'straight',eqLow:9,eqMid:9,eqHigh:9,resonance:1},{forcedInduction:false});assert.equal(na.highDb,9);assert.equal(na.turboEqTrimmed,false);
 assert.ok(na.cutoffScale<=MUFFLER_LIMITS.maxCutoffScale);
 assert.equal(turboCutoffCeiling(1),TURBO_AUDIO.cutoffCeilingHz,'stock muffler keeps the exact v4.4.0 ceiling');
 assert.ok(turboCutoffCeiling(1.26)<=TURBO_AUDIO.cutoffCeilingHz*MUFFLER_LIMITS.turboCutoffCeilingScale+1e-9);
 // audioParams: defaults are the exact v4.4.0 identity (stock muffler == no muffler input)
 const i4=E('i4'),turboIn={engine:i4,rpm:6500,throttle:1,load:1,manifoldBar:2.4,boost:1.4,turboShaftRPM:150000,turboOn:true};
 const base=audioParams({...turboIn}),stock=audioParams({...turboIn,muffler:{preset:'stock',eqLow:0,eqMid:0,eqHigh:0,resonance:0}});
 for(const k of ['cutoffHz','exhaustGain','popGain','drive','turboWhistleHz','turboWhistleGain'])assert.equal(stock[k],base[k],'stock muffler identity '+k);
 assert.equal(stock.mufflerPreset,'stock');assert.equal(stock.eqHighDb,0);
 const loud=audioParams({...turboIn,muffler:{preset:'straight',eqLow:9,eqMid:9,eqHigh:9,resonance:1}});
 assert.ok(loud.cutoffHz<=turboCutoffCeiling(stock.mufflerCutoffScale*MUFFLER_PRESETS.straight.cutoff*(1+9*.006+2*.0035))+.01||loud.cutoffHz<=TURBO_AUDIO.cutoffCeilingHz*MUFFLER_LIMITS.turboCutoffCeilingScale+1e-6,'turbo cutoff capped '+loud.cutoffHz);
 assert.ok(loud.cutoffHz<=TURBO_AUDIO.cutoffCeilingHz*MUFFLER_LIMITS.turboCutoffCeilingScale+1e-6);assert.ok(loud.turboWhistleHz<=TURBO_AUDIO.whistleMaxHz,'whistle ceiling kept');assert.ok(loud.turboWhistleGain<=TURBO_AUDIO.whistleGainCeiling+.0001,'whistle gain kept');
 assert.ok(loud.eqHighDb<=MUFFLER_LIMITS.turboEqHighMaxDb&&loud.turboEqTrimmed,'params trim the turbo high shelf');assert.ok(loud.eqLowDb>0&&loud.eqMidDb>0&&loud.resonanceDb>0);
 const naBase=audioParams({engine:i4,rpm:6000,throttle:1,load:1,boost:0,turboShaftRPM:0,turboOn:false}),naLoud=audioParams({engine:i4,rpm:6000,throttle:1,load:1,boost:0,turboShaftRPM:0,turboOn:false,muffler:{preset:'straight',eqLow:3,eqMid:3,eqHigh:3,resonance:.4}});
 assert.ok(naLoud.exhaustGain>naBase.exhaustGain&&naLoud.cutoffHz>naBase.cutoffHz&&naLoud.popGain>=naBase.popGain,'straight-pipe louder/brighter on NA');
 assert.equal(naLoud.eqHighDb,3);
 // pop & bang intensity follows the muffler pop factor when fuel is cut
 const popBase=audioParams({engine:i4,rpm:5200,throttle:0,load:.5,combustion:true,fuelCut:true,popIntensity:.8}),popLoud=audioParams({engine:i4,rpm:5200,throttle:0,load:.5,combustion:true,fuelCut:true,popIntensity:.8,muffler:{preset:'straight',eqLow:1,eqMid:1,eqHigh:3,resonance:.3}});
 assert.ok(popLoud.popGain>popBase.popGain&&popLoud.popScale>popBase.popScale,'straight-pipe pops stronger');
 // EV / hybrid ultra-quiet motor budget untouched even at max EQ + straight-pipe
 assert.deepEqual(EN_BUDGET,{evStandby:.0038,evLoad:.0075,combustionAssist:.0022,ceiling:.013});
 const hyb=vehicleEngine(findVehicle('tesla-m3p')),hybrid=E('hybrid');
 for(const e of [hyb,hybrid]){const a=audioParams({engine:e,rpm:0,throttle:1,combustion:false,motorKW:380,motorRPM:15000}),b=audioParams({engine:e,rpm:0,throttle:1,combustion:false,motorKW:380,motorRPM:15000,muffler:{preset:'straight',eqLow:9,eqMid:9,eqHigh:9,resonance:1}});assert.ok(b.motorWhineGain<=EN_BUDGET.ceiling+1e-9,e.id+' EV budget held');assert.equal(b.motorWhineGain,a.motorWhineGain,e.id+' EQ does not touch the motor gain');}
 // telemetry carries the muffler state to the audio player
 const ti=audioTelemetryInput(initialSimulation(i4),{muffler:{preset:'straight',eqLow:2,eqMid:1,eqHigh:1,resonance:.3},engine:i4,tune:{camProfile:'stock',boostPct:0},faults:{},turboType:'single',antiLag:false},getSpec(i4));
 assert.equal(ti.muffler.preset,'straight');assert.equal(audioParams({...ti,rpm:4000,combustion:true}).mufflerPreset,'straight');
});

test('v4.5.0 muffler prefs & player EQ chain: local save/restore, user presets bounded, exhaust-only tone chain',()=>{
 const s=mem();assert.deepEqual(readMufflerTuning(s),{preset:'stock',eqLow:0,eqMid:0,eqHigh:0,resonance:0});
 const w=writeMufflerTuning(s,{preset:'titanium',eqLow:20,eqMid:2,eqHigh:-20,resonance:2});assert.deepEqual(w,{preset:'titanium',eqLow:9,eqMid:2,eqHigh:-9,resonance:1});assert.deepEqual(readMufflerTuning(s),w);
 assert.deepEqual(readMufflerUserPresets(s),[]);
 const list=[];for(let i=0;i<MAX_USER_MUFFLERS+4;i++)list.push({name:'  My preset '+i+'  ',preset:'sport',eqLow:1,eqMid:2,eqHigh:i,resonance:.2});
 list.push({name:'my preset 0',preset:'stock'},{name:'',preset:'stock'});
 const clean=sanitizeUserMufflers(list);assert.equal(clean.length,MAX_USER_MUFFLERS);assert.equal(clean[0].name,'My preset 0');assert.ok(clean.every(p=>p.name.length<=28));
 const saved=writeMufflerUserPresets(s,list);assert.equal(saved.length,MAX_USER_MUFFLERS);assert.equal(readMufflerUserPresets(s).length,MAX_USER_MUFFLERS);assert.equal(readMufflerUserPresets(s)[0].eqMid,2);
 // player: exhaust layers feed the toneIn EQ chain; the motor layer stays directly on the mix
 const bus=src('audio/player/graph/exhaustBus.js'),motor=src('audio/player/graph/motorLayer.js');
 for(const tok of ['toneIn','eqLow','eqRes','eqHigh','toneOut','MUFFLER_BANDS','p.eqHighDb','p.resonanceDb'])assert.ok(bus.includes(tok),'exhaustBus '+tok);
 assert.ok(!bus.includes('this.exhaustMod.connect(this.exhaustFilter).connect(this.exhaustBus).connect(this.mix)'),'body layer routed through the EQ chain');
 assert.ok(motor.includes('connect(this.mix)')&&!motor.includes('toneIn'),'motor layer bypasses the EQ chain');
 assert.ok(src('features/lab/TuningWorkshop.jsx').includes('MufflerEqPanel')&&src('features/lab/MufflerEqPanel.jsx').includes('muffler-save'));
});

test('v4.5.0 battery thermal & fast charge: pack heats under load, active cooling, tapered DC charging in the EV solver, hybrid pack state',()=>{
 const evE=vehicleEngine(findVehicle('tesla-m3p'));assert.equal(initialBatteryThermal(E('i4')),null);assert.ok(initialBatteryThermal(evE)&&initialBatteryThermal(E('hybrid')));
 const init=initialBatteryThermal(evE);assert.equal(init.tempC,BATTERY_THERMAL.ambientC);assert.equal(init.level,'cool');
 // 100 kW discharge for 5 minutes heats the pack; active cooling kicks in above the threshold
 let b=init;for(let i=0;i<300;i++)b=stepBatteryThermal(b,{batteryKW:100,ambientC:25,dt:1,profile:getSpec(evE).evProfile});
 assert.ok(b.tempC>init.tempC+1,'pack heats up '+b.tempC);assert.equal(b.activeCooling,false,'still below the active-cooling threshold');
 for(let i=0;i<1700;i++)b=stepBatteryThermal(b,{batteryKW:100,ambientC:25,dt:1,profile:getSpec(evE).evProfile});
 assert.ok(b.tempC>33,'pack reaches the active-cooling zone '+b.tempC);assert.ok(b.heatKW>2.5,'I2R heat '+b.heatKW);assert.equal(b.activeCooling,true,'active cooling above 33 °C');assert.ok(b.coolingKW>0);
 const hot=stepBatteryThermal({...init,tempC:60,ambientC:25},{batteryKW:0,ambientC:25,dt:1,profile:getSpec(evE).evProfile,coolingEnabled:true});
 const hotNo=stepBatteryThermal({...init,tempC:60,ambientC:25},{batteryKW:0,ambientC:25,dt:1,profile:getSpec(evE).evProfile,coolingEnabled:false});
 assert.ok(hot.tempC<60&&hotNo.tempC>hot.tempC,'active cooling cools faster than passive');
 assert.equal(batteryLevel(20),'cool');assert.equal(batteryLevel(40),'normal');assert.equal(batteryLevel(50),'warm');assert.equal(batteryLevel(62),'hot');assert.equal(batteryLevel(80),'critical');
 assert.equal(batteryThermalView(b).levelKey,'battery.thermal.'+batteryThermalView(b).level);
 // fast-charge power curve: full below 55 %, tapered above, zero at 100 %
 assert.equal(fastChargePower(getSpec(evE).evProfile,50),170);assert.equal(fastChargePower(getSpec(evE).evProfile,100),0);
 assert.ok(fastChargePower(getSpec(evE).evProfile,80)<170&&fastChargePower(getSpec(evE).evProfile,80)>0);assert.equal(fastChargePower(getSpec(vehicleEngine(findVehicle('tesla-ms-plaid'))).evProfile,40),250);
 // parked EV with fastCharge on: SOC climbs, battery.charging true, cells warm; without the toggle nothing changes
 const c=cfg(evE,{selector:'P',ignition:false,throttle:0,fastCharge:true});
 let s=initialSimulation(evE);s={...s,power:{...s.power,soc:50}};const soc0=s.power.soc,temp0=s.battery.tempC;
 for(let i=0;i<3000;i++)s=stepSimulation(s,c,.01); // 30 s parked
 assert.ok(s.power.soc>soc0+.5,'fast charge raises SOC '+soc0+'→'+s.power.soc);assert.equal(s.power.charging,true);assert.ok(s.power.fastChargeKW>0);assert.ok(s.power.batteryKW<0,'charging current into the pack');
 assert.ok(s.battery.tempC>temp0&&s.battery.heatKW>1&&s.battery.charging,'cells heat while charging');
 const cOff=cfg(evE,{selector:'P',ignition:false,throttle:0,fastCharge:false});let s2=initialSimulation(evE);s2={...s2,power:{...s2.power,soc:50}};for(let i=0;i<500;i++)s2=stepSimulation(s2,cOff,.01);
 assert.equal(s2.power.soc,50,'no charge without the toggle');assert.equal(s2.battery.charging,false);
 // driving with the toggle on: charging stops once the car moves
 let s3=initialSimulation(evE);const cDrive=cfg(evE,{selector:'D',ignition:true,throttle:1,fastCharge:true});for(let i=0;i<200;i++)s3=stepSimulation(s3,cDrive,.01);
 assert.ok(Math.abs(s3.vehicle.speed)>1,'EV moving');assert.equal(s3.power.fastChargeKW,0,'no fast charge while driving');assert.equal(s3.power.charging,false);
 // series hybrid pack: thermal state present and follows battery power
 const hyb=E('hybrid');let h=initialSimulation(hyb);assert.ok(h.battery&&h.battery.tempC===25);
 for(let i=0;i<400;i++)h=stepSimulation(h,cfg(hyb,{throttle:1}),.01);assert.ok(h.battery.tempC>=25&&Number.isFinite(h.battery.heatKW)&&h.battery.level);
 // 3D stage & HUD wiring
 const hy=src('render/assemblies/hybridScene.js'),scene=src('render/EngineScene.js'),stage=src('features/stage/EngineStage.jsx'),hud=src('features/stage/BatteryHud.jsx');
 for(const tok of ['stepFlow','getPointAt','thermalTint','activeCooling','plate','DISCHARGE','CHARGE','charging'])assert.ok(hy.includes(tok),'hybridScene '+tok);
 for(const tok of ['focusBattery','s.battery||null','updateEv(this.ev,s.power,this.angle,dt,s.battery||null)','updateHybrid(this.hybrid,s.power,this.angle,s.running?dt*s.speed:0,s.battery||null)'])assert.ok(scene.includes(tok),'EngineScene '+tok);
 for(const tok of ['BatteryHud','battery-toggle','focusBattery','batteryView'])assert.ok(stage.includes(tok),'EngineStage '+tok);
 for(const tok of ['battery-hud','fast-charge-toggle','data-battery-temp','data-battery-cooling'])assert.ok(hud.includes(tok),'BatteryHud '+tok);
 assert.ok(src('app/controller/sceneUpdate.js').includes('battery:s.battery||null')&&src('app/controller/sceneUpdate.js').includes('batteryView:!!c.batteryView'));
});

test('v4.5.0 auto 60 fps graphics: Auto/High/Balanced/Battery Saver modes, frame-time controller steps, status badge',()=>{
 assert.deepEqual([...GRAPHICS_MODES],['auto','high','balanced','saver']);assert.deepEqual({...GRAPHICS_MODE_QUALITY},{auto:'high',high:'high',balanced:'adaptive',saver:'eco'});
 assert.equal(qualityForMode('balanced'),'adaptive');assert.equal(qualityForMode('saver'),'eco');assert.equal(modeForQuality('eco'),'saver');assert.equal(modeForQuality('adaptive'),'balanced');assert.equal(modeForQuality('high'),'high');
 assert.equal(normalizeGraphicsMode('ultra'),'high');const s=mem();assert.equal(readGraphicsMode(s),'high','first load keeps maximum graphics');assert.equal(writeGraphicsMode(s,'auto'),'auto');assert.equal(readGraphicsMode(s),'auto');assert.equal(writeGraphicsMode(s,'saver'),'saver');assert.equal(readGraphicsMode(s),'saver');assert.equal(writeGraphicsMode(s,'bogus'),'high');
 // slow frames (>20 ms, below 50 fps) need 4 consecutive samples per step: High → Balanced → Battery Saver
 let a=initialAutoState();assert.equal(a.level,'high');assert.ok(AUTO_GRAPHICS.warmupMs>=12000,'warm-up grace for first load');
 for(let i=0;i<3;i++){a=autoGraphicsStep(a,25);assert.equal(a.level,'high','still counting '+i);}a=autoGraphicsStep(a,25);assert.equal(a.level,'adaptive');assert.equal(a.changes,1);
 for(let i=0;i<4;i++)a=autoGraphicsStep(a,25);assert.equal(a.level,'eco');
 for(let i=0;i<8;i++)a=autoGraphicsStep(a,25);assert.equal(a.level,'eco');assert.equal(a.changes,2,'no change below the lowest tier');
 // severe slowness (<~18 fps) steps down after 2 samples
 let f=initialAutoState();f=autoGraphicsStep(f,60);assert.equal(f.level,'high');f=autoGraphicsStep(f,60);assert.equal(f.level,'adaptive');
 // recovery needs 5 consecutive fast samples (<66 fps threshold) per step
 for(let i=0;i<4;i++){a=autoGraphicsStep(a,12);assert.equal(a.level,'eco','still easing up '+i);}a=autoGraphicsStep(a,12);assert.equal(a.level,'adaptive');
 for(let i=0;i<5;i++)a=autoGraphicsStep(a,12);assert.equal(a.level,'high');
 // neutral frame time (15.15–20 ms) resets streaks; non-finite input is ignored
 let m=autoGraphicsStep(initialAutoState(),25);m=autoGraphicsStep(m,18);assert.equal(m.streakDown,0);assert.equal(m.streakUp,0);assert.equal(autoGraphicsStep(m,NaN).level,m.level);
 // status badge model
 const g=graphicsStatusModel({mode:'auto',effective:'adaptive',frameAvgMs:16.667,pixelRatio:1.5,auto:true});assert.equal(g.fps,60);assert.equal(g.modeKey,'settings.gmode.auto');assert.equal(g.pixelRatio,1.5);
 assert.equal(graphicsStatusModel({mode:'saver',effective:'eco',frameAvgMs:33.3,pixelRatio:1}).fps,30);
 const scene=src('render/EngineScene.js'),ag=src('render/model/autoGraphics.js'),badge=src('features/stage/GraphicsBadge.jsx'),dlg=src('app/dialogs/PreferencesDialog.jsx');
 for(const tok of ['autoGraphicsStep','AUTO_GRAPHICS.sampleMs','autoStart','onGraphics','d.fps','d.gmode'])assert.ok(scene.includes(tok),'EngineScene '+tok);
 assert.ok(scene.includes('frameIntervalFor(effQuality)')&&scene.includes("effQuality==='adaptive'"));
 for(const tok of ['graphicsBadge','data-testid="graphics-badge"','modeKey'])assert.ok(badge.includes(tok),'GraphicsBadge '+tok);
 for(const tok of ['GRAPHICS_MODES','graphics-mode','setGraphicsMode','HapticsCalibration','PedalCalibrationSettings'])assert.ok(dlg.includes(tok),'PreferencesDialog '+tok);
 assert.ok(src('app/controller/useLabPrefs.js').includes('readGraphicsMode')&&src('app/controller/useLabRuntime.js').includes('onGraphics'));
 assert.ok(src('features/stage/EngineStage.jsx').includes('GraphicsBadge'));
 assert.ok(AUTO_GRAPHICS.needUp>=3&&AUTO_GRAPHICS.needDown>=2&&AUTO_GRAPHICS.sampleMs>=1000&&AUTO_GRAPHICS.warmupMs>=12000);
});

test('v4.5.0 haptic intensity & pedal calibration: 0–100 % scaling, test pulse, dead zone / sensitivity / curve, identity defaults',()=>{
 assert.equal(HAPTICS_INTENSITY_DEFAULT,1);assert.deepEqual(HAPTICS_PATTERN.test,[16,40,26]);
 assert.deepEqual(scaleHapticPattern([22,10,12],1),[22,10,12]);assert.equal(scaleHapticPattern(16,1),16);
 assert.deepEqual(scaleHapticPattern([22,10,12],.5),[11,10,6]);assert.equal(scaleHapticPattern(10,.5),5);assert.equal(scaleHapticPattern(1,.1),1,'minimum pulse 1 ms');assert.equal(scaleHapticPattern([8,26,8],0),null);assert.equal(scaleHapticPattern(8,5),8);
 const calls=[];let t=1000;const nav={vibrate:p=>{calls.push(p);return true;}};
 const h=createHaptics({nav,now:()=>t});h.upshift();assert.deepEqual(calls.pop(),HAPTICS_PATTERN.upshift,'default intensity is the stock pattern');
 t+=100;h.setIntensity(.5);h.upshiftHard();assert.deepEqual(calls.pop(),[11,10,6]);
 t+=100;assert.equal(h.test(),true);assert.deepEqual(calls.pop(),[8,40,13],'test vibration scaled');
 t+=100;h.setIntensity(0);calls.length=0;assert.equal(h.upshift(),false);assert.equal(h.test(),false);assert.equal(calls.length,0,'intensity 0 silences everything');
 h.setIntensity(1);t+=100;h.test();assert.deepEqual(calls.pop(),HAPTICS_PATTERN.test);t+=1;h.test();assert.deepEqual(calls.pop(),HAPTICS_PATTERN.test,'test pulse bypasses the cooldown');
 // pedal calibration defaults are the exact identity
 for(const x of [0,.05,.25,.5,.75,.9,1])assert.equal(applyPedalCalibration(x,PEDAL_CALIBRATION_DEFAULTS),x,'default identity '+x);
 assert.equal(pedalExponent('linear',.5),1);assert.deepEqual(normalizePedalCalibration({deadzone:5,sensitivity:-3,curve:'x'}),{deadzone:.25,sensitivity:0,curve:'linear'});
 assert.equal(applyPedalCalibration(.1,{deadzone:.2,curve:'linear',sensitivity:.5}),0);assert.equal(applyPedalCalibration(.2,{deadzone:.2,curve:'linear',sensitivity:.5}),0);
 near(applyPedalCalibration(.6,{deadzone:.2,curve:'linear',sensitivity:.5}),.5,1e-9,'dead zone rescales the rest');assert.equal(applyPedalCalibration(1,{deadzone:.2,curve:'linear',sensitivity:.5}),1);
 assert.ok(pedalExponent('comfort',.5)>pedalExponent('linear',.5)&&pedalExponent('sport',.5)<1);assert.ok(pedalExponent('linear',0)>pedalExponent('linear',1));
 const cal={deadzone:0,curve:'linear',sensitivity:.5};
 assert.ok(applyPedalCalibration(.3,{...cal,curve:'sport'})>applyPedalCalibration(.3,{...cal,curve:'linear'})&&applyPedalCalibration(.3,{...cal,curve:'comfort'})<applyPedalCalibration(.3,{...cal,curve:'linear'}));
 assert.ok(applyPedalCalibration(.3,{...cal,sensitivity:1})>applyPedalCalibration(.3,{...cal,sensitivity:0}));
 for(const curve of PEDAL_CURVE_IDS)for(const sens of [0,.5,1]){const c={deadzone:.1,curve,sensitivity:sens};assert.equal(applyPedalCalibration(0,c),0);near(applyPedalCalibration(1,c),1,1e-9,'full travel reaches 1');let prev=-1;for(let i=0;i<=20;i++){const y=applyPedalCalibration(i/20,c);assert.ok(y>=prev,'monotonic '+curve);prev=y;}near(pedalTravelForThrottle(.5,c),c.deadzone+Math.pow(.5,1/pedalExponent(curve,sens))*.9,1e-6);}
 assert.equal(pedalCurvePreview(PEDAL_CALIBRATION_DEFAULTS,11).length,11);assert.deepEqual(pedalCurvePreview(PEDAL_CALIBRATION_DEFAULTS,5),[0,.25,.5,.75,1]);
 const s=mem();assert.deepEqual(readPedalCalibration(s),{deadzone:0,sensitivity:.5,curve:'linear'});
 assert.deepEqual(writePedalCalibration(s,{deadzone:.08,sensitivity:.7,curve:'sport'}),{deadzone:.08,sensitivity:.7,curve:'sport'});assert.deepEqual(readPedalCalibration(s),{deadzone:.08,sensitivity:.7,curve:'sport'});
 assert.equal(readHapticsIntensity(s),1);assert.equal(writeHapticsIntensity(s,.6),.6);assert.equal(readHapticsIntensity(s),.6);assert.equal(writeHapticsIntensity(s,4),1);
 assert.ok(src('app/controller/usePedalRamp.js').includes('applyPedalCalibration'));
 assert.ok(src('app/controller/useLabPrefs.js').includes('readPedalCalibration')&&src('app/controller/useLabPrefs.js').includes('setHapticsIntensity')&&src('features/lab/CalibrationSettings.jsx').includes('haptic-test'));
 assert.ok(src('app/controller/useEngineLab.js').includes('pedalCalibration,muffler,graphicsMode'));
});

test('v4.5.0 i18n/docs/version: 1,011 EN = KO keys, all new strings translated, subtitle V4.50, version 4.5.0',()=>{
 const ek=Object.keys(EN),kk=Object.keys(KO);assert.equal(ek.length,1012);assert.equal(kk.length,1012);assert.deepEqual([...ek].sort(),[...kk].sort());
 const keys=['timeattack.title','timeattack.section','timeattack.arm','timeattack.newBest','timeattack.gapTime','battery.hud.title','battery.hud.cellTemp','battery.thermal.hot','battery.fastCharge','battery.toggleAria',
  'settings.gmode','settings.gmode.auto','settings.gmode.saver','settings.hapticsIntensity','settings.hapticsTest','settings.pedal.deadzone','settings.pedal.sensitivity','settings.pedal.curve','settings.pedal.curve.sport',
  'muffler.title','muffler.preset.stock','muffler.preset.titanium','muffler.preset.straight','muffler.eqLow','muffler.eqMid','muffler.eqHigh','muffler.resonance','muffler.save','muffler.apply','graphics.badge.aria'];
 for(const k of keys){assert.ok(EN[k]&&EN[k].length>1,'EN '+k);assert.ok(KO[k]&&KO[k].length>1,'KO '+k);assert.notEqual(EN[k],KO[k],k+' translated');}
 for(const k of ['timeattack.title','battery.hud.title','muffler.title','settings.gmode','settings.pedal.curve.sport'])assert.ok(KO[k].match(/[가-힣]/),'KO Korean '+k);
 assert.ok(EN['app.subtitle'].includes('V4.50')&&EN['app.subtitle'].includes('Maximum graphics'));assert.ok(KO['app.subtitle'].includes('V4.50')&&KO['app.subtitle'].includes('최고 화질'));
 const pkg=JSON.parse(root('package.json')),lock=JSON.parse(root('package-lock.json'));
 assert.equal(pkg.version,'4.5.0');assert.equal(lock.version,'4.5.0');assert.equal(lock.packages[''].version,'4.5.0');
 assert.ok(root('CHANGELOG.md').includes('## v4.5.0'));assert.ok(root('README.md').includes('## V4.50'));
 for(const tok of ['timeAttack.js','batteryThermal.js','autoGraphics.js','muffler.js','pedalCalibration.js','v4.5.0'])assert.ok(root('ARCHITECTURE.md').includes(tok),'ARCHITECTURE '+tok);
 assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V4.50')"));
});
