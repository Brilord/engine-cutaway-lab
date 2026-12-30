import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {ENGINES,cylinders} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {addSample} from '../src/core/sim/monitor.js';
import {audioTelemetryInput,audioParams} from '../src/audio/model/index.js';
import {combustionFxState} from '../src/fxModel.js';
import {EngineAudio} from '../src/audio.js';
import {displaySpeed,progressArc,arcPath,ringProgress} from '../src/features/cluster/clusterMath.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {translate} from '../src/ui/i18n/index.js';
import {journalPositions,crankLayout,pistonDetailSpec,valvetrainDetailSpec,intakeDetailSpec,exhaustDetailSpec,turboDetailSpec,blockRibXs,accessorySpec,exhaustHeatTint,beltScrollPerRadian,DRIVE_RATIOS,COUNTERWEIGHT} from '../src/render/mechanics/model.js';

const src=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
const root=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=id=>ENGINES.find(e=>e.id===id);

// ===================== bug fixes =====================
test('v3.13 i18n: the missing common.dismiss key exists in EN/KO (dismiss buttons no longer show a raw key)',()=>{
 assert.ok(EN['common.dismiss']&&KO['common.dismiss'],'common.dismiss present in both languages');
 assert.equal(translate('en','common.dismiss'),'Dismiss');assert.equal(translate('ko','common.dismiss'),'닫기');
 assert.ok(src('UiWidgets.jsx').includes("t('common.dismiss')")&&src('EngineStage.jsx').includes("t('common.dismiss')"));
 const enKeys=Object.keys(EN),koKeys=Object.keys(KO);assert.equal(enKeys.length,681);assert.deepEqual([...enKeys].sort(),[...koKeys].sort());
});

test('v3.13 Prius power-split EV/regen motor whine uses the CURRENT spec (stale mount-time spec bug fixed)',()=>{
 const prius=findVehicle('prius-le'),pe=vehicleEngine(prius),spec=getSpec(pe);
 const cfg={throttle:0,brake:0,faults:{misfire:0,boostLeak:0,overheat:0},turboType:'none',exhaustPreset:'stock',popIntensity:.35,balance:.5,exhaustRoom:'street',exhaustBoost:1,vehicleId:'prius-le',engine:pe};
 const c={engine:pe,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'none',boostLimit:0,tune:{...defaultTune(),payloadKg:75}};
 let s=initialSimulation(pe);for(let i=0;i<250;i++)s=stepSimulation(s,c,.01);
 // lift off: coasting regen feeds the power-split motor → inverter whine must be audible
 const coast={...c,throttle:0};let best=0,bestInput=null;
 for(let i=0;i<40;i++){s=stepSimulation(s,coast,.01);const inp=audioTelemetryInput(s,cfg,spec);const p=audioParams({...inp,engine:pe,vehicleId:'prius-le'});if(p.motorWhineGain>best){best=p.motorWhineGain;bestInput=inp;}}
 assert.ok(bestInput&&bestInput.regenKW>0&&bestInput.motorKW>0,'power-split motor telemetry comes from vehicle.motorAssistKW/regenKW');
 assert.ok(best>0.001,'Prius motor whine gain audible while coasting (v3.18.0 quieter layer): '+best);
 // The old bug: passing the mount-time single-cylinder spec returned zero motor telemetry (0 Hz whine, silent).
 const stale=audioTelemetryInput(s,cfg,getSpec(E('single')));
 assert.equal(stale.motorKW,0);assert.equal(stale.motorRPM,0);
 const staleP=audioParams({...stale,engine:pe,vehicleId:'prius-le'}),bestP=audioParams({...bestInput,engine:pe,vehicleId:'prius-le'});
 assert.equal(staleP.motorWhineHz,92,'v3.18.0 stale spec leaves only the 92 Hz EV standby hum floor');
 assert.ok(bestP.motorWhineGain>staleP.motorWhineGain&&bestP.motorWhineHz>=92,'fixed telemetry drives the inverter above the standby floor level: '+bestP.motorWhineHz+' Hz / '+bestP.motorWhineGain+' vs '+staleP.motorWhineGain);
 // Series hybrid still reads power.motorKW / motorRPM.
 const he=E('hybrid'),hs=getSpec(he);let ss=initialSimulation(he);
 const hc={engine:he,ignition:true,selector:'D',targetRPM:hs.maxRPM,throttle:.7,brake:0,mode:'ev',load:.2,turboType:'none',boostLimit:0,tune:{...defaultTune(),payloadKg:75}};
 for(let i=0;i<250;i++)ss=stepSimulation(ss,hc,.01);
 const hi=audioTelemetryInput(ss,{...cfg,vehicleId:'',engine:he},hs);
 assert.ok(hi.motorKW>0&&hi.motorRPM>0&&hi.combustion===false,'series EV motor telemetry');
 assert.ok(audioParams({...hi,engine:he}).motorWhineGain>0);
 // The hook must derive the current spec inside the clock callback and use the pure helper.
 const hook=src('useEngineLab.js');
 assert.ok(hook.includes("const curSpec=getSpec(c.engine)")&&hook.includes('audioTelemetryInput(s,c,curSpec)'));
 assert.ok(!hook.includes('const psAudio=!!spec.vehicleProfile?.powerSplit'),'no mount-time spec closure left in onTick');
});

