// v3.20.0 test helper: resolves source files by their logical module name.
// Legacy file names (kept as thin compatibility shims in src/) map to the module(s) they were split into,
// so the earlier regression tests keep checking the same code after the v3.20.0 modularisation.
import {readFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const SRC=resolve(dirname(fileURLToPath(import.meta.url)),'../src');
const ROOT=resolve(SRC,'..');
const listFiles=dir=>{
 const out=[];const walk=d=>{for(const name of readdirSync(resolve(SRC,d)).sort()){const p=d+'/'+name;if(statSync(resolve(SRC,p)).isDirectory())walk(p);else if(/\.(js|jsx)$/.test(name))out.push(p);}};
 walk(dir);return out;
};
const GROUPS={
 'audio.js':['audio/player'],
 'scene.js':['render/EngineScene.js','render/mechanics/sceneKit.js','render/mechanics/sceneParts.js'],
 'combustionFx.js':['render/fx'],
 'mechanicalDetail.js':['render/mechanics/mechanicalDetail.js','render/mechanics/valvetrain.js','render/mechanics/hardware.js','render/mechanics/partKit.js'],
 'InstrumentCluster.jsx':['features/cluster/InstrumentCluster.jsx','features/cluster/telemetry.js','features/cluster/parts','features/cluster/styles'],
 'EngineControls.jsx':['features/engine/EngineControls.jsx','features/engine/Accelerator.jsx','features/engine/HybridPanel.jsx','features/engine/SpecPanel.jsx','features/engine/FuelPanel.jsx','features/engine/TurboControls.jsx','features/engine/CustomBuilder.jsx','features/engine/constants.js','features/shared/Icon.jsx'],
 'DriveControls.jsx':['features/drive/DriveControls.jsx','features/drive/GearSelector.jsx','features/drive/Pedals.jsx','features/drive/DrivePanel.jsx'],
 'Workbench.jsx':['app/Workbench.jsx','app/constants.js','app/shell','app/workspaces','app/dialogs/PreferencesDialog.jsx'],
 'useEngineLab.js':['app/controller/useEngineLab.js','app/controller/useLabPrefs.js','app/controller/usePedalRamp.js','app/controller/sceneUpdate.js','app/controller/useLabRuntime.js'],
 'UiContext.jsx':['ui/UiContext.jsx'],
 'UiWidgets.jsx':['features/shared/UiWidgets.jsx'],
 'Showroom.jsx':['features/garage/Showroom.jsx'],
 'ComponentInspector.jsx':['features/garage/ComponentInspector.jsx'],
 'EngineStage.jsx':['features/stage/EngineStage.jsx'],
 'FaultDiagnostics.jsx':['features/lab/FaultDiagnostics.jsx'],
 'LabDialog.jsx':['app/dialogs/LabDialog.jsx'],
 'MoreDialog.jsx':['app/dialogs/MoreDialog.jsx'],
 'CompareDialog.jsx':['features/lab/CompareDialog.jsx'],
 'DragRace.jsx':['features/lab/DragRace.jsx'],
 'TuningWorkshop.jsx':['features/lab/TuningWorkshop.jsx'],
 'BenchPanel.jsx':['features/dyno/BenchPanel.jsx'],
 'ClusterControls.jsx':['features/cluster/ClusterControls.jsx'],
 'AnalogCluster.jsx':['features/cluster/AnalogCluster.jsx'],
 'TransmissionPanel.jsx':['features/drive/TransmissionPanel.jsx'],
 'RealismDrivePanel.jsx':['features/drive/RealismDrivePanel.jsx'],
 'HybridHud.jsx':['features/drive/HybridHud.jsx'],
 'Monitor.jsx':['features/dyno/Monitor.jsx'],
 'VehicleProfilePanel.jsx':['features/dyno/VehicleProfilePanel.jsx'],
 'PhysicsTestsPanel.jsx':['features/dyno/PhysicsTestsPanel.jsx'],
 'CombustionPanel.jsx':['features/dyno/CombustionPanel.jsx'],
 'CoolingPanel.jsx':['features/dyno/CoolingPanel.jsx'],
 'useMomentaryPedal.js':['ui/hooks/useMomentaryPedal.js'],
 'audioOffline.js':['audio/offline/audioOffline.js'],
 'hybridScene.js':['render/assemblies/hybridScene.js'],
 'systemsScene.js':['render/assemblies/systemsScene.js'],
 'turboScene.js':['render/assemblies/turboScene.js'],
 'rotaryScene.js':['render/assemblies/rotaryScene.js'],
 'fxModel.js':['render/model/fxModel.js'],
 'mechanicalModel.js':['render/model/mechanicalModel.js'],
 'graphicsModel.js':['render/model/quality.js'],
 'dialogUtils.js':['ui/dialogUtils.js'],
 'PartSheet.jsx':['app/dialogs/PartSheet.jsx'],
};
export function readSrc(p){
 if(p.startsWith('src/'))p=p.slice(4);
 if(GROUPS[p])return GROUPS[p].map(readSrc).join('\n');
 if(!/\.(js|jsx|css|json|md)$/.test(p)&&!p.includes('.'))return listFiles(p).map(f=>readFileSync(resolve(SRC,f),'utf8')).join('\n');
 if(existsSync(resolve(SRC,p)))return readFileSync(resolve(SRC,p),'utf8');
 return readFileSync(resolve(ROOT,p),'utf8');
}
export function readRoot(p){return readFileSync(resolve(ROOT,p),'utf8');}
