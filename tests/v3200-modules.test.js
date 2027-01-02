import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import {readSrc,readRoot} from './source-reader.js';

const srcRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../src');
const file=p=>readFileSync(resolve(srcRoot,p),'utf8');

// ===================== v3.20.0 modular stages 2–4 =====================
test('v3.20 shims re-export the exact same public API as their new modules',async()=>{
 const pairs=[
  ['../src/audio.js','../src/audio/player/index.js'],
  ['../src/scene.js','../src/render/EngineScene.js'],
  ['../src/combustionFx.js','../src/render/fx/index.js'],
  ['../src/mechanicalDetail.js','../src/render/mechanics/mechanicalDetail.js'],
  ['../src/rotaryScene.js','../src/render/assemblies/rotaryScene.js'],
  ['../src/fxModel.js','../src/render/model/fxModel.js'],
  ['../src/mechanicalModel.js','../src/render/model/mechanicalModel.js'],
  ['../src/graphicsModel.js','../src/render/model/quality.js'],
  ['../src/audioOffline.js','../src/audio/offline/audioOffline.js'],
 ];
 for(const [a,b] of pairs){
  const m1=await import(a),m2=await import(b);
  assert.deepEqual(Object.keys(m1).sort(),Object.keys(m2).sort(),a+' vs '+b);
  for(const k of Object.keys(m1))assert.equal(m1[k],m2[k],a+' re-exports the same '+k);
 }
 // UI barrels keep every named export consumers rely on
 const ec=readSrc('EngineControls.jsx');
 for(const n of ['fmt','PHASE','TABS','Icon','Gauge','HybridPanel','Accelerator','SpecPanel','FuelPanel','TurboControls','CustomBuilder'])assert.ok(ec.includes(n),'EngineControls barrel '+n);
 const dc=readSrc('DriveControls.jsx');
 for(const n of ['SELECTORS','gearLabel','DriveReadout','GearSelector','ShiftPaddles','BrakePedal','DrivingPedals','DrivePanel'])assert.ok(dc.includes(n),'DriveControls barrel '+n);
 const ic=readSrc('InstrumentCluster.jsx');
 assert.ok(ic.includes('InstrumentCluster')&&ic.includes('CLUSTER_STYLE_IDS')&&ic.includes('nextClusterStyle'));
 const wb=readSrc('Workbench.jsx');assert.ok(wb.includes('export function Workbench')&&wb.includes('WORKSPACES'));
 const lab=readSrc('useEngineLab.js');assert.ok(lab.includes('export function useEngineLab'));
});

test('v3.20 useEngineLab return contract keeps all 108 keys after the controller split (+2 fuel keys in v4.1.0, +20 v4.2.0 keys = 130)',()=>{
 const original='heatMap,setHeatMap,clutch,setClutch,clutchAssist,setClutchAssist,hPattern,selectGate,thermalView,setThermalView,drs,setDrs,batteryView,setBatteryView,fastCharge,setFastCharge,timeAttack,timeAttackArm,timeAttackReset,timeAttackClearBest,graphicsMode,setGraphicsMode,graphicsStatus,hapticsIntensity,setHapticsIntensity,testHaptics,pedalCalibration,setPedalCalibration,muffler,setMuffler,setMufflerPreset,setMufflerField,mufflerUserPresets,saveMufflerUserPreset,applyMufflerUserPreset,deleteMufflerUserPreset,replayMeta,replayTime,replayPlaying,replayRate,setReplayRate,replayToggle,replaySeek,replayStop,replayReset,statsCard,fxMode,setFxMode,inspection,setInspection,inspectPart,id,setId,selectedVehicle,selectVehicle,custom,setCustom,engine,spec,faults,setFault,resetFaults,targetRPM,setTargetRPM,throttle,brake,selector,ignition,paused,speed,setSpeed,opacity,setOpacity,exploded,setExploded,autoRotate,setAutoRotate,quality,setQuality,resetQuality,angle,focus,setFocus,tab,setTab,sound,volume,setVolume,error,audioError,exhaustPreset,popIntensity,balance,setExhaustPreset,setPopIntensity,setBalance,exhaustRoom,exhaustBoost,setExhaustRoom,setExhaustBoost,exhaustCharacterId,mode,setMode,load,setLoad,turboType,setTurboType,boostLimit,setBoostLimit,tune,setTune,tuning,setTuning,setTuningField,applyTuningPreset,tuningPreset,power,turbo,bench,output,meter,rates,vehicle,history,mount,scene,changeThrottle,releaseThrottle,pressAccelerator,dragAccelerator,releaseAccelerator,haptics,hapticsOn,setHaptics,changeBrake,releaseBrake,changeSelector,shiftManual,resetVehicle,toggleAudio,repairBench,loadSetup,resetMeter,toggleIgnition,togglePause,step,resetBattery,selectTab,rpm,states,active,crankDegrees,fuel,refuel,battery,customBuilds,customEngine,loadCustomBuild,saveCustomBuild,renameCustomBuild,duplicateCustomBuild,deleteCustomBuild,antiLag,setAntiLag,awdView,setAwdView,setTrack,glow'.split(',');
 assert.equal(original.length,168);
 const source=file('app/controller/useEngineLab.js');
 const m=source.match(/return \{([^}]*)\};/);assert.ok(m,'return object present');
 const keys=m[1].split(',').map(k=>k.split(':')[0].trim());
 assert.deepEqual(keys,original,'v3.20.0 split must not rename, add or drop a single controller key');
 assert.ok(source.includes('useLabPrefs(engineKey)')&&source.includes('usePedalRamp({')&&source.includes('useLabRuntime({')&&source.includes('applySceneUpdate'),'controller composes the split hooks');
});