test('v3.13 reverse speed reads as a positive km/h magnitude everywhere (gear R shows direction)',()=>{
 const p=findVehicle('elantra-n'),e=vehicleEngine(p),spec=getSpec(e);
 const c={engine:e,ignition:true,targetRPM:spec.maxRPM,tune:{...defaultTune(),payloadKg:75},selector:'R',throttle:1,brake:0,mode:'auto',load:.2,turboType:p.induction,boostLimit:p.boost};
 let s=initialSimulation(e);for(let i=0;i<400;i++)s=stepSimulation(s,c,.01);
 assert.ok(s.vehicle.speed<-4,'reverse settles at negative road speed: '+s.vehicle.speed);
 assert.ok(Math.abs(displaySpeed(s.vehicle)-Math.abs(s.vehicle.speed)*3.6)<1e-9,'displaySpeed returns the magnitude');
 assert.ok(Math.abs(displaySpeed(s.vehicle)-20)<.5,'reverse limit shows as 20 km/h: '+displaySpeed(s.vehicle));
 assert.equal(displaySpeed({speed:0}),0);assert.equal(displaySpeed({}),0);assert.equal(displaySpeed({speed:NaN}),0);
 const sample=addSample([],s.power,{...s.rates,speed:s.vehicle.speed*3.6},1,0)[0];
 assert.equal(sample.speed,Math.abs(s.vehicle.speed*3.6),'monitor history stores speed magnitude');
 const ic=src('InstrumentCluster.jsx'),ac=src('AnalogCluster.jsx'),dc=src('DriveControls.jsx'),mon=src('core/sim/monitor.js');
 assert.ok(ic.includes('displaySpeed(vehicle)')&&!ic.includes('Math.max(0,speedKmh(vehicle)'),'cluster telemetry uses displaySpeed');
 assert.ok(ac.includes('displaySpeed(vehicle)')&&!ac.includes('Math.max(0,vehicle.speed*3.6)'),'speedometer uses displaySpeed');
 assert.ok(dc.includes('Math.abs(speedKmh(vehicle))'),'drive readout shows magnitude');
 assert.ok(mon.includes('speed:Math.abs(rates.speed||0)'),'monitor clamps by magnitude, not to zero');
});

test('v3.13 compact cluster arcs scale from 0 to full (cyber-neon mini arcs, Sport GT progress arc)',()=>{
 // progressArc: 0 % → zero-length (same start/end), 25/50/100 % → proportional endpoints
 assert.equal(progressArc(60,44,38,-125,250,0),arcPath(60,44,38,-125,-125));
 for(const [pct,end] of [[.25,-62.5],[.5,0],[.75,62.5],[1,125]])assert.equal(progressArc(60,44,38,-125,250,pct),arcPath(60,44,38,-125,end),'rpm '+pct);
 assert.equal(progressArc(24,26,18,-130,260,0),arcPath(24,26,18,-130,-130));
 assert.equal(progressArc(24,26,18,-130,260,.5),arcPath(24,26,18,-130,0));
 assert.equal(progressArc(24,26,18,-130,260,1),arcPath(24,26,18,-130,130));
 assert.equal(progressArc(24,26,18,-130,260,-3),arcPath(24,26,18,-130,-130),'negative fraction clamps to start');
 assert.equal(progressArc(24,26,18,-130,260,4),arcPath(24,26,18,-130,130),'over-range fraction clamps to full');
 const ic=src('InstrumentCluster.jsx');
 assert.ok(!ic.includes('260*clamp01(pct)'),'old cyber-neon mini arc bug gone (showed 130° at 0 % and 390° at 100 %)');
 assert.ok(!ic.includes('125*clamp01(m.rpmPct*2-1)'),'old Sport GT progress arc bug gone (always showed ≥50 %)');
 assert.ok(ic.includes('progressArc(24,26,18,-108,216,pct)')&&ic.includes('progressArc(60,44,38,-90,180,m.rpmPct)'),'v3.14: compact arcs keep the same start+span shape, re-ranged to fit their viewBox without clipping');
 for(const pct of [0,.1,.33,.5,.99,1]){const d=progressArc(100,100,72,-140,280,pct);assert.ok(d.startsWith('M')&&!d.includes('NaN'),'arc '+pct);}
});

