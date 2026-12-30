import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,relative,extname} from 'node:path';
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

// v3.12.0: the flat v3.11 physics files moved into src/core/{math,engine,drivetrain,data,sim,analysis}.
// Same 26-module purity rule as before, plus monitor.js and powertrainChecks.js (28 core modules in total).
const coreModules=['math/physicsMath.js','data/engineOperatingProfiles.js','engine/cooling.js','data/vehicleProfiles.js','data/vehicleCalibration.js','data/stockFuel.js','engine/combustion.js','engine/tuning.js','drivetrain/traction.js','drivetrain/hybridPresets.js','drivetrain/transmission.js','drivetrain/transmissionPresets.js','drivetrain/longitudinal.js','drivetrain/vehicle.js','engine/engineDynamics.js','drivetrain/hybrid.js','drivetrain/ev.js','drivetrain/power.js','engine/engine.js','sim/consumption.js','engine/turbo.js','sim/bench.js','sim/simulation.js','engine/faults.js','analysis/compare.js','data/powertrainCatalog.js','analysis/drag.js','analysis/vehicleBenchmark.js','sim/monitor.js','analysis/powertrainChecks.js'];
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

// ---------- v3.12.0 module guards (stage 1: enforced for the new module folders) ----------
const layers=[
 ['core',/^core\//],
 ['audio-model',/^audio\/model\//],
 ['audio-prefs',/^audio\/prefs\.js$/],
 ['ui',/^ui\//],
 ['platform',/^platform\//],
 ['features-cluster',/^features\/cluster\//],
 ['render',/^render\//],
 ['app',/^app\//],
];
const layerOf=p=>{const hit=layers.find(([,re])=>re.test(p));return hit?hit[0]:null;};
const ALLOWED={
 core:['core'],
 'audio-model':['core','audio-model'],
 'audio-prefs':['core','audio-model','platform'],
 ui:['core','platform','ui'],
 platform:['platform'],
 'features-cluster':['core','ui','platform','features-cluster'],
 render:['core','render'],
 app:['core','audio-model','audio-prefs','ui','platform','features-cluster','render','app'],
};
const EXTERNAL={core:[],'audio-model':[],'audio-prefs':[],ui:['react'],platform:['react'],'features-cluster':['react'],render:['three'],app:['react']};
// Documented exception: the recovery boundary in platform/AppRecovery.jsx renders translated error text.
const PLATFORM_UI_EXCEPTION='platform/AppRecovery.jsx';
const newModuleFiles=walk('').filter(p=>layerOf(p)&&extname(p)!=='.css'&&!p.startsWith('core/'));

test('v3.12 module layers: new modules import only their allowed layers and never form cycles',()=>{
 const moduleGraph=new Map();
 for(const file of newModuleFiles){
  const layer=layerOf(file),deps=[];
  for(const spec of specifiers(readSrc(file))){
   if(!spec.startsWith('.')){assert.ok(EXTERNAL[layer].includes(spec),`${file} (${layer}) may not import external ${spec}`);continue;}
   const target=normalize(file.split('/').slice(0,-1).join('/')+'/'+spec);
   const targetLayer=layerOf(target);
   if(!targetLayer){ // legacy root file, e.g. app/dialogs/InstallDialog → UiContext/dialogUtils (stage 3 will move them)
    assert.ok(layer==='app',`${file} (${layer}) may not import legacy file ${target}`);
    continue;
   }
   const allowed=ALLOWED[layer].includes(targetLayer)||(file===PLATFORM_UI_EXCEPTION&&targetLayer==='ui');
   assert.ok(allowed,`${file} (${layer}) may not import ${target} (${targetLayer})`);
   deps.push(target);
  }
  moduleGraph.set(file,deps);
 }
 // core graph (28 files) participates in the cycle check as one layer
 for(const name of coreModules)moduleGraph.set('core/'+name,(graph.get(name)||[]).filter(d=>graph.has(d)).map(d=>'core/'+d));
 const done=new Set(),active=new Set();
 function visit(node){
  if(done.has(node))return;assert.ok(!active.has(node),'circular import at '+node);active.add(node);
  const deps=moduleGraph.has(node)?moduleGraph.get(node):(layerOf(node)==='core'?moduleGraph.get(node)||[]:[]);
  for(const dep of deps)visit(dep);
  active.delete(node);done.add(node);
 }
 for(const node of moduleGraph.keys())visit(node);
});

test('v3.12 file size limits: new modules stay within the 300-line JS / 400-line CSS caps and 32KB',()=>{
 const js=walk('').filter(p=>layerOf(p)&&extname(p)!=='.css'),css=walk('styles').filter(p=>p.endsWith('.css'));
 assert.ok(js.length>=20&&css.length>=8);
 for(const p of js){
  const text=readSrc(p),lines=text.split('\n').length-(text.endsWith('\n')?1:0),bytes=Buffer.byteLength(text),dataOnly=text.split('\n')[0].includes('data-only');
  assert.ok(lines<=(dataOnly?450:300),`${p} has ${lines} lines`);
  if(!dataOnly)assert.ok(bytes<=32*1024,`${p} is ${bytes} bytes`);
 }
 for(const p of css){
  const text=readSrc(p),lines=text.split('\n').length-(text.endsWith('\n')?1:0);
  assert.ok(lines<=400,`${p} has ${lines} lines`);
  if(p!=='styles/base.css')assert.ok(Buffer.byteLength(text)<=32*1024,`${p} is too large`); // base.css = style.css moved unchanged (legacy bytes)
  else assert.ok(Buffer.byteLength(text)<=40*1024,'base.css exceeds 40KB');
 }
 // styles entry imports every split file in the original workbench.css order (cascade parity — see v3.12 test in tests/v3120-modules.test.js)
 const index=readSrc('styles/index.css');
 const order=['./base.css','./layout.css','./picker.css','./controls.css','./panels.css','./cockpit.css','./clusters.css','./clusters-styles.css','./responsive.css'].map(x=>index.indexOf(x));
 assert.ok(order.every((v,i)=>v>=0&&(i===0||v>order[i-1])),'styles/index.css keeps the original cascade order');
});

test('v3.12 storage: only platform/storage.js touches localStorage directly; new prefs survive missing/throwing storage',()=>{
 const legacyMention=walk('').filter(p=>readSrc(p).includes('localStorage'));
 // Legacy files keep their direct access until their stage (3) — new modules must all go through platform/storage.js.
 for(const p of legacyMention){
  const isNew=layerOf(p)&&p!=='platform/storage.js';
  assert.ok(!isNew,`${p} touches localStorage directly (use platform/storage.js)`);
 }
 const allowedLegacy=['platform/storage.js','useEngineLab.js','Workbench.jsx','BenchPanel.jsx','Showroom.jsx','UiContext.jsx'];
 for(const p of legacyMention)assert.ok(allowedLegacy.includes(p),'unexpected direct storage user '+p);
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

test('v3.12 i18n: en.js and ko.js have identical key sets and translate falls back to English',()=>{
 const enKeys=Object.keys(EN),koKeys=Object.keys(KO);
 assert.equal(enKeys.length,681);assert.equal(koKeys.length,681);
 assert.deepEqual([...enKeys].sort(),[...koKeys].sort());
 assert.deepEqual(Object.keys(uiI18n.STRINGS),['en','ko']);
 assert.equal(uiI18n.translate('fr','cluster.title'),EN['cluster.title']);
 assert.equal(uiI18n.translate('ko','ws.panelAria',{name:'엔진'}),KO['ws.panelAria'].replace('{name}','엔진'));
 assert.equal(uiI18n.translate('en','missing.key'),'missing.key');
 assert.equal(uiI18n.detectLanguage('ko-KR'),'ko');assert.equal(uiI18n.normalizeLang('ja'),'en');
});

test('v3.12 barrels and shims: audio/model/index.js exposes the 35 public names and old paths re-export the same API',()=>{
 assert.equal(Object.keys(audioModel).length,35);
 assert.deepEqual(Object.keys(audioModelShim).sort(),Object.keys(audioModel).sort());
 for(const name of ['audioParams','audioActive','exhaustCharacter','richExhaustHarmonics','shiftCutEvent','exhaustSpace','formantBands','masterGain'])assert.equal(typeof audioModel[name],'function',name);
 const shimKeys=Object.keys(uiPrefsShim).sort(),union=[...new Set([...Object.keys(uiPrefs),...Object.keys(uiI18n),...Object.keys(uiTerms),...Object.keys(uiTips),...Object.keys(uiStatus),...Object.keys(audioPrefs),...Object.keys(clusterRegistry)])].sort();
 assert.deepEqual(shimKeys,union);
 assert.equal(Object.keys(clusterShim).length,25);
 assert.ok(clusterShim.arcPath===clusterMath.arcPath&&clusterShim.CLUSTER_STYLES===clusterRegistry.CLUSTER_STYLES&&clusterShim.readClusterStyle===uiPrefs.readClusterStyle);
 // the shims stay thin (re-export only — no logic copied back)
 for(const [p,marker] of [['uiPrefs.js',"from './ui/prefs.js'"],['audioModel.js',"from './audio/model/index.js'"],['clusterStyles.js',"from './features/cluster/clusterMath.js'"],['runtime.js',"from './platform/clock.js'"],['InstallControl.jsx',"from './app/dialogs/InstallDialog.jsx'"]])assert.ok(readSrc(p).includes(marker)&&readSrc(p).split('\n').filter(Boolean).length<12,p+' is a thin shim');
});

test('v3.12 core modules are pure: no React/DOM/THREE/WebAudio/storage tokens in src/core',()=>{
 for(const name of coreModules){
  const source=readSrc('core/'+name);
  for(const banned of ["from 'react'","from 'three'",'document.','window.','localStorage','AudioContext','requestAnimationFrame'])
   assert.ok(!source.includes(banned),`core/${name} contains ${banned}`);
 }
});
