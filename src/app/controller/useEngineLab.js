// Module: app/controller/useEngineLab — lab controller: powertrain selection, simulation state, bridges and the
// stable return contract (~90 keys) consumed by every workspace. v3.20.0 split:
//   useLabPrefs.js (persisted settings/tuning), usePedalRamp.js (progressive pedal), sceneUpdate.js (scene payload),
//   useLabRuntime.js (scene/audio/clock/keyboard lifecycle).
import {baselineInduction} from '../../core/data/engineOperatingProfiles.js';
import {useState,useMemo,useRef,useEffect,useCallback} from 'react';
import {ENGINES,CYCLE,cylinders,cylinderState} from '../../core/engine/engine.js';
import {getSpec,customSpec,emptyMeter} from '../../core/sim/consumption.js';
import {refuelFuel} from '../../core/sim/fuelSystem.js';
import {audioActive,exhaustCharacter} from '../../audio/model/index.js';
import {defaultTune,initialBench} from '../../core/sim/bench.js';
import {initialTurbo,TURBO_TYPES} from '../../core/engine/turbo.js';
import {initialSimulation} from '../../core/sim/simulation.js';
import {initialVehicle,vehicleSpec} from '../../core/drivetrain/vehicle.js';
import {gearCount,shaftRPM} from '../../core/drivetrain/transmission.js';
import {evaluateShift,clutchEngagement} from '../../core/drivetrain/clutch.js';
import {manualShiftKind} from '../../core/drivetrain/manualMode.js';
import {createReplay} from '../../core/sim/replay.js';
import {findVehicle,vehicleEngine} from '../../core/data/vehicleProfiles.js';
import {applyTuningToTune,camProfile,boostTarget as tuningBoostTarget} from '../../core/engine/tuning.js';
import {FAULT_DEFAULTS,FAULT_KEYS} from '../../core/engine/faults.js';
import {writeQuality} from '../../render/model/quality.js';
import {getStorage} from '../../platform/storage.js';
import {shouldStartAudioOnIgnition} from '../../ui/status.js';
import {idlePedal as idlePedalZero} from '../../ui/accelPedal.js';
import {useLabPrefs} from './useLabPrefs.js';
import {usePedalRamp} from './usePedalRamp.js';
import {applySceneUpdate} from './sceneUpdate.js';
import {useLabRuntime} from './useLabRuntime.js';
import {useReplay} from './useReplay.js';
import {useTimeAttack} from './useTimeAttack.js';
import {useCustomBuilds} from './useCustomBuilds.js';
import {readAntiLag,writeAntiLag} from '../../audio/prefs.js';
import {selectorHapticEvent,dispatchHapticEvent} from '../../platform/hapticTriggers.js';