test('v3.13 clustered main-bearing journals fix V/W/boxer bearing caps',()=>{
 const xs=id=>cylinders(E(id)).map(c=>c.x);
 assert.deepEqual(journalPositions([]),[]);
 assert.equal(journalPositions([0]).length,2);
 assert.equal(journalPositions(xs('i4')).length,5,'inline four keeps 5 journals');
 assert.deepEqual(journalPositions([-1,-1,0,0,1,1]),[-1.51,-.5,.5,1.51],'already clustered input unchanged');
 const v8=journalPositions(xs('v8c')),v6=journalPositions(xs('v6')),w16=journalPositions(xs('w16')),boxer4=journalPositions(xs('boxer4')),boxer6=journalPositions(xs('boxer6'));
 assert.equal(v8.length,5,'V8 → 5 main journals (was 10 clustered caps)');assert.equal(w16.length,5,'W16 → 5 main journals (was 17)');
 assert.equal(v6.length,4,'V6 → 4 main journals (was 7)');assert.equal(boxer4.length,3,'boxer four → 3 mains (was 5)');assert.equal(boxer6.length,4,'boxer six → 4 mains (was 7)');
 // every consecutive journal is at least half a bore apart → no overlapping cap pairs
 for(const list of [v8,w16,v6,boxer4,boxer6])for(let i=1;i<list.length;i++)assert.ok(list[i]-list[i-1]>=.9,'journals apart '+list.join(','));
 assert.ok(src('mechanicalDetail.js').includes("import {journalPositions} from './render/mechanics/model.js'")&&src('mechanicalDetail.js').includes('for(const x of journalPositions(parts.map(p=>p.c.x)))'));
});

test('v3.13 crankLayout derives throw pins and counterweight mass from the firing order',()=>{
 const i4=crankLayout(E('i4'));
 assert.deepEqual(i4.throwsDeg,[0,180,180,0],'inline four flat crank: 1&4 / 2&3 share throws');
 assert.equal(i4.pins.length,2);assert.equal(i4.flatPlane,null);
 assert.ok(i4.counterweightScale>.9);
 const i6=crankLayout(E('i6'));
 assert.equal(i6.pins.length,3,'I6 has three 120° crank throws');
 assert.deepEqual(i6.pins.map(p=>p.deg),[0,120,240]);
 assert.ok(Math.abs(i6.counterweightScale-.8)<1e-9);
 const v8c=crankLayout(E('v8c')),v8f=crankLayout(E('v8f'));
 assert.equal(v8c.flatPlane,false,'crossplane V8 pairs cylinders across banks');assert.equal(v8f.flatPlane,true,'flat-plane V8 pairs cylinders in the same bank');
 assert.equal(v8c.pins.length,4);assert.ok(v8c.pins.every(p=>p.cylinders.length===2));
 assert.ok(v8c.counterweightScale>v8f.counterweightScale,'crossplane crank carries heavier counterweights');
 assert.ok(Math.abs(v8f.counterweightScale-.55)<1e-9);
 assert.ok(crankLayout(E('boxer4')).counterweightScale<.7);
 assert.equal(crankLayout(E('rotary')).counterweightScale,0);assert.equal(crankLayout(E('radial9')).counterweightScale,0);
 assert.ok(crankLayout(E('w16')).counterweightScale>0);
});