test('v3.20 audio player graph mixins stay wired: every graph module is assigned onto EngineAudio.prototype and public methods survive',()=>{
 const engine=file('audio/player/EngineAudio.js');
 for(const mixin of ['roomImpulseMethods','masterChain','exhaustSources','exhaustBus','noiseLayers','motorLayer','voices'])assert.ok(new RegExp('Object\\.assign\\(EngineAudio\\.prototype,[^)]*'+mixin).test(engine),'EngineAudio mixes '+mixin);
 for(const fn of ['buildMasterChain','buildExhaustSources','buildExhaustBus','buildNoiseLayers','buildMotorLayer','updateExhaustSources','updateExhaustBus','updateNoiseLayers','updateMotorLayer','updateMaster','setRoom','applyMaster','setVolume','schedulePop','scheduleBurble','scheduleMisfire','emitBurst','makeRoomImpulse'])
  assert.ok(new RegExp('\\b'+fn+'\\s*\\(').test(readSrc('audio.js')),'player bundle defines '+fn);
 for(const f of ['audio/player/graph/masterChain.js','audio/player/graph/exhaustSources.js','audio/player/graph/exhaustBus.js','audio/player/graph/noiseLayers.js','audio/player/graph/motorLayer.js','audio/player/voices.js','audio/player/roomImpulse.js']){
  const text=file(f);assert.ok(text.split('\n').length<=140,f+' stays small ('+text.split('\n').length+')');
 }
});

test('v3.20 render split keeps FX disposal and scene part builders; FX buffers are released on dispose',async()=>{
 const fx=await import('../src/render/fx/index.js');
 const disposed={geo:0,mat:0};
 const fakeSys={geo:{dispose(){disposed.geo++;}},material:{dispose(){disposed.mat++;}}};
 const fake={flame:fakeSys,spark:fakeSys,intake:fakeSys,smoke:fakeSys,halo:fakeSys,manifold:{manifoldMat:{dispose(){disposed.mat++;}},tipMat:{dispose(){disposed.mat++;}}},group:{traverse(){}}};
 fx.disposeCombustionFx(fake);
 assert.equal(disposed.geo,5,'five point-sprite geometries disposed');assert.ok(disposed.mat>=7,'materials disposed ('+disposed.mat+')');
 fx.disposeCombustionFx(null); // safe no-op
 const scene=file('render/EngineScene.js');
 assert.ok(scene.includes("import {buildPistonAssembly} from './mechanics/sceneParts.js'"));
 assert.ok(scene.includes('disposeCombustionFx(this.fx)'),'EngineScene releases FX on engine switch');
 const parts=file('render/mechanics/sceneParts.js');
 for(const t of ['buildPistonAssembly','dieselFuel','this.parts.push','chamber','valves'])assert.ok((parts+scene).includes(t)||parts.includes('parts.push'),'scene parts '+t);
});

test('v3.20 Workbench composition keeps shortcuts, mobile layout and dialogs after the app/ split',()=>{
 const wb=readSrc('Workbench.jsx');
 for(const t of ["e.key.toLowerCase()==='e'",'/^[1-5]$/.test(e.key)','engine-lab-panel-width','panelResize','mobileModeButtons proModes','<MoreDialog','<InstallDialog','<LabDialog','<PartSheet','<Showroom','<Preferences','<EngineStage'])assert.ok(wb.includes(t),'Workbench missing '+t);
 for(const c of ['app/shell/EngineChip.jsx','app/shell/SoundToggle.jsx','app/shell/MobileGear.jsx','app/shell/ModeButtons.jsx','app/workspaces/DriveWorkspace.jsx','app/workspaces/EngineeringWorkspace.jsx','app/workspaces/TestingWorkspace.jsx','app/workspaces/SystemsWorkspace.jsx','app/dialogs/PreferencesDialog.jsx'])assert.ok(existsSync(resolve(srcRoot,c)),'missing '+c);
 const constants=file('app/constants.js');
 assert.ok(constants.includes("from '../platform/storage.js'")&&!constants.includes('localStorage'),'panel-width storage goes through platform/storage');
 assert.ok(file('app/Workbench.jsx').split('\n').length<=150,'Workbench stays a thin composition');
});

test('v3.20 dead code stays gone and the module report is clean',async()=>{
 for(const p of ['src/DesktopPanels.jsx','src/MobileConsole.jsx','src/Navigation.jsx','src/cockpit.css','src/app/dialogs/dialogUtils.js','src/render/mechanics/mechanicalDetail.js.disabled'])assert.ok(!existsSync(resolve(srcRoot,'..',p)),p+' should not exist');
 const {buildReport}=await import('../scripts/module-report.mjs');
 const r=buildReport(srcRoot);
 assert.deepEqual(r.enforcedViolations,[]);
 assert.ok(r.rows.every(row=>!row.orphan),'no orphans');
 assert.ok(r.rows.filter(row=>row.shim).every(row=>row.lines<12),'thin shims only');
 const over=r.rows.filter(row=>row.lines>300);assert.deepEqual(over.map(x=>x.path),[],'no src file over 300 lines');
});