export function useEngineLab(){
 const [id,setEngineId]=useState('single'),[custom,setCustom]=useState(null),[vehicleId,setVehicleId]=useState('');
 // v4.3.0 custom engine builder builds, anti-lag toggle and 4WD cutaway toggle.
 const builds=useCustomBuilds();
 const [antiLag,setAntiLagState]=useState(()=>readAntiLag(getStorage())),[awdView,setAwdView]=useState(false);
 const setAntiLag=useCallback(v=>{setAntiLagState(writeAntiLag(getStorage(),v));},[]);
 const selectedVehicle=findVehicle(vehicleId);
 const engine=useMemo(()=>{if(builds.customEngine)return builds.customEngine;if(selectedVehicle)return vehicleEngine(selectedVehicle);const e=ENGINES.find(e=>e.id===id)||ENGINES[0];return custom?.id===e.id?{...e,customSpec:custom}:e;},[id,custom,selectedVehicle,builds.customEngine]);
 const spec=getSpec(engine);
 const [targetRPM,setTargetRPM]=useState(9000),[throttle,setThrottle]=useState(0),[brake,setBrake]=useState(0),[selector,setSelector]=useState('D'),[ignition,setIgnition]=useState(false),[paused,setPaused]=useState(false);
 const [speed,setSpeed]=useState(1),[opacity,setOpacity]=useState(.19),[exploded,setExploded]=useState(false),[autoRotate,setAutoRotate]=useState(false);
 const [angle,setAngle]=useState(0),[focus,setFocus]=useState(1),[tab,setTab]=useState('drive'),[heatMap,setHeatMap]=useState(false),[inspection,setInspection]=useState(null);
 const [sound,setSound]=useState(false),[volume,setVolume]=useState(.55),[error,setError]=useState(''),[audioError,setAudioError]=useState('');
 // v3.16.0: Tuning Workshop state (boost trim, cam profile, ignition timing) is saved per engine.
 const engineKey=selectedVehicle?.id||engine.id;
 const prefs=useLabPrefs(engineKey);
 const {quality,setQuality,resetQuality,graphicsMode,setGraphicsMode,graphicsStatus,setGraphicsStatus,fxMode,setFxMode,hapticsOn,setHaptics,hapticsRef,hapticsIntensity,setHapticsIntensity,testHaptics,pedalCalibration,setPedalCalibration,exhaust,exhaustPreset,popIntensity,balance,setExhaustPreset,setPopIntensity,setBalance,exhaustRoom,exhaustBoost,setExhaustRoom,setExhaustBoost,
  muffler,setMuffler,setMufflerPreset,setMufflerField,mufflerUserPresets,saveMufflerUserPreset,applyMufflerUserPreset,deleteMufflerUserPreset,tuning,setTuning,setTuningField,applyTuningPreset,tuningPreset}=prefs;
 // v4.5.0: battery/current cutaway view for EV & hybrid powertrains, and the DC fast-charge simulation toggle.
 const [batteryView,setBatteryView]=useState(false),[fastCharge,setFastCharge]=useState(false);
 const exhaustCharacterId=exhaustCharacter(engine,selectedVehicle?.id||'').id;
 const [mode,setMode]=useState('auto'),[load,setLoad]=useState(.2),[turboType,setTurboType]=useState('none'),[boostLimit,setBoostLimit]=useState(0),[tune,setTune]=useState(defaultTune);
 // v4.2.0: manual clutch pedal, auto-clutch assist, thermal cutaway toggle, F1 DRS flap, run replay.
 const [clutch,setClutchState]=useState(0),[clutchAssist,setClutchAssist]=useState(true),[thermalView,setThermalView]=useState(false),[drs,setDrs]=useState(false);
 const hPattern=useMemo(()=>manualShiftKind(engine,spec)==='hpattern',[engine,spec]);
 const gateRef=useRef({seq:0,target:null}),replayRef=useRef(null),replayActiveRef=useRef(false),grindSeqRef=useRef(0);
 if(!replayRef.current)replayRef.current=createReplay();
 const effectiveTune=useMemo(()=>{const t=applyTuningToTune(tune,tuning,{preset:exhaustPreset,popIntensity,balance});return turboType!=='none'&&boostLimit>0?t:{...t,boostPct:0};},[tune,tuning,exhaustPreset,popIntensity,balance,turboType,boostLimit]);
 // v3.6 fault & diagnostics: intensities 0..100 (%), every fault defaults to 0 (healthy).
 const [faults,setFaults]=useState(FAULT_DEFAULTS);
 const setFault=useCallback((id,value)=>{if(!FAULT_KEYS.includes(id))return;const v=Number.isFinite(+value)?Math.max(0,Math.min(100,+value)):0;setFaults(f=>({...f,[id]:v}));},[]);
 const resetFaults=useCallback(()=>setFaults(FAULT_DEFAULTS),[]);
 const [snapshot,setSnapshot]=useState(()=>initialSimulation(engine)),[history,setHistory]=useState([]);
 const {power,turbo,bench,output,meter,rates,vehicle}=snapshot;
 const mount=useRef(null),scene=useRef(null),audio=useRef(null),audioStarting=useRef(false),soundMuted=useRef(false),latest=useRef({}),simulation=useRef(snapshot),fallbackAngle=useRef(0),historyRef=useRef([]);
 const sampleAt=useRef(0),publishAt=useRef(0);
 latest.current={engine,ignition,paused,targetRPM,mode,load,sound,volume,speed,throttle,brake,selector,turboType,boostLimit,tune:effectiveTune,tuning,exhaustPreset,popIntensity,balance,vehicleId:selectedVehicle?.id||'',exhaustRoom,exhaustBoost,faults,fxMode,clutch,clutchAssist,hPattern,thermalView,drs,antiLag:antiLag&&turboType!=='none'&&turboType!=='none',awdView,manualSeq:gateRef.current.seq,manualTarget:gateRef.current.target,grindSeq:grindSeqRef.current,replayActive:replayActiveRef.current,batteryView,fastCharge,pedalCalibration,muffler,graphicsMode};
 const publish=()=>setSnapshot(simulation.current);
 // v3.15.0 progressive accelerator (ui/accelPedal.js pure model). The 25 ms simulation clock advances the ramp
 // (fixed-dt, physics-friendly: no dependence on rAF pacing) for touch press, drag-to-reduce and the keyboard
 // (Space/ArrowUp), with haptics on press/milestones/detent/release.
 const ramp=usePedalRamp({latest,hapticsRef,setThrottle});
 const {pedalRef,pressing,changeThrottle,advancePedal,pressAccelerator,dragAccelerator,releaseAccelerator}=ramp;
 const releaseThrottle=useCallback(()=>{pressing.current=false;pedalRef.current=idlePedalZero();latest.current.throttle=0;setThrottle(0);},[]);
 const releaseBrake=useCallback(()=>{latest.current.brake=0;setBrake(0);},[]);
 const releasePedals=useCallback(()=>{releaseThrottle();releaseBrake();},[releaseThrottle,releaseBrake]);
 const setClutch=useCallback(v=>{const n=Number.isFinite(+v)?Math.max(0,Math.min(1,+v)):0;latest.current.clutch=n;setClutchState(n);},[]);
 function setId(value){const e=ENGINES.find(x=>x.id===value);if(!e)return;builds.setCustomEngine(null);releasePedals();setClutchState(0);setDrs(false);gateRef.current={seq:0,target:null};const sp=getSpec(e);if(sp.hybridProfile?.parallel)setMode('balanced');else setMode(m=>['recharge','balanced','overtake'].includes(m)?'auto':m);setVehicleId('');setCustom(null);setTune(defaultTune());setFaults(FAULT_DEFAULTS);setIgnition(false);setPaused(false);setTargetRPM(getSpec(e).maxRPM);const i=baselineInduction(e);setTurboType(i.type);setBoostLimit(i.boost);setSelector(e.radial||e.id==='marine100'?'N':'D');setEngineId(value);}
 function selectVehicle(value){
  const p=findVehicle(value);builds.setCustomEngine(null);releasePedals();setVehicleId(p?.id||'');setClutchState(0);setDrs(false);gateRef.current={seq:0,target:null};setCustom(null);setTune({...defaultTune(),payloadKg:p?75:0});setFaults(FAULT_DEFAULTS);setIgnition(false);setPaused(false);setSelector(p?'D':engine.radial||engine.id==='marine100'?'N':'D');
  if(p){setEngineId(p.engineId);setTargetRPM(p.dimensions.maxRPM);setTurboType(p.induction);setBoostLimit(p.boost);}
  else{const e=ENGINES.find(x=>x.id===id)||ENGINES[0],i=baselineInduction(e);setTargetRPM(getSpec(e).maxRPM);setTurboType(i.type);setBoostLimit(i.boost);}
 }
 // v4.3.0: load a saved Custom Engine Builder build into the live 3D cutaway + simulator.
 function applyCustomBuild(build){const eng=builds.loadBuild(build);releasePedals();setClutchState(0);setDrs(false);gateRef.current={seq:0,target:null};const sp=getSpec(eng);setMode(sp.hybridProfile?.parallel?'balanced':m=>['recharge','balanced','overtake'].includes(m)?'auto':m);setVehicleId('');setCustom(null);setTune(defaultTune());setFaults(FAULT_DEFAULTS);setIgnition(false);setPaused(false);setTargetRPM(sp.maxRPM);const ind=baselineInduction(eng);setTurboType(ind.type);setBoostLimit(ind.boost);setSelector('D');setEngineId(eng.id);}
 function setTrack(id){setTune(t=>({...t,track:id}));}
 function changeBrake(v){const n=paused?0:Math.max(0,Math.min(1,v));if(n>.02)releaseThrottle();latest.current.brake=n;setBrake(n);}
 function changeSelector(v){const benchOnly=engine.radial||engine.id==='marine100';if(!['P','R','N','D','M'].includes(v))return;if(benchOnly&&v!=='N')return;const speed=simulation.current.vehicle.speed;if(v==='P'&&Math.abs(speed)>.3)return;if(v==='R'&&speed>.3)return;if((v==='D'||v==='M')&&speed<-.3)return;const prev=latest.current.selector||selector;releasePedals();if(v!=='M'){latest.current.clutch=0;setClutchState(0);}latest.current.selector=v;simulation.current={...simulation.current,vehicle:{...simulation.current.vehicle,shiftRequest:0}};setSelector(v);
  // v4.4.0: Neutral / Reverse (and drive engagement) selector clicks get their own soft double-tick detent.
  if(prev!==v)dispatchHapticEvent(hapticsRef.current,selectorHapticEvent(prev,v));}
 // Manual mode: queue a shift request that the next simulation step consumes (over-rev downshifts are refused in planTransmission).
 // v4.4.0: the shift haptic is fired once by the runtime when the gear change lands (no duplicate tick here).
 function shiftManual(dir){if(latest.current.selector!=='M')return;const d=dir>0?1:-1;const vehicle=simulation.current.vehicle;simulation.current={...simulation.current,vehicle:{...vehicle,shiftRequest:Math.max(-2,Math.min(2,(vehicle.shiftRequest||0)+d))}};publish();}
 // v4.2.0 H-pattern gate: accepts N/R and forward gears only with the clutch disengaged, a rev-match or auto-clutch assist.
 function grindFeedback(){grindSeqRef.current+=1;latest.current.grindSeq=grindSeqRef.current;hapticsRef.current?.grind?.();simulation.current={...simulation.current,vehicle:{...simulation.current.vehicle,grindTimer:.45}};publish();}
 function selectGate(g){
  if(!hPattern)return;const s=simulation.current,v=vehicleSpec(spec,engine.hybrid);
  const canOpen=clutchAssist||clutchEngagement(latest.current.clutch||0)<=.35;
  if(g===0||g===-1){if(!canOpen||(g===-1&&Math.abs(s.vehicle.speed)>.3)){grindFeedback();return;}if(g===-1&&s.vehicle.speed>.3){grindFeedback();return;}changeSelector(g===-1?'R':'N');return;}
  if(s.vehicle.speed<-.3)return;if(selector==='D'||selector==='N'||selector==='R')changeSelector('M');
  const count=gearCount(v),target=Math.max(1,Math.min(count,Math.round(g))),cur=Math.max(1,Math.min(count,Math.round(s.vehicle.gear)||1));
  const verdict=evaluateShift({current:cur,target,gearCount:count,rpm:s.power.rpm,shaft:shaftRPM(Math.abs(s.vehicle.speed),cur,v),pedal:latest.current.clutch||0,assist:!!clutchAssist,needsClutch:true,revCeiling:Math.max(spec.idleRPM,Math.min(targetRPM||spec.maxRPM,spec.maxRPM)),shaftAt:g2=>shaftRPM(Math.abs(s.vehicle.speed),g2,v)});
  if(!verdict.accepted){grindFeedback();return;}
  gateRef.current={seq:gateRef.current.seq+1,target};latest.current.manualSeq=gateRef.current.seq;latest.current.manualTarget=target;
 }
 function resetVehicle(){if(simulation.current.vehicle.speed>.3)return;simulation.current={...simulation.current,vehicle:initialVehicle()};publish();}
 const updateScene=(s,c)=>applySceneUpdate(scene.current,s,c);
 // Scene + audio + simulation clock + keyboard lifecycle (mounted once).
 // v4.5.0 time attack & ghost lap: best lap stored per powertrain (engineKey) and driving track.
 const timeAttack=useTimeAttack({engineKey,trackId:effectiveTune.track||'flat'});
 const replay=useReplay({latest,simulation,replayRef,replayActiveRef,scene,setSnapshot,setHistory,setThrottle,setBrake,setPaused,releasePedals,engine,spec,selectedVehicle,engineKey,timeAttackRef:timeAttack.timeAttackRef});
 useLabRuntime({mount,scene,audio,latest,simulation,historyRef,publishAt,sampleAt,fallbackAngle,pressing,pedalRef,hapticsRef,setAngle,setError,setInspection,setFocus,setSnapshot,setHistory,setBrake,releasePedals,releaseThrottle,releaseBrake,advancePedal,pressAccelerator,releaseAccelerator,replayRef,onReplayRecord:replay.refreshReplayMeta,onTimeAttackSample:timeAttack.timeAttackTelemetry,onGraphics:setGraphicsStatus});
 useEffect(()=>{
  releasePedals();simulation.current=initialSimulation(engine);publish();historyRef.current=[];setHistory([]);sampleAt.current=0;setAngle(0);fallbackAngle.current=0;setFocus(1);setInspection(null);
  try{scene.current?.setEngine(engine);scene.current?.setTurbo(latest.current.turboType);updateScene(simulation.current,latest.current);}catch(e){console.error('Engine geometry setup',e);scene.current?.dispose();scene.current=null;setError('3D rendering unavailable. Engine telemetry is still functional.');}
  if(audio.current?.ctx)audio.current.setEngine(engine,1,selectedVehicle?.id||'');
 },[engine,releasePedals]);
 useEffect(()=>{simulation.current={...simulation.current,turbo:initialTurbo()};publish();scene.current?.setTurbo(turboType);scene.current?.update({turbo:simulation.current.turbo});},[turboType]);
 useEffect(()=>{scene.current?.update({running:!paused,speed,opacity,exploded,autoRotate,quality,heatMap,effects:fxMode,graphicsMode});if(paused||!sound||!audioActive({ignition:power.phase!=='off'||power.rpm>0,power,engine,vehicle}))audio.current?.setVolume(0);},[paused,speed,opacity,exploded,autoRotate,quality,heatMap,sound,power.combustion,power.motorKW,power.regenKW,power.phase,vehicle.regenKW,fxMode,graphicsMode]);
 // Mirror the effective graphics preset to storage through graphicsModel's guarded writer (no explicit-choice marker).
 useEffect(()=>{writeQuality(getStorage(),quality);},[quality]);
 function inspectPart(part,focusCamera=false){setInspection(part);if(part.cylinder){setFocus(part.cylinder);if(focusCamera)scene.current?.focusPiston(part.cylinder);}else if(focusCamera)scene.current?.focusComponent(part.part);}
 async function enableAudio(){if(audioStarting.current||latest.current.sound)return;audioStarting.current=true;try{await audio.current.start(engine,Math.max(1,simulation.current.power.rpm),0,selectedVehicle?.id||'');latest.current.sound=true;setSound(true);setAudioError('');}catch(e){setAudioError(e.message||'Unable to start audio.');}finally{audioStarting.current=false;}}
 async function toggleAudio(){if(audioStarting.current)return;if(sound){soundMuted.current=true;latest.current.sound=false;setSound(false);audio.current?.setVolume(0);return;}soundMuted.current=false;await enableAudio();}
 function repairBench(){simulation.current={...simulation.current,bench:initialBench(latest.current.tune.ambientC??25)};publish();setTune(v=>({...v,oilLevel:100,pumpEfficiency:1,thermostatMode:"auto",fanMode:"auto",cooling:1}));}
 function loadSetup(s){if(s?.vehicleId&&findVehicle(s.vehicleId)){selectVehicle(s.vehicleId);setTune({...defaultTune(),...(s.tune||{}),driveLayout:'auto'});setFaults(FAULT_DEFAULTS);return;}const e=ENGINES.find(e=>e.id===s?.id);if(!e)return;setId(e.id);setFaults(FAULT_DEFAULTS);setCustom(s.custom?customSpec(e,s.custom):null);setTune({...defaultTune(),...(s.tune||{})});const type=Object.hasOwn(TURBO_TYPES,s.type)?s.type:'none';setTurboType(type);setBoostLimit(Number.isFinite(s.limit)?Math.max(0,Math.min(TURBO_TYPES[type].max,s.limit)):1);}
 // v4.1.0: refuel to a full tank and clear fuel-used / economy statistics (fuel physics stays live).
 function refuel(){const s=simulation.current;simulation.current={...s,fuel:refuelFuel(s.fuel)};publish();}
 function resetMeter(){const s=simulation.current;simulation.current={...s,bench:{...s.bench,co2:0,peakHP:0,peakTorque:0},meter:emptyMeter()};publish();historyRef.current=[];setHistory([]);sampleAt.current=0;replay.replayReset();}
 // v3.7.0: ignition also starts engine audio unless the user has muted sound.
 function toggleIgnition(){releasePedals();const next=!ignition;setIgnition(next);setPaused(false);if(shouldStartAudioOnIgnition({ignition:next,sound,userMuted:soundMuted.current}))enableAudio();}
 function togglePause(){if(replayActiveRef.current)replay.replayStop();releasePedals();setPaused(v=>!v);}
 function step(){releasePedals();setPaused(true);if(scene.current&&!error)scene.current.step();else{fallbackAngle.current=(fallbackAngle.current+Math.PI/12)%CYCLE;setAngle(fallbackAngle.current);}}
 function resetBattery(){const s=simulation.current;simulation.current={...s,power:{...s.power,soc:engine.ev?90:65}};publish();}
 function selectTab(t){setTab(current=>current===t?'home':t);}
 const rpm=Math.round(power.rpm),states=cylinders(engine).map(c=>({...c,...cylinderState(angle,c,effectiveTune.valveTiming||0,camProfile(effectiveTune.camProfile))})),active=states.find(s=>s.number===focus)||states[0],crankDegrees=Math.floor(angle*180/Math.PI)%(engine.twoStroke?360:720);
 return {heatMap,setHeatMap,clutch,setClutch,clutchAssist,setClutchAssist,hPattern,selectGate,thermalView,setThermalView,drs,setDrs,
  batteryView,setBatteryView,fastCharge,setFastCharge,timeAttack:timeAttack.timeAttack,timeAttackArm:timeAttack.armTimeAttack,timeAttackReset:timeAttack.resetTimeAttack,timeAttackClearBest:timeAttack.clearTimeAttackBest,
  graphicsMode,setGraphicsMode,graphicsStatus,hapticsIntensity,setHapticsIntensity,testHaptics,pedalCalibration,setPedalCalibration,
  muffler,setMuffler,setMufflerPreset,setMufflerField,mufflerUserPresets,saveMufflerUserPreset,applyMufflerUserPreset,deleteMufflerUserPreset,replayMeta:replay.replayMeta,replayTime:replay.replayTime,replayPlaying:replay.replayPlaying,replayRate:replay.replayRate,setReplayRate:replay.setReplayRate,replayToggle:replay.replayToggle,replaySeek:replay.replaySeek,replayStop:replay.replayStop,replayReset:replay.replayReset,statsCard:replay.statsCard,fxMode,setFxMode,inspection,setInspection,inspectPart,id,setId,selectedVehicle,selectVehicle,custom,setCustom,engine,spec,faults,setFault,resetFaults,targetRPM,setTargetRPM,throttle,brake,selector,ignition,paused,speed,setSpeed,opacity,setOpacity,exploded,setExploded,autoRotate,setAutoRotate,quality,setQuality,resetQuality,angle,focus,setFocus,tab,setTab,sound,volume,setVolume,error,audioError,exhaustPreset,popIntensity,balance,setExhaustPreset,setPopIntensity,setBalance,exhaustRoom,exhaustBoost,setExhaustRoom,setExhaustBoost,exhaustCharacterId,mode,setMode,load,setLoad,turboType,setTurboType,boostLimit,setBoostLimit,tune:effectiveTune,setTune,tuning,setTuning,setTuningField,applyTuningPreset,tuningPreset,power,turbo,bench,output,meter,rates,vehicle,history,mount,scene,changeThrottle,releaseThrottle,pressAccelerator,dragAccelerator,releaseAccelerator,haptics:hapticsRef.current,hapticsOn,setHaptics,changeBrake,releaseBrake,changeSelector,shiftManual,resetVehicle,toggleAudio,repairBench,loadSetup,resetMeter,toggleIgnition,togglePause,step,resetBattery,selectTab,rpm,states,active,crankDegrees,fuel:snapshot.fuel,refuel,battery:snapshot.battery,customBuilds:builds.customBuilds,customEngine:builds.customEngine,loadCustomBuild:applyCustomBuild,saveCustomBuild:builds.saveBuild,renameCustomBuild:builds.renameBuild,duplicateCustomBuild:builds.duplicateBuild,deleteCustomBuild:builds.deleteBuild,antiLag,setAntiLag,awdView,setAwdView,setTrack,glow:snapshot.glow};
}