test('v3.13 mechanical detail specs cover pistons, valvetrain, intake, exhaust, boosting and accessories',()=>{
 const i4=E('i4'),v8=E('v8c'),two=E('two250'),rot=E('rotary'),rad=E('radial9');
 const p=pistonDetailSpec(i4);
 assert.equal(p.compressionRings,2);assert.equal(p.oilRingRails,3);assert.ok(p.skirt&&p.reliefs&&p.oilJet);
 assert.equal(pistonDetailSpec(two).reliefs,false);assert.equal(pistonDetailSpec(two).oilJet,false);
 assert.equal(pistonDetailSpec(rot).oilJet,false);assert.equal(pistonDetailSpec(rad).oilJet,false);
 assert.ok(valvetrainDetailSpec(i4).tensioner&&valvetrainDetailSpec(i4).waterPump&&valvetrainDetailSpec(i4).collets);
 assert.equal(valvetrainDetailSpec(v8).tensioner,false);assert.equal(valvetrainDetailSpec(v8).camTowers,true);assert.equal(valvetrainDetailSpec(two).dohc,false);
 const intake=intakeDetailSpec(i4),v8intake=intakeDetailSpec(v8);
 assert.ok(intake.runners&&intake.fuelRail&&intake.throttleFlange&&intake.coils);
 assert.equal(v8intake.runners,false);assert.equal(v8intake.coils,true);assert.equal(intakeDetailSpec(rot).coils,false);
 assert.ok(exhaustDetailSpec(i4,'single').catalyst&&exhaustDetailSpec(i4,'single').downpipeFlange);
 assert.equal(exhaustDetailSpec(i4,'none').downpipeFlange,false);assert.equal(exhaustDetailSpec(rot).catalyst,false);
 assert.deepEqual(turboDetailSpec('single'),{turboType:'single',supercharged:false,units:1,maxBoost:2.2,intercooler:true,wastegate:true,downpipeFlange:true});
 assert.equal(turboDetailSpec('twin').units,2);assert.equal(turboDetailSpec('quad').units,4);
 assert.equal(turboDetailSpec('roots').supercharged,true);assert.equal(turboDetailSpec('roots').intercooler,false);assert.equal(turboDetailSpec('roots').intercooler,false);
 assert.equal(turboDetailSpec('none'),null);assert.equal(turboDetailSpec('bogus'),null);
 const ribs=blockRibXs(3.06);assert.ok(ribs.length>=8&&ribs.every((x,i)=>i===0||x>ribs[i-1]));assert.ok(Math.abs(ribs[0]+ribs[ribs.length-1])<1e-6,'ribs symmetric around the crank centre');
 const partXs=cylinders(i4).map(c=>c.x),acc=accessorySpec(i4,partXs);
 assert.ok(acc.waterPump&&acc.waterPump.beltLength>1&&acc.oilFilter&&acc.oilCooler&&acc.ribs.length&&acc.camTowers.length===5);
 assert.equal(accessorySpec(v8,cylinders(v8).map(c=>c.x)).waterPump,null,'V engines skip the inline water pump belt');
 const box=accessorySpec(E('boxer6'),cylinders(E('boxer6')).map(c=>c.x));
 assert.ok(box.oilCooler.y<0&&box.oilCooler.z>=.66,'boxer oil cooler sits beside the horizontal banks, not above them');
 assert.equal(box.waterPump,null);
 assert.equal(accessorySpec(i4,[]),null);
 assert.equal(exhaustHeatTint(0),0x8a939d);assert.notEqual(exhaustHeatTint(.4),exhaustHeatTint(.9));
 assert.equal(exhaustHeatTint(-2),exhaustHeatTint(0));assert.equal(exhaustHeatTint(5),exhaustHeatTint(1));
 const s1=beltScrollPerRadian(.115,40,4.5),s2=beltScrollPerRadian(.115,40,9);
 assert.ok(s1<0&&Math.abs(s1)===Math.abs(s2)*2,'shorter belt scrolls faster');
 assert.equal(DRIVE_RATIOS.cam,.5);assert.ok(DRIVE_RATIOS.waterPump>2&&COUNTERWEIGHT.radius>.3);
});

