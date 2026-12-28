import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {safeGet,safeSet,removeKey,readJSON,writeJSON,getStorage} from '../src/platform/storage.js';
import {readUiPrefs,writeUiPref,readClusterStyle,writeClusterStyle,STORAGE_KEYS,CLUSTER_STORAGE_KEY} from '../src/ui/prefs.js';
import {readExhaustTuning,writeExhaustTuning,readExhaustSpace,writeExhaustSpace,EXHAUST_STORAGE_KEY,EXHAUST_SPACE_STORAGE_KEY} from '../src/audio/prefs.js';
import {STRINGS} from '../src/ui/i18n/index.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {buildReport} from '../scripts/module-report.mjs';

const srcDir=resolve(dirname(fileURLToPath(import.meta.url)),'../src');
const rootDir=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const src=p=>readFileSync(resolve(srcDir,p),'utf8');
const root=p=>readFileSync(resolve(rootDir,p),'utf8');
const list=dir=>readdirSync(resolve(srcDir,dir)).sort();
const memory=(initial={})=>{const data={...initial};return {data,getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,setItem:(k,v)=>{data[k]=String(v);},removeItem:k=>{delete data[k];}};};

test('v3.12 platform storage wrapper is the guarded single entry and keeps the v3.11 storage keys',()=>{
 assert.equal(getStorage(),null,'Node has no localStorage → getStorage returns null');
 assert.equal(safeGet(null,'x','fallback'),'fallback');
 const st=memory();
 assert.equal(safeSet(st,'a',1),true);assert.equal(st.data.a,'1');
 assert.equal(safeGet(st,'a'),'1');assert.equal(safeGet(st,'missing','d'),'d');
 writeJSON(st,'obj',{x:1});assert.deepEqual(readJSON(st,'obj'),{x:1});
 st.data.bad='{not json';assert.deepEqual(readJSON(st,'bad','fb'),'fb');
 removeKey(st,'a');assert.equal(st.data.a,undefined);
 const bad={getItem(){throw new Error('x');},setItem(){throw new Error('y');},removeItem(){throw new Error('z');}};
 assert.equal(safeGet(bad,'k','fb'),'fb');assert.equal(safeSet(bad,'k',1),false);assert.equal(readJSON(bad,'k',7),7);
 // UI prefs keep the exact v3.11 key strings and defaults
 assert.deepEqual(STORAGE_KEYS,{mode:'engine-lab-ui-mode',lang:'engine-lab-ui-lang',tips:'engine-lab-ui-tips',cluster:'engine-lab-cluster-style'});
 const ui=memory({'engine-lab-ui-mode':'pro','engine-lab-ui-lang':'ko','engine-lab-ui-tips':'dismissed','engine-lab-cluster-style':'track'});
 assert.deepEqual(readUiPrefs(ui,'en-US'),{mode:'pro',lang:'ko',tipsDismissed:true});
 assert.equal(readClusterStyle(ui),'track');
 writeUiPref(ui,'mode','simple');writeUiPref(ui,'cluster','cyber-neon');
 assert.equal(ui.data['engine-lab-ui-mode'],'simple');assert.equal(ui.data['engine-lab-cluster-style'],'cyber-neon');
 assert.equal(writeClusterStyle(ui,'bogus'),'classic');assert.equal(ui.data['engine-lab-cluster-style'],'classic');
 // Exhaust prefs: tuning JSON stays byte-compatible ({preset,popIntensity,balance}); space stays in its own key
 assert.equal(EXHAUST_STORAGE_KEY,'engine-lab-exhaust-tuning');assert.equal(EXHAUST_SPACE_STORAGE_KEY,'engine-lab-exhaust-space');
 const ex=memory();
 writeExhaustTuning(ex,{preset:'track',popIntensity:.8,balance:.2});
 assert.deepEqual(JSON.parse(ex.data['engine-lab-exhaust-tuning']),{preset:'track',popIntensity:.8,balance:.2});
 assert.deepEqual(readExhaustTuning(ex),{preset:'track',popIntensity:.8,balance:.2});
 writeExhaustTuning(ex,{preset:'bogus',popIntensity:5,balance:-1});
 assert.deepEqual(readExhaustTuning(ex),{preset:'stock',popIntensity:1,balance:0});
 writeExhaustSpace(ex,{room:'tunnel',boost:1.5});
 assert.deepEqual(JSON.parse(ex.data['engine-lab-exhaust-space']),{room:'tunnel',boost:1.5});
 assert.deepEqual(readExhaustSpace(ex),{room:'tunnel',boost:1.5});
 writeExhaustSpace(ex,{room:'bad',boost:9});assert.deepEqual(readExhaustSpace(ex),{room:'street',boost:2});
 assert.equal(CLUSTER_STORAGE_KEY,'engine-lab-cluster-style');
});

