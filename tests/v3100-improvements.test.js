import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STRINGS,translate} from '../src/uiPrefs.js';
import {
 GRAPHICS_QUALITIES,DEFAULT_QUALITY,QUALITY_STORAGE_KEY,QUALITY_CHOICE_KEY,GRAPHICS_PRESETS,
 normalizeQuality,qualityPreset,hasExplicitQualityChoice,readQuality,writeQuality,resetQualityPreference,
 computePixelRatio,nextAdaptiveRatio,frameIntervalFor,shouldRender,graphicsSnapshot,
} from '../src/graphicsModel.js';
import {closeOnBackdropClick} from '../src/dialogUtils.js';

const src=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const memory=(initial={})=>{const data={...initial};return {data,getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,setItem:(k,v)=>{data[k]=String(v);},removeItem:k=>{delete data[k];}};};

test('v3.10 graphics default is maximum on a fresh load and the presets rank high > adaptive > eco',()=>{
 assert.equal(DEFAULT_QUALITY,'high');
 assert.deepEqual(GRAPHICS_QUALITIES,['high','adaptive','eco']);
 const high=GRAPHICS_PRESETS.high,adaptive=GRAPHICS_PRESETS.adaptive,eco=GRAPHICS_PRESETS.eco;
 assert.equal(high.maxPixelRatio,2);assert.ok(high.maxPixelRatio>adaptive.maxPixelRatio&&adaptive.maxPixelRatio>eco.maxPixelRatio);
 assert.equal(high.shadows,'soft');assert.equal(high.shadowMapSize,1024);assert.equal(adaptive.shadowMapSize,512);assert.equal(eco.shadows,'off');
 assert.equal(high.environment,true);assert.ok(high.environmentIntensity>adaptive.environmentIntensity&&adaptive.environmentIntensity>0);assert.equal(eco.environment,false);
 assert.equal(high.fxQuality,'high');assert.equal(high.frameIntervalMs,0);assert.equal(adaptive.frameIntervalMs,15.5);assert.equal(eco.frameIntervalMs,32);
 assert.equal(high.mechanicalDetail,true);assert.equal(high.antialias,true);
 assert.ok(high.exposure>=adaptive.exposure&&adaptive.exposure>=eco.exposure);
 assert.equal(normalizeQuality('ultra'),'high');assert.equal(normalizeQuality(null),'high');assert.equal(normalizeQuality('eco'),'eco');
 assert.equal(qualityPreset(undefined).id,'high');
 // fresh storage: no key at all → maximum
 assert.equal(readQuality(memory()),'high');
 assert.equal(readQuality(null),'high');
});

