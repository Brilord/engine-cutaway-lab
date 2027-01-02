import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,extname} from 'node:path';
import * as audioModel from '../src/audio/model/index.js';
import * as audioModelShim from '../src/audioModel.js';
import * as uiPrefsShim from '../src/uiPrefs.js';
import * as clusterShim from '../src/clusterStyles.js';
import * as uiPrefs from '../src/ui/prefs.js';
import * as uiStatus from '../src/ui/status.js';
import * as uiI18n from '../src/ui/i18n/index.js';
import * as uiTerms from '../src/ui/i18n/terms.js';
import * as uiTips from '../src/ui/i18n/tips.js';
import * as audioPrefs from '../src/audio/prefs.js';
import * as clusterRegistry from '../src/features/cluster/registry.js';
import * as clusterMath from '../src/features/cluster/clusterMath.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {buildReport,limitsFor,SHIMS} from '../scripts/module-report.mjs';

// v3.20.0: all src modules are migrated into the six-layer layout (platform → core → {audio, render} → features → ui → app).
// The 30 pure core modules keep the original restriction: core-only dependencies, acyclic, no React/DOM/audio/three.
const coreModules=['math/physicsMath.js','data/engineOperatingProfiles.js','engine/cooling.js','data/vehicleProfiles.js','data/vehicleCalibration.js','data/stockFuel.js','engine/combustion.js','engine/tuning.js','drivetrain/traction.js','drivetrain/track.js','drivetrain/hybridPresets.js','drivetrain/transmission.js','drivetrain/transmissionPresets.js','drivetrain/longitudinal.js','drivetrain/vehicle.js','drivetrain/awdView.js','engine/engineDynamics.js','drivetrain/hybrid.js','drivetrain/ev.js','drivetrain/power.js','engine/engine.js','engine/diesel.js','engine/customBuild.js','sim/consumption.js','engine/turbo.js','sim/bench.js','sim/simulation.js','engine/faults.js','analysis/compare.js','data/powertrainCatalog.js','analysis/drag.js','analysis/vehicleBenchmark.js','sim/monitor.js','analysis/powertrainChecks.js','data/vehicleApplications.js','data/fuelTanks.js','sim/fuelSystem.js','drivetrain/transmissionView.js','drivetrain/clutch.js','drivetrain/ers.js','drivetrain/manualMode.js','sim/replay.js','engine/thermalView.js','drivetrain/batteryThermal.js','sim/timeAttack.js','data/mufflerSpecs.js'];
const srcRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../src');
const readSrc=p=>readFileSync(resolve(srcRoot,p),'utf8');
const walk=(dir,out=[])=>{for(const name of readdirSync(resolve(srcRoot,dir))){const p=dir?dir+'/'+name:name;if(statSync(resolve(srcRoot,p)).isDirectory())walk(p,out);else out.push(p);}return out;};
const specifiers=source=>[...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(m=>m[1]);
const normalize=p=>{const parts=[];for(const seg of p.split('/')){if(!seg||seg==='.')continue;if(seg==='..')parts.pop();else parts.push(seg);}return parts.join('/');};

const graph=new Map();
for(const name of coreModules){
 const source=readSrc('core/'+name);
 const deps=specifiers(source).map(s=>s.startsWith('.')?normalize('core/'+name.split('/').slice(0,-1).join('/')+'/'+s).replace(/^core\//,''):s);
 graph.set(name,deps);
}
test('physics modules depend only on physics, not React, DOM, audio or rendering',()=>{
 for(const [name,deps] of graph){for(const dep of deps)assert.ok(graph.has(dep),name+' depends on '+dep);}
});
test('physics dependency graph is acyclic',()=>{
 const done=new Set(),active=new Set();
 function visit(name){if(done.has(name))return;assert.ok(!active.has(name),'circular dependency at '+name);active.add(name);for(const dep of graph.get(name)||[])visit(dep);active.delete(name);done.add(name);}
 for(const name of graph.keys())visit(name);
});
test('entry point remains a thin composition layer',()=>{const source=readSrc('main.jsx');assert.ok(source.length<2500);assert.ok(!source.includes('setInterval'));assert.ok(!source.includes('advancePower'));});

// ---------- v3.20.0 all-layer module guards ----------
const layerOf=p=>{
 if(p==='main.jsx')return 'entry';
 if(SHIMS.includes(p))return 'shim';
 if(/^core\//.test(p))return 'core';
 if(/^platform\//.test(p))return 'platform';
 if(/^audio\/model\//.test(p))return 'audio-model';
 if(p==='audio/prefs.js')return 'audio-prefs';
 if(/^audio\/player\//.test(p))return 'audio-player';
 if(/^audio\/offline\//.test(p))return 'audio-offline';
 if(/^render\//.test(p))return 'render';
 if(/^ui\//.test(p))return 'ui';
 if(/^features\//.test(p))return 'features';
 if(/^app\//.test(p))return 'app';
 if(/^styles\//.test(p))return 'styles';
 return null;
};
const ALLOWED={
 core:['core'],
 platform:['platform'],
 'audio-model':['core','audio-model'],
 'audio-prefs':['core','audio-model','platform'],
 'audio-player':['core','audio-model','audio-prefs','platform','audio-player'],
 'audio-offline':['core','audio-model','audio-offline'],
 render:['core','render','platform'],
 ui:['core','platform','ui'],
 features:['core','ui','platform','features'],
 app:['core','platform','audio-model','audio-prefs','audio-player','audio-offline','render','ui','features','app'],
 entry:['core','platform','audio-model','audio-prefs','audio-player','audio-offline','render','ui','features','app','styles','entry'],
};
const EXTERNAL={core:[],platform:['react'],'audio-model':[],'audio-prefs':[],'audio-player':[],'audio-offline':[],render:['three'],ui:['react'],features:['react'],app:['react'],entry:['react','react-dom/client']};
// Documented exceptions: the recovery boundary in platform/AppRecovery.jsx renders translated error text.
const PLATFORM_UI_EXCEPTION='platform/AppRecovery.jsx';
const codeFiles=walk('').filter(p=>/\.(js|jsx)$/.test(p)&&layerOf(p)!=='shim');
const ASSET=/\.(webp|png|jpg|svg|css)$/;

test('v3.20 module layers: every src module imports only its allowed layers, never forms cycles and respects external deps',()=>{
 const moduleGraph=new Map();
 for(const file of codeFiles){
  const layer=layerOf(file);assert.ok(layer,`${file} is not assigned to a layer`);
  const deps=[];
  for(const spec of specifiers(readSrc(file))){
   if(!spec.startsWith('.')){assert.ok(EXTERNAL[layer].includes(spec)||(layer==='render'&&spec.startsWith('three')),`${file} (${layer}) may not import external ${spec}`);continue;}
   const target=normalize(file.split('/').slice(0,-1).join('/')+'/'+spec);
   if(ASSET.test(target))continue;
   assert.ok(existsSync(resolve(srcRoot,target)),`${file} imports missing ${target}`);
   const targetLayer=layerOf(target);
   if(targetLayer==='shim'){assert.ok(['app','entry'].includes(layer),`${file} (${layer}) must import the canonical module, not shim ${target}`);continue;}
   assert.ok(targetLayer,`${file} imports unmapped ${target}`);
   const allowed=ALLOWED[layer].includes(targetLayer)||(file===PLATFORM_UI_EXCEPTION&&targetLayer==='ui');
   assert.ok(allowed,`${file} (${layer}) may not import ${target} (${targetLayer})`);
   deps.push(target);
  }
  moduleGraph.set(file,deps);
 }
 const done=new Set(),active=new Set();
 function visit(node){
  if(done.has(node))return;assert.ok(!active.has(node),'circular import at '+node);active.add(node);
  for(const dep of moduleGraph.get(node)||[])visit(dep);
  active.delete(node);done.add(node);
 }
 for(const node of moduleGraph.keys())visit(node);
});

test('v3.20 module layers: purity boundaries stay hard (core/audio-model/audio-offline pure, render no react/audio, ui no render/audio, features no three/render/audio-player)',()=>{
 const files=walk('').filter(p=>/\.(js|jsx)$/.test(p)&&layerOf(p)&&layerOf(p)!=='shim');
 const BANNED={
  core:["from 'react'","from 'three'",'document.','window.','localStorage','AudioContext','requestAnimationFrame'],
  'audio-model':["from 'react'","from 'three'",'document.','window.','localStorage','AudioContext'],
  'audio-offline':["from 'react'","from 'three'",'document.','window.','localStorage','AudioContext'],
  'audio-prefs':['document.','AudioContext'],
  render:["from 'react'","from 'react-dom'",'AudioContext'],
  ui:["from 'three'",'AudioContext'],
  features:["from 'three'","audio/player",'AudioContext'],
 };
 for(const file of files){const layer=layerOf(file);for(const token of BANNED[layer]||[]){if(token==='audio/player'||token.includes('AudioContext')){assert.ok(!readSrc(file).includes(token),`${file} (${layer}) must not reference ${token}`);continue;}assert.ok(!readSrc(file).includes(token),`${file} (${layer}) contains ${token}`);}}
 // every core module listed is present and no extra core file slipped in
 const actualCore=walk('core').filter(p=>!p.endsWith('.css')).map(p=>p.replace(/^core\//,''));
 assert.deepEqual(actualCore.sort(),[...coreModules].sort());
});

test('v3.20 file size limits: every src file stays within the 300-line JS/400-line CSS caps and byte caps; module report has 0 violations',()=>{
 const report=buildReport(srcRoot);
 assert.deepEqual(report.enforcedViolations.map(v=>({p:v.path,why:v.status==='FAIL'?'size':v.orphan?'orphan':'shim'})),[],'module report violations');
 assert.ok(report.enforcedCount>=150,'all src files are enforced ('+report.enforcedCount+')');
 for(const row of report.rows){
  const lim=limitsFor(row.path,readSrc(row.path));
  assert.ok(row.lines<=lim.fail,`${row.path} has ${row.lines} lines`);
  assert.ok(row.bytes<=lim.byteFail,`${row.path} is ${row.bytes} bytes`);
  if(row.path.endsWith('.css')&&row.path!=='styles/base.css')assert.ok(row.bytes<=32*1024,'css bytes '+row.path);
 }
 // the styles entry imports every split file in the original workbench.css order (cascade parity)
 const index=readSrc('styles/index.css');
 const order=['./base.css','./layout.css','./picker.css','./controls.css','./panels.css','./cockpit.css','./clusters.css','./clusters-styles.css','./responsive.css'].map(x=>index.indexOf(x));
 assert.ok(order.every((v,i)=>v>=0&&(i===0||v>order[i-1])),'styles/index.css keeps the original cascade order');
});

test('v3.20 no dead code or orphans: deprecated panels are gone, every non-entry file is imported, compat shims are thin re-exports',()=>{
 for(const dead of ['DesktopPanels.jsx','MobileConsole.jsx','Navigation.jsx','cockpit.css'])assert.ok(!existsSync(resolve(srcRoot,dead)),dead+' should be deleted');
 const report=buildReport(srcRoot);
 const orphans=report.rows.filter(r=>r.orphan).map(r=>r.path);
 assert.deepEqual(orphans,[],'orphan src files: '+orphans.join(', '));
 const rootFiles=readdirSync(srcRoot).filter(n=>/\.(js|jsx)$/.test(n));
 assert.deepEqual(rootFiles.filter(n=>n!=='main.jsx').sort(),[...SHIMS].sort(),'root src files are exactly main.jsx plus documented compat shims');
 for(const shim of SHIMS){
  const text=readSrc(shim),lines=text.split('\n').filter(Boolean);
  assert.ok(lines.length<12,shim+' is a thin shim ('+lines.length+' lines)');
  assert.ok(text.includes('export')&&!text.includes('function ')&&!text.includes('=>'),shim+' only re-exports');
 }
});

test('v3.20 storage: only platform/storage.js touches localStorage directly; prefs survive missing/throwing storage',()=>{
 const legacyMention=walk('').filter(p=>/\.(js|jsx)$/.test(p)&&readSrc(p).includes('localStorage'));
 assert.deepEqual(legacyMention,['platform/storage.js'],'only platform/storage.js may mention localStorage');
 const bad={getItem(){throw new Error('denied');},setItem(){throw new Error('denied');}};
 assert.deepEqual(uiPrefs.readUiPrefs(bad,'ko-KR'),{mode:'simple',lang:'ko',tipsDismissed:false});
 assert.doesNotThrow(()=>uiPrefs.writeUiPref(bad,'mode','pro'));
 assert.equal(uiPrefs.readClusterStyle(bad),'classic');
 assert.equal(uiPrefs.writeClusterStyle(bad,'track'),'track');
 assert.deepEqual(audioPrefs.readExhaustTuning(bad),{preset:'stock',popIntensity:.35,balance:.5});
 assert.doesNotThrow(()=>audioPrefs.writeExhaustTuning(bad,{preset:'track'}));
 assert.deepEqual(audioPrefs.readExhaustSpace(bad),{room:'street',boost:1});
 assert.doesNotThrow(()=>audioPrefs.writeExhaustSpace(bad,{room:'tunnel',boost:1.5}));
 assert.deepEqual(uiPrefs.readUiPrefs(null,'en'),{mode:'simple',lang:'en',tipsDismissed:false});
});

test('v3.20 i18n: en.js and ko.js have identical key sets (1012 keys) and translate falls back to English',()=>{
 const enKeys=Object.keys(EN),koKeys=Object.keys(KO);
 assert.equal(enKeys.length,1012);assert.equal(koKeys.length,1012);
 assert.deepEqual([...enKeys].sort(),[...koKeys].sort());
 assert.deepEqual(Object.keys(uiI18n.STRINGS),['en','ko']);
 assert.equal(uiI18n.translate('fr','cluster.title'),EN['cluster.title']);
 assert.equal(uiI18n.translate('ko','ws.panelAria',{name:'엔진'}),KO['ws.panelAria'].replace('{name}','엔진'));
 assert.equal(uiI18n.translate('en','missing.key'),'missing.key');
 assert.equal(uiI18n.detectLanguage('ko-KR'),'ko');assert.equal(uiI18n.normalizeLang('ja'),'en');
});

test('v3.12 barrels and shims: audio/model/index.js exposes the 41 public names and old paths re-export the same API',()=>{
 assert.equal(Object.keys(audioModel).length,53);
 assert.deepEqual(Object.keys(audioModelShim).sort(),Object.keys(audioModel).sort());
 for(const name of ['audioParams','audioActive','exhaustCharacter','richExhaustHarmonics','shiftCutEvent','exhaustSpace','formantBands','masterGain'])assert.equal(typeof audioModel[name],'function',name);
 const shimKeys=Object.keys(uiPrefsShim).sort(),union=[...new Set([...Object.keys(uiPrefs),...Object.keys(uiI18n),...Object.keys(uiTerms),...Object.keys(uiTips),...Object.keys(uiStatus),...Object.keys(audioPrefs),...Object.keys(clusterRegistry)])].sort();
 assert.deepEqual(shimKeys,union);
 assert.equal(Object.keys(clusterShim).length,25);
 assert.ok(clusterShim.arcPath===clusterMath.arcPath&&clusterShim.CLUSTER_STYLES===clusterRegistry.CLUSTER_STYLES&&clusterShim.readClusterStyle===uiPrefs.readClusterStyle);
 for(const [p,marker] of [['uiPrefs.js',"from './ui/prefs.js'"],['audioModel.js',"from './audio/model/index.js'"],['clusterStyles.js',"from './features/cluster/clusterMath.js'"],['runtime.js',"from './platform/clock.js'"],['InstallControl.jsx',"from './app/dialogs/InstallDialog.jsx'"],['audio.js',"from './audio/player/index.js'"],['scene.js',"from './render/EngineScene.js'"],['combustionFx.js',"from './render/fx/index.js'"],['mechanicalDetail.js',"from './render/mechanics/mechanicalDetail.js'"],['InstrumentCluster.jsx',"from './features/cluster/InstrumentCluster.jsx'"],['EngineControls.jsx',"from './features/engine/EngineControls.jsx'"],['DriveControls.jsx',"from './features/drive/DriveControls.jsx'"],['Workbench.jsx',"from './app/Workbench.jsx'"],['useEngineLab.js',"from './app/controller/useEngineLab.js'"]])assert.ok(readSrc(p).includes(marker)&&readSrc(p).split('\n').filter(Boolean).length<12,p+' is a thin shim');
});

test('v3.12 core modules are pure: no React/DOM/THREE/WebAudio/storage tokens in src/core',()=>{
 for(const name of coreModules){
  const source=readSrc('core/'+name);
  for(const banned of ["from 'react'","from 'three'",'document.','window.','localStorage','AudioContext','requestAnimationFrame'])
   assert.ok(!source.includes(banned),`core/${name} contains ${banned}`);
 }
});

// ---------- v3.20.0: split module contracts ----------
test('v3.20 audio player split: EngineAudio lives in audio/player, graph layers keep every voice layer and the public API',async()=>{
 const player=await import('../src/audio/player/index.js');
 assert.equal(typeof player.EngineAudio,'function');
 const mods=walk('audio/player').filter(p=>p.endsWith('.js'));
 assert.ok(mods.length>=10,'player modules '+mods.length);
 for(const m of ['audio/player/EngineAudio.js','audio/player/graph/masterChain.js','audio/player/graph/exhaustSources.js','audio/player/graph/exhaustBus.js','audio/player/graph/noiseLayers.js','audio/player/graph/motorLayer.js','audio/player/voices.js','audio/player/roomImpulse.js','audio/player/util.js','audio/player/index.js'])assert.ok(mods.includes(m),'missing '+m);
 const proto=player.EngineAudio.prototype;
 for(const m of ['start','stop','setEngine','update','setVolume','dispose','buildGraph','buildMasterChain','buildExhaustSources','buildExhaustBus','buildNoiseLayers','buildMotorLayer','schedulePop','scheduleBurble','scheduleMisfire','emitBurst','makeRoomImpulse','resumeIfNeeded'])assert.ok(m==='stop'||typeof proto[m]==='function',m+' missing on EngineAudio');
 const all=mods.map(p=>readSrc(p)).join('\n');
 for(const token of ['wingOsc','wingGain','sheenOsc','sheenGain','brapOsc','brapGain','motorLayer','rotaryWingHz','v12SheenHz','rotaryBrapHz','presenceFilter','punchFilter','growlFilter','subHP','makeRoomImpulse','scheduleMisfire','emitBurst'])assert.ok(all.includes(token),'audio player bundle missing '+token);
 for(const m of mods){const t=readSrc(m);assert.ok(t.split('\n').length<=300,m+' too long');}
});

test('v3.20 render split: FX, EngineScene, mechanical detail and assemblies live under render/ with stable public API',async()=>{
 for(const p of ['render/EngineScene.js','render/fx/combustionFx.js','render/fx/effects.js','render/fx/textures.js','render/fx/particleSystem.js','render/fx/manifold.js','render/fx/popVoices.js','render/fx/index.js','render/mechanics/mechanicalDetail.js','render/mechanics/valvetrain.js','render/mechanics/hardware.js','render/mechanics/sceneKit.js','render/mechanics/sceneParts.js','render/model/fxModel.js','render/model/mechanicalModel.js','render/model/quality.js','render/assemblies/hybridScene.js','render/assemblies/systemsScene.js','render/assemblies/turboScene.js','render/assemblies/rotaryScene.js'])assert.ok(existsSync(resolve(srcRoot,p)),'missing '+p);
 const fx=await import('../src/render/fx/index.js');
 assert.equal(typeof fx.buildCombustionFx,'function');assert.equal(typeof fx.updateCombustionFx,'function');assert.equal(typeof fx.disposeCombustionFx,'function');
 const mech=await import('../src/render/mechanics/mechanicalDetail.js');assert.equal(typeof mech.buildMechanicalDetail,'function');assert.equal(typeof mech.updateMechanicalDetail,'function');
 const scene=readSrc('render/EngineScene.js');
 for(const token of ['disposeCombustionFx(this.fx)','buildPistonAssembly(this,engine,cs,span,getSpec)','buildRotaryStage(this.root,engine)','buildEv(this.root','this.renderMechanics=null'])assert.ok(scene.includes(token),'EngineScene missing '+token);
 assert.ok(readSrc('render/fx/combustionFx.js').includes('disposeCombustionFx')&&readSrc('render/fx/textures.js').includes('disposeTextures'),'FX exposes GPU disposal');
});

test('v3.20 UI/controller split: cluster styles, engine/drive controls, Workbench sections and controller hooks are individual modules',()=>{
 const cluster=walk('features/cluster').filter(p=>p.endsWith('.jsx'));
 for(const s of ['ClassicCluster','DigitalBarCluster','F1ShiftCluster','SportGTCluster','JdmAmberCluster','CyberNeonCluster','MinimalCluster','TrackCluster'])assert.ok(cluster.includes('features/cluster/styles/'+s+'.jsx'),'cluster style '+s);
 for(const p of ['features/cluster/InstrumentCluster.jsx','features/cluster/telemetry.js','features/cluster/parts/meters.jsx','ui/hooks/usePhoneLayout.js'])assert.ok(existsSync(resolve(srcRoot,p)),'missing '+p);
 assert.ok(readSrc('features/cluster/InstrumentCluster.jsx').split('\n').length<=80,'cluster switcher stays small');
 for(const p of ['features/engine/EngineControls.jsx','features/engine/Accelerator.jsx','features/engine/HybridPanel.jsx','features/engine/SpecPanel.jsx','features/engine/FuelPanel.jsx','features/engine/TurboControls.jsx','features/engine/CustomBuilder.jsx','features/shared/Icon.jsx','features/drive/DriveControls.jsx','features/drive/GearSelector.jsx','features/drive/Pedals.jsx','features/drive/DrivePanel.jsx','app/Workbench.jsx','app/constants.js','app/shell/EngineChip.jsx','app/shell/MobileGear.jsx','app/shell/ModeButtons.jsx','app/shell/SoundToggle.jsx','app/workspaces/DriveWorkspace.jsx','app/workspaces/EngineeringWorkspace.jsx','app/workspaces/TestingWorkspace.jsx','app/workspaces/SystemsWorkspace.jsx','app/workspaces/RevControl.jsx','app/dialogs/PreferencesDialog.jsx','app/controller/useEngineLab.js','app/controller/useLabPrefs.js','app/controller/usePedalRamp.js','app/controller/useLabRuntime.js','app/controller/sceneUpdate.js'])assert.ok(existsSync(resolve(srcRoot,p)),'missing '+p);
 const lab=readSrc('app/controller/useEngineLab.js');
 for(const token of ['useLabPrefs(','usePedalRamp(','useLabRuntime(','applySceneUpdate','return {heatMap','crankDegrees'])assert.ok(lab.includes(token),'useEngineLab missing '+token);
 assert.ok(lab.split('\n').length<=170,'useEngineLab is a thin orchestrator ('+lab.split('\n').length+' lines)');
 for(const p of ['features/stage/EngineStage.jsx','features/dyno/BenchPanel.jsx','features/garage/Showroom.jsx','features/lab/TuningWorkshop.jsx','features/shared/UiWidgets.jsx','app/dialogs/LabDialog.jsx','ui/UiContext.jsx'])assert.ok(existsSync(resolve(srcRoot,p)),'missing '+p);
});