test('v3.13 scene/turboScene wire the new render module, dispose GPU resources, and cap embers',()=>{
 const scene=src('scene.js'),turbo=src('turboScene.js'),build=src('render/mechanics/build.js'),upd=src('render/mechanics/update.js'),fx=src('combustionFx.js');
 for(const t of ["import {buildRenderMechanics,buildExhaustHardware,updateRenderMechanics} from './render/mechanics/index.js'","this.renderMechanics=buildRenderMechanics(this.root","buildExhaustHardware(this.renderMechanics,this.fx,engine)","updateRenderMechanics(this.renderMechanics","this.renderMechanics=null"])assert.ok(scene.includes(t),'scene.js missing '+t);
 // disposal: textures + environment map + RoomEnvironment scene are released; a context restore rebuilds the PMREM env map
 assert.ok(scene.includes("tex.forEach(t=>t.dispose())")&&scene.includes("this.envMap?.dispose?.()")&&scene.includes("room.dispose?.()"),'GPU resources disposed');
 assert.ok(scene.includes('this.buildEnvironment();this.applyQuality(this.quality);this.rebuildFx()')&&scene.includes('rebuildFx(){'),'restored handler rebuilds the environment map and the FX point-sprite layer');
 assert.ok(scene.includes('this.buildEnvironment();\n')||scene.includes('this.buildEnvironment();'),'constructor builds the environment via the shared method');
 assert.ok(!scene.includes('fromScene(new RoomEnvironment()'));
 assert.ok(!scene.includes('this.rotary=buildRotary(this.root);this.rotary.forEach')||scene.includes('this.fly=null;this.rotary='),'rotary switch clears the stale flywheel reference');
 for(const t of ['counterweightGeometry','oilRailGeo','COUNTERWEIGHT.radius','M.forged','InstancedMesh','buildExhaustHardware','throttleFlange','waterPump','oilCooler','gasketGeo','coilGeo'])assert.ok(build.includes(t),'build.js missing '+t);
 for(const t of ['beltScrollPerRadian','exhaustHeatTint','md.exhaust.mat.emissive','sprayMat.opacity'])assert.ok(upd.includes(t),'update.js missing '+t);
 for(const t of ["import {turboDetailSpec} from './render/mechanics/model.js'",'spec?.intercooler','spec?.wastegate','spec?.downpipeFlange','flangeGeo','fins.setMatrixAt'])assert.ok(turbo.includes(t),'turboScene missing '+t);
 assert.ok(!fx.includes('emberAlive'),'undefined emberAlive counter removed');
 assert.ok(fx.includes('let emberLive=0')&&fx.includes('if(emberLive>=budget.embers)break')&&fx.includes('emberLive++'),'ember budget cap enforced with a counted live total');
});

test('v3.13 audio player survives a blocked/interrupted resume and cleans up its state handler',()=>{
 const a=new EngineAudio();
 let resumed=0;
 a.ctx={state:'interrupted',resume(){resumed++;return Promise.resolve();},close(){}};a.wantSound=true;
 a.resumeIfNeeded(true);assert.equal(resumed,1,'interrupted context (iOS) is resumed');
 a.ctx.state='running';a.resumeIfNeeded(true);assert.equal(resumed,1,'running context is left alone');
 a.ctx.state='closed';a.resumeIfNeeded(true);assert.equal(resumed,1,'closed context is never resumed');
 const srcAudio=src('audio.js');
 assert.ok(srcAudio.includes("try{await this.ctx.resume();}catch{"),'start() never rejects on a blocked resume');
 assert.ok(srcAudio.includes("state==='suspended'||state==='interrupted'"),'resumeIfNeeded covers interrupted');
 assert.ok(srcAudio.includes('this.ctx.onstatechange=null'),'dispose detaches onstatechange');
});

test('v3.13 overheat steam plume is bold enough to read over the hot head (and off when cool)',()=>{
 const spec={fuel:'Gasoline',maxRPM:7000,coolingType:'liquid'};
 const base={spec,power:{rpm:5600,combustion:true,fuelCut:false,phase:'running'},turbo:{boost:.8},rates:{lambda:1},faults:{misfire:0,overheat:100,boostLeak:0},exhaust:{preset:'stock',popIntensity:.35},throttle:1,boostLimit:1.2};
 const hot=combustionFxState({...base,bench:{coolant:106,exhaust:800,thermal:{blockTemp:110},cycle:{advance:19,duration:55,heatRise:50}}});
 assert.ok(hot.steam.amount>.65,'steam amount at 106°C: '+hot.steam.amount);
 assert.ok(hot.steam.rate>=20,'steam rate ≥20/s: '+hot.steam.rate);
 assert.ok(hot.steam.opacity>=.45,'steam opacity dense enough: '+hot.steam.opacity);
 assert.ok(hot.steam.size1>=2.2,'steam billows grow large: '+hot.steam.size1);
 const cool=combustionFxState({...base,bench:{coolant:60,exhaust:300,thermal:{blockTemp:70},cycle:{advance:19,duration:55,heatRise:50}}});
 assert.equal(cool.steam.amount,0,'cool engine has no steam even with the fault set');
 const fx=src('combustionFx.js');assert.ok(fx.includes('y:2.52+h2*.55')&&fx.includes('rise:1.05'),'plume spawns above the head and rises clear of the engine');
});

test('v3.13 version metadata and docs are bumped',()=>{
 const pkg=JSON.parse(root('package.json'));assert.equal(pkg.version,'3.18.0');
 assert.ok(EN['app.subtitle'].includes('V3.18')&&KO['app.subtitle'].includes('V3.18'));
 assert.ok(root('CHANGELOG.md').includes('## v3.14.0'));assert.ok(root('README.md').includes('## V3.14'));
 assert.ok(root('ARCHITECTURE.md').includes('render/mechanics'));
 assert.ok(existsSync(new URL('../src/render/mechanics/model.js',import.meta.url)));
});