test('v3.10 legacy low defaults are upgraded once; explicit settings choices are always respected',()=>{
 // <=v3.9 auto-saved 'adaptive' (or a stale 'eco') without a user choice marker → upgrade to high
 const legacyAdaptive=memory({[QUALITY_STORAGE_KEY]:'adaptive'});
 assert.equal(hasExplicitQualityChoice(legacyAdaptive),false);
 assert.equal(readQuality(legacyAdaptive),'high');
 assert.equal(readQuality(memory({[QUALITY_STORAGE_KEY]:'eco'})),'high');
 assert.equal(readQuality(memory({[QUALITY_STORAGE_KEY]:'high'})),'high');
 // a user who picks a level in Workspace settings gets it saved explicitly and kept
 const store=memory();
 assert.equal(writeQuality(store,'eco',{explicit:true}),'eco');
 assert.equal(store.data[QUALITY_STORAGE_KEY],'eco');assert.equal(store.data[QUALITY_CHOICE_KEY],'user');
 assert.equal(hasExplicitQualityChoice(store),true);
 assert.equal(readQuality(store),'eco');
 assert.equal(writeQuality(store,'adaptive',{explicit:true}),'adaptive');assert.equal(readQuality(store),'adaptive');
 assert.equal(writeQuality(store,'high',{explicit:true}),'high');assert.equal(readQuality(store),'high');
 // an explicit marker with a broken value falls back to the max default
 assert.equal(readQuality(memory({[QUALITY_CHOICE_KEY]:'user',[QUALITY_STORAGE_KEY]:'bogus'})),'high');
 // non-explicit writes never create the explicit marker (migration write on first load)
 const migrate=memory({[QUALITY_STORAGE_KEY]:'adaptive'});
 assert.equal(writeQuality(migrate,'high'),'high');
 assert.equal(Object.prototype.hasOwnProperty.call(migrate.data,QUALITY_CHOICE_KEY),false);
 // reset to defaults clears the explicit choice and returns maximum graphics
 assert.equal(resetQualityPreference(store),'high');
 assert.equal(readQuality(store),'high');
 assert.equal(hasExplicitQualityChoice(store),false);
 // blocked storage never throws
 const broken={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');},removeItem(){throw new Error('blocked');}};
 assert.equal(readQuality(broken),'high');
 assert.doesNotThrow(()=>writeQuality(broken,'eco',{explicit:true}));
 assert.doesNotThrow(()=>resetQualityPreference(broken));
 assert.equal(readQuality(broken),'high');
});

test('v3.10 pixel-ratio caps keep maximum graphics inside a safe mobile WebView GPU budget',()=>{
 // Pixel 7 class (412×915 CSS, DPR 2.625) → capped at 2.0 on high, never 2.625
 assert.equal(computePixelRatio('high',2.625,382,590),2);
 // desktop 1× display stays native 1.0
 assert.equal(computePixelRatio('high',1,1250,411),1);
 // adaptive respects its dynamic multiplier up to 1.4 and its own 1.75 ceiling
 assert.equal(computePixelRatio('adaptive',3,382,590,1.25),1.25);
 assert.equal(computePixelRatio('adaptive',3,382,590,1.4),1.4);
 assert.equal(computePixelRatio('adaptive',3,382,590,9),1.4);
 assert.equal(computePixelRatio('adaptive',1,382,590,1.4),1);
 // eco never exceeds 1.0 even on a 3× phone
 assert.equal(computePixelRatio('eco',3.5,382,590),1);
 // total pixel budget: a huge viewport is clamped below the preset cap (sqrt(maxPixels / area))
 const big=computePixelRatio('high',3,4000,3000);
 assert.ok(big<2&&big<=Math.sqrt(GRAPHICS_PRESETS.high.maxPixels/(4000*3000))+1e-6&&big>=.5,'big viewport ratio '+big);
 // 0 / NaN / tiny inputs stay finite and at least 0.5
 for(const [d,w,h] of [[NaN,0,0],[0,1,1],[1,NaN,NaN]]){
  const r=computePixelRatio('high',d,w,h);assert.ok(Number.isFinite(r)&&r>=.5&&r<=2,JSON.stringify([d,w,h,r]));
 }
 // adaptive controller steps down on slow frames, recovers on fast ones, and clamps
 assert.equal(nextAdaptiveRatio(1.25,30),1.1);
 assert.equal(nextAdaptiveRatio(1.1,15),1.2);
 assert.equal(nextAdaptiveRatio(.75,30),.75);
 assert.equal(nextAdaptiveRatio(1.4,12),1.4);
 // frame pacing: high uncapped, adaptive ~64 fps, eco 30 fps
 assert.equal(frameIntervalFor('high'),0);assert.equal(frameIntervalFor('adaptive'),15.5);assert.equal(frameIntervalFor('eco'),32);
 assert.equal(shouldRender('high',1000,999),true);
 assert.equal(shouldRender('adaptive',1000,990),false);assert.equal(shouldRender('adaptive',1000,980),true);
 assert.equal(shouldRender('eco',1000,975),false);assert.equal(shouldRender('eco',1000,960),true);
 assert.equal(shouldRender('high',1000,0),true);
 const snap=graphicsSnapshot('high',2);
 assert.deepEqual(snap,{graphics:'high',pixelRatio:'2.00',shadows:'soft',environment:'true',exposure:'1.45',fx:'high'});
});

test('v3.10 scene wires maximum graphics: PMREM environment, soft shadows, capped pixel ratio, box-fit camera',()=>{
 const scene=src('scene.js');
 for(const token of [
  "import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'",
  'new THREE.PMREMGenerator(this.renderer)','new RoomEnvironment()','pmrem.fromScene(room,.04)','this.scene.environment=',
  'this.scene.environmentIntensity=','shadowMap.enabled=true','shadowMap.type=THREE.PCFSoftShadowMap',
  'light.castShadow=true','light.shadow.mapSize.set(1024,1024)','floor.receiveShadow=true',
  'updateMeshShadows()','o.castShadow=!glass;o.receiveShadow=!glass','applyQuality(quality)','computePixelRatio(',
  'nextAdaptiveRatio(','frameIntervalFor(','webglcontextrestored','this.root.traverse(o=>{if(!o.isMesh||!o.geometry',
  'this.userAdjusted=false','this.controls.addEventListener(\'start\'','quality:normalizeQuality(GRAPHICS_PRESETS.high.id)',
  'publishGraphics()','this.applyQuality(this.quality);',
 ])assert.ok(scene.includes(token),'scene.js includes '+token);
 assert.ok(scene.includes("effects:'enhanced'"),'combustion fx stays cinematic by default');
 assert.ok(!scene.includes("quality:'adaptive'"),'no stale adaptive default remains in scene settings');
});

test('v3.10 hook, settings UI and every sheet are wired for max defaults and one-tap dismiss',()=>{
 const lab=src('useEngineLab.js'),wb=src('Workbench.jsx'),stage=src('EngineStage.jsx');
 assert.ok(lab.includes('readQuality')&&lab.includes('writeQuality')&&lab.includes('resetQualityPreference'));
 assert.ok(lab.includes('explicit:true')&&lab.includes('resetQuality')&&lab.includes('quality,setQuality,resetQuality'));
 assert.ok(!lab.includes("['eco','adaptive','high'].includes(q)?q:'adaptive'"),'old adaptive default removed');
 assert.ok(wb.includes('data-quality={lab.quality}'));
 assert.ok(wb.includes("lab.resetQuality?.()")&&wb.includes('desktopWidthRow'));
 // quality select lists Maximum first and keeps all three levels for manual lowering
 const sel=wb.slice(wb.indexOf('settings.quality\'')-80,wb.indexOf('settings.quality.note'));
 assert.ok(sel.indexOf('value="high"')>0&&sel.indexOf('value="high"')<sel.indexOf('value="adaptive"'),'high is the first option');
 assert.ok(sel.includes('value="eco"'),'manual lowering to eco remains');
 assert.ok(wb.includes("showTips();"));
 for(const [name,markup] of [['Workbench.jsx',wb],['LabDialog.jsx',src('LabDialog.jsx')],['PartSheet.jsx',src('PartSheet.jsx')],['MoreDialog.jsx',src('MoreDialog.jsx')],['Showroom.jsx',src('Showroom.jsx')],['InstallDialog.jsx',src('app/dialogs/InstallDialog.jsx')],['ClusterControls.jsx',src('ClusterControls.jsx')]]){
  assert.ok(markup.includes('closeOnBackdropClick'),name+' closes on backdrop tap');
 }
 assert.ok(stage.includes('data-fx={lab.fxMode')&&stage.includes('<InstrumentCluster lab={lab} style={clusterStyle}/>')&&stage.includes('<ClusterStyleChip'));
});

test('v3.10 backdrop dismiss helper only closes clicks outside the dialog box',()=>{
 let closed=0;
 const dialog={getBoundingClientRect:()=>({left:10,top:100,right:200,bottom:300}),close(){closed++;}};
 // click on the backdrop above the bottom sheet → close
 closeOnBackdropClick({currentTarget:dialog,target:dialog,clientX:50,clientY:40});assert.equal(closed,1);
 // click on the dialog padding inside its box → stay open
 closeOnBackdropClick({currentTarget:dialog,target:dialog,clientX:50,clientY:200});assert.equal(closed,1);
 // click on a child control → stay open
 closeOnBackdropClick({currentTarget:dialog,target:{},clientX:50,clientY:40});assert.equal(closed,1);
});

test('v3.10 mobile CSS: 44 px footer targets, bottom-sheet handle, no-wrap pedals and landscape side cluster',()=>{
 const css=['base.css','layout.css','picker.css','controls.css','panels.css','cockpit.css','clusters.css','clusters-styles.css','responsive.css'].map(n=>src('styles/'+n)).join('\n');
 for(const token of [
  '-webkit-tap-highlight-color:transparent',
  '.workbench.engineApp{grid-template-rows:44px minmax(0,1fr) auto}',
  '.workbench .clusterStyleMain,.workbench .clusterStyleNext{height:44px;min-height:44px}',
  '.workbench .statusQuiet,.workbench .statusBadge,.workbench .faultBadge{height:44px;min-height:44px',
  '.workDialog::before{content:\'\'',
  '.settingsDialog .label{display:grid;grid-template-columns:max-content minmax(0,1fr)',
  '.desktopWidthRow{display:none!important}',
  '.cockpitDrive :is(.acceleratorPedal,.brakePedal) span{white-space:nowrap',
  '.workbench .workStage .workStagePanel{grid-template-columns:minmax(0,1fr) clamp(220px,34%,300px)',
  'grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:auto auto;align-content:center',
  '.workbench[data-mode=pro] .cockpitBar{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);grid-template-areas:"core drive" "modes modes"',
  'max-height:600px) and (orientation:portrait)',
 ])assert.ok(css.includes(token),'workbench.css includes '+token);
 // the landscape two-column rule must outrank the v3.4 single-column containment rule
 const containment=css.indexOf('.workbench .workStage .workStagePanel{grid-template-columns:minmax(0,1fr);min-width:0}');
 const landscape=css.indexOf('.workbench .workStage .workStagePanel{grid-template-columns:minmax(0,1fr) clamp(220px,34%,300px)');
 assert.ok(containment>0&&landscape>containment,'landscape rule comes after containment with equal specificity');
});

test('v3.10 UI strings describe the maximum default in Korean and English',()=>{
 for(const lang of ['en','ko'])for(const key of ['settings.quality.high','settings.quality.adaptive','settings.quality.eco','settings.quality.note','settings.reset','app.subtitle'])assert.ok(STRINGS[lang][key]&&STRINGS[lang][key].length>2,lang+' '+key);
 assert.ok(STRINGS.en['settings.quality.high'].includes('Maximum'));assert.ok(STRINGS.en['settings.quality.high'].includes('default'));
 assert.ok(STRINGS.ko['settings.quality.high'].includes('최고 화질'));assert.ok(STRINGS.ko['settings.quality.high'].includes('기본'));
 assert.ok(STRINGS.en['settings.quality.note'].includes('shadows'));assert.ok(STRINGS.ko['settings.quality.note'].includes('그림자'));
 assert.equal(translate('ko','settings.reset'),'기본값으로 초기화');
 assert.ok(translate('en','app.subtitle').includes('V3.19'));assert.ok(translate('ko','app.subtitle').includes('V3.19'));
 assert.ok(translate('ko','app.subtitle').includes('최고 화질'));assert.ok(translate('en','app.subtitle').includes('Maximum graphics'));
});

test('v3.10 package version is bumped to 3.10.0 in package.json and lockfile',()=>{
 const pkg=JSON.parse(src('../package.json'));
 assert.equal(pkg.version,'3.19.0');
 const lock=JSON.parse(src('../package-lock.json'));
 assert.equal(lock.version,'3.19.0');assert.equal(lock.packages[''].version,'3.19.0');
});