test('v3.12 split inventory: modules live at the documented paths and dead files are gone',()=>{
 for(const p of ['audio/model/firing.js','audio/model/waveform.js','audio/model/character.js','audio/model/events.js','audio/model/mix.js','audio/model/params.js','audio/model/index.js',
  'ui/i18n/en.js','ui/i18n/ko.js','ui/i18n/index.js','ui/i18n/terms.js','ui/i18n/tips.js','ui/prefs.js','ui/status.js','audio/prefs.js',
  'features/cluster/registry.js','features/cluster/clusterMath.js','platform/storage.js','platform/clock.js','platform/keyboard.js','platform/viewport.js','platform/install.js','platform/AppRecovery.jsx','app/dialogs/InstallDialog.jsx',
  'styles/index.css','styles/base.css','styles/layout.css','styles/picker.css','styles/controls.css','styles/panels.css','styles/cockpit.css','styles/clusters.css','styles/clusters-styles.css','styles/responsive.css',
  'uiPrefs.js','audioModel.js','clusterStyles.js','runtime.js','InstallControl.jsx','useCockpitViewport.js'])
  assert.ok(existsSync(resolve(srcDir,p)),'missing '+p);
 // 28 core modules across six sub-folders; old flat physics files gone
 const core=list('core').flatMap(d=>list('core/'+d).map(f=>d+'/'+f));
 assert.equal(core.length,28);assert.equal(new Set(core.map(c=>c.split('/')[1])).size,28,'no duplicated core file name across folders');
 assert.deepEqual(list('core').sort(),['analysis','data','drivetrain','engine','math','sim']);
 for(const old of ['physicsMath.js','engine.js','simulation.js','vehicle.js','vehicleProfiles.js','style.css','workbench.css','cockpit.css'])
  assert.ok(!existsSync(resolve(srcDir,old)),'old path still exists: '+old);
 assert.ok(!existsSync(resolve(srcDir,'assets/showroom/engine.webp')),'unreferenced engine.webp removed');
 assert.equal(list('audio/model').length,7);assert.equal(list('ui/i18n').length,5);assert.equal(list('platform').length,6);assert.equal(list('features/cluster').length,2);assert.equal(list('app/dialogs').length,1);
 // v3.13 deep-detail builder is a new render module
 for(const p of ['render/mechanics/model.js','render/mechanics/build.js','render/mechanics/update.js','render/mechanics/index.js'])assert.ok(existsSync(resolve(srcDir,p)),'missing '+p);
 assert.equal(list('render/mechanics').length,4);
});

test('v3.12 CSS split keeps the workbench.css rule content (1293-line range, 6 boundary blank lines dropped) and style.css body',()=>{
 const parts=['layout.css','picker.css','controls.css','panels.css','cockpit.css','clusters.css','clusters-styles.css','responsive.css'];
 let body=0;
 for(const p of parts){const text=src('styles/'+p);assert.ok(text.startsWith('/*'),p+' has a responsible-move header');body+=text.slice(text.indexOf('\n')+1).replace(/\n$/,'').split('\n').length;}
 assert.equal(body,1287);
 assert.equal(src('styles/base.css').slice(src('styles/base.css').indexOf('\n')+1).replace(/\n$/,'').split('\n').length,154);
 const index=src('styles/index.css');
 const order=['./base.css','./layout.css','./picker.css','./controls.css','./panels.css','./cockpit.css','./clusters.css','./clusters-styles.css','./responsive.css'].map(x=>index.indexOf(x));
 assert.ok(order.every((v,i)=>v>=0&&(i===0||v>order[i-1])),'index.css imports in the original cascade order');
 const main=src('main.jsx');assert.ok(main.includes("import './styles/index.css';")&&!main.includes('workbench.css')&&!main.includes('style.css'));
});

test('v3.12 version metadata, docs and module report are in place',()=>{
 const pkg=JSON.parse(root('package.json')),lock=JSON.parse(root('package-lock.json'));
 assert.equal(pkg.version,'3.13.0');assert.equal(pkg.scripts.modules,'node scripts/module-report.mjs');
 assert.equal(lock.version,'3.13.0');assert.equal(lock.packages[''].version,'3.13.0');
 for(const lang of ['en','ko'])assert.ok(STRINGS[lang]['app.subtitle'].includes('V3.13'),lang+' subtitle carries V3.13');
 assert.ok(STRINGS.en['app.subtitle'].includes('Maximum graphics')&&STRINGS.ko['app.subtitle'].includes('최고 화질'),'subtitle wording kept');
 assert.deepEqual(Object.keys(EN).sort(),Object.keys(KO).sort());
 assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V3.13')"));
 assert.ok(root('CHANGELOG.md').includes('## v3.12.0'));assert.ok(root('README.md').includes('## V3.12'));assert.ok(root('CHANGELOG.md').includes('## v3.13.0'));assert.ok(root('README.md').includes('## V3.13'));
 const arch=root('ARCHITECTURE.md'),agents=root('AGENTS.md');
 assert.ok(arch.includes('## 1. 레이어')&&arch.includes('## 2. 모듈 맵')&&arch.includes('## 4. 변경 유형별 열어볼 파일')&&arch.includes('## 7. 마이그레이션 이력'));
 assert.ok(agents.includes('ARCHITECTURE.md')&&agents.includes('npm run modules'));
 assert.ok(root('docs/architecture.md').includes('../ARCHITECTURE.md'),'docs/architecture.md points at the absorbed doc');
 const report=buildReport(srcDir);
 assert.equal(report.enforcedViolations.length,0,'new modules break no guard');
 assert.ok(report.enforcedCount>=55);
 assert.deepEqual(report.legacyViolations.map(v=>v.path).sort(),['InstrumentCluster.jsx','audio.js','combustionFx.js','styles/base.css'],'only the stage 2–3 / legacy style.css targets are still over the cap');
 assert.equal(report.rows.filter(r=>r.path.startsWith('audio/model/')).length,7);
});

test('v3.12 split modules are behaviour-identical to the old shim entry points',async()=>{
 const shim=await import('../src/audioModel.js'),model=await import('../src/audio/model/index.js');
 const {ENGINES}=await import('../src/core/engine/engine.js');
 const engine=ENGINES.find(e=>e.id==='m340i')||ENGINES[0];
 const input={engine,vehicleId:'m340i',rpm:4200,throttle:.7,load:.6,combustion:true,fuelCut:false,exhaustPreset:'sport',popIntensity:.5,balance:.5,room:'tunnel',volumeBoost:1.4};
 assert.deepEqual(shim.audioParams(input),model.audioParams(input));
 const a=shim.richExhaustHarmonics(engine,{vehicleId:'m340i'}),b=model.richExhaustHarmonics(engine,{vehicleId:'m340i'});
 assert.deepEqual([...a.real],[...b.real]);assert.deepEqual([...a.imag],[...b.imag]);
 assert.equal(shim.exhaustCharacter(engine,'m340i').id,model.exhaustCharacter(engine,'m340i').id);
 assert.equal(shim.softClip(.42,1.8),model.softClip(.42,1.8));
 const oldPrefs=await import('../src/uiPrefs.js'),newI18n=await import('../src/ui/i18n/index.js'),newStatus=await import('../src/ui/status.js'),newPrefs=await import('../src/ui/prefs.js');
 assert.equal(oldPrefs.translate('ko','app.subtitle'),newI18n.translate('ko','app.subtitle'));
 assert.deepEqual(oldPrefs.statusBadges({spec:{},bench:{coolant:118,knock:.6},power:{combustion:true},turbo:{boost:.9},vehicle:{}}),newStatus.statusBadges({spec:{},bench:{coolant:118,knock:.6},power:{combustion:true},turbo:{boost:.9},vehicle:{}}));
 assert.equal(oldPrefs.normalizeMode('x'),newPrefs.normalizeMode('x'));
 const oldCluster=await import('../src/clusterStyles.js'),newCluster=await import('../src/features/cluster/clusterMath.js'),registry=await import('../src/features/cluster/registry.js');
 assert.equal(oldCluster.arcPath(50,50,40,120,300),newCluster.arcPath(50,50,40,120,300));
 assert.deepEqual(oldCluster.nextClusterStyle('track',1),registry.nextClusterStyle('track',1));
 assert.equal(oldCluster.CLUSTER_STYLES.length,8);assert.equal(registry.CLUSTER_STYLES.length,8);
});
