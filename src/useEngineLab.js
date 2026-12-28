import {baselineInduction} from './core/data/engineOperatingProfiles.js';
import {useState,useMemo,useRef,useEffect,useCallback} from 'react';
import {ENGINES,CYCLE,cylinders,cylinderState} from './core/engine/engine.js';
import {getSpec,customSpec,emptyMeter} from './core/sim/consumption.js';
import {EngineScene} from './scene.js';
import {EngineAudio} from './audio.js';
import {audioActive,exhaustCharacter} from './audioModel.js';
import {defaultTune,initialBench} from './core/sim/bench.js';
import {initialTurbo,TURBO_TYPES} from './core/engine/turbo.js';
import {initialSimulation,stepSimulation} from './core/sim/simulation.js';
import {initialVehicle} from './core/drivetrain/vehicle.js';
import {findVehicle,vehicleEngine} from './core/data/vehicleProfiles.js';
import {addSample} from './core/sim/monitor.js';
import {startSimulationClock,bindDrivingKeys} from './runtime.js';
import {readExhaustTuning,writeExhaustTuning,readExhaustSpace,writeExhaustSpace,shouldStartAudioOnIgnition} from './uiPrefs.js';
import {FAULT_DEFAULTS,FAULT_KEYS,sanitizeFaults,misfireEffect,hasBoost} from './core/engine/faults.js';
import {readFxMode,writeFxMode} from './fxModel.js';
import {readQuality,writeQuality,resetQualityPreference} from './graphicsModel.js';

export function useEngineLab(){
 const [id,setEngineId]=useState('single'),[custom,setCustom]=useState(null),[vehicleId,setVehicleId]=useState('');
 const selectedVehicle=findVehicle(vehicleId);
 const engine=useMemo(()=>{if(selectedVehicle)return vehicleEngine(selectedVehicle);const e=ENGINES.find(e=>e.id===id)||ENGINES[0];return custom?.id===e.id?{...e,customSpec:custom}:e;},[id,custom,selectedVehicle]);
 const spec=getSpec(engine);
 const [targetRPM,setTargetRPM]=useState(9000),[throttle,setThrottle]=useState(0),[brake,setBrake]=useState(0),[selector,setSelector]=useState('D'),[ignition,setIgnition]=useState(false),[paused,setPaused]=useState(false);
 const [speed,setSpeed]=useState(1),[opacity,setOpacity]=useState(.19),[exploded,setExploded]=useState(false),[autoRotate,setAutoRotate]=useState(false),
 // v3.10.0: maximum graphics is the first-load default on every device. A choice the user makes in Workspace settings is stored explicitly and always respected; legacy cached defaults are upgraded once.
 [quality,setQualityState]=useState(()=>readQuality(typeof localStorage!=='undefined'?localStorage:null)),
 [angle,setAngle]=useState(0),[focus,setFocus]=useState(1),[tab,setTab]=useState('drive'),[heatMap,setHeatMap]=useState(false),[inspection,setInspection]=useState(null);
 const [sound,setSound]=useState(false),[volume,setVolume]=useState(.55),[error,setError]=useState(''),[audioError,setAudioError]=useState('');
 const [exhaust,setExhaust]=useState(()=>readExhaustTuning(typeof localStorage!=='undefined'?localStorage:null));
 const {preset:exhaustPreset,popIntensity,balance}=exhaust;
 // v3.11.0: exhaust room ambience + loudness boost (own storage key, defaults street / 100 %).
 const [exhaustSpace,setExhaustSpace]=useState(()=>readExhaustSpace(typeof localStorage!=='undefined'?localStorage:null));
 const {room:exhaustRoom,boost:exhaustBoost}=exhaustSpace;
 const setExhaustRoom=useCallback(v=>setExhaustSpace(s=>({...s,room:v})),[]);
 const setExhaustBoost=useCallback(v=>setExhaustSpace(s=>({...s,boost:v})),[]);
 const exhaustCharacterId=exhaustCharacter(engine,selectedVehicle?.id||'').id;
 useEffect(()=>{writeExhaustSpace(typeof localStorage!=='undefined'?localStorage:null,exhaustSpace);},[exhaustSpace]);
 // v3.9.0: combustion / smoke / afterfire visual level, default cinematic (enhanced).
 const [fxMode,setFxModeState]=useState(()=>readFxMode(typeof localStorage!=='undefined'?localStorage:null));
 const setFxMode=useCallback(v=>{setFxModeState(writeFxMode(typeof localStorage!=='undefined'?localStorage:null,v));},[]);
 const setQuality=useCallback(v=>{setQualityState(writeQuality(typeof localStorage!=='undefined'?localStorage:null,v,{explicit:true}));},[]);
 const resetQuality=useCallback(()=>{setQualityState(resetQualityPreference(typeof localStorage!=='undefined'?localStorage:null));},[]);
 const setExhaustPreset=v=>setExhaust(e=>({...e,preset:v}));
 const setPopIntensity=v=>setExhaust(e=>({...e,popIntensity:v}));
 const setBalance=v=>setExhaust(e=>({...e,balance:v}));
 useEffect(()=>{writeExhaustTuning(typeof localStorage!=='undefined'?localStorage:null,exhaust);},[exhaust]);
 const [mode,setMode]=useState('auto'),[load,setLoad]=useState(.2),[turboType,setTurboType]=useState('none'),[boostLimit,setBoostLimit]=useState(0),[tune,setTune]=useState(defaultTune);
 // v3.6 fault & diagnostics: intensities 0..100 (%), every fault defaults to 0 (healthy).
 const [faults,setFaults]=useState(FAULT_DEFAULTS);
 const setFault=useCallback((id,value)=>{if(!FAULT_KEYS.includes(id))return;const v=Number.isFinite(+value)?Math.max(0,Math.min(100,+value)):0;setFaults(f=>({...f,[id]:v}));},[]);
 const resetFaults=useCallback(()=>setFaults(FAULT_DEFAULTS),[]);
 const [snapshot,setSnapshot]=useState(()=>initialSimulation(engine)),[history,setHistory]=useState([]);
 const {power,turbo,bench,output,meter,rates,vehicle}=snapshot;
 const mount=useRef(null),scene=useRef(null),audio=useRef(null),audioStarting=useRef(false),soundMuted=useRef(false),latest=useRef({}),simulation=useRef(snapshot),fallbackAngle=useRef(0),historyRef=useRef([]);
 const sampleAt=useRef(0),publishAt=useRef(0);
 latest.current={engine,ignition,paused,targetRPM,mode,load,sound,volume,speed,throttle,brake,selector,turboType,boostLimit,tune,exhaustPreset,popIntensity,balance,vehicleId:selectedVehicle?.id||'',exhaustRoom,exhaustBoost,faults,fxMode};
 const publish=()=>setSnapshot(simulation.current);
 const releaseThrottle=useCallback(()=>{latest.current.throttle=0;setThrottle(0);},[]);
 const releaseBrake=useCallback(()=>{latest.current.brake=0;setBrake(0);},[]);
 const releasePedals=useCallback(()=>{releaseThrottle();releaseBrake();},[releaseThrottle,releaseBrake]);
 function setId(value){const e=ENGINES.find(x=>x.id===value);if(!e)return;releasePedals();setVehicleId('');setCustom(null);setTune(defaultTune());setFaults(FAULT_DEFAULTS);setIgnition(false);setPaused(false);setTargetRPM(getSpec(e).maxRPM);const i=baselineInduction(e);setTurboType(i.type);setBoostLimit(i.boost);setSelector(e.radial||e.id==='marine100'?'N':'D');setEngineId(value);}
 function selectVehicle(value){
  const p=findVehicle(value);releasePedals();setVehicleId(p?.id||'');setCustom(null);setTune({...defaultTune(),payloadKg:p?75:0});setFaults(FAULT_DEFAULTS);setIgnition(false);setPaused(false);setSelector(p?'D':engine.radial||engine.id==='marine100'?'N':'D');
  if(p){setEngineId(p.engineId);setTargetRPM(p.dimensions.maxRPM);setTurboType(p.induction);setBoostLimit(p.boost);}
  else{const e=ENGINES.find(x=>x.id===id)||ENGINES[0],i=baselineInduction(e);setTargetRPM(getSpec(e).maxRPM);setTurboType(i.type);setBoostLimit(i.boost);}
 }
 function changeThrottle(v){const n=ignition&&!paused&&latest.current.brake<.02?Math.max(0,Math.min(1,v)):0;if(n>0&&latest.current.throttle===0&&navigator.vibrate){try{navigator.vibrate(10);}catch{}}latest.current.throttle=n;setThrottle(n);}
 function changeBrake(v){const n=paused?0:Math.max(0,Math.min(1,v));if(n>.02)releaseThrottle();latest.current.brake=n;setBrake(n);}
 function changeSelector(v){const benchOnly=engine.radial||engine.id==='marine100';if(!['P','R','N','D','M'].includes(v))return;if(benchOnly&&v!=='N')return;const speed=simulation.current.vehicle.speed;if(v==='P'&&Math.abs(speed)>.3)return;if(v==='R'&&speed>.3)return;if((v==='D'||v==='M')&&speed<-.3)return;releasePedals();latest.current.selector=v;simulation.current={...simulation.current,vehicle:{...simulation.current.vehicle,shiftRequest:0}};setSelector(v);}
 // Manual mode: queue a shift request that the next simulation step consumes (over-rev downshifts are refused in planTransmission).
 function shiftManual(dir){if(latest.current.selector!=='M')return;const d=dir>0?1:-1;const vehicle=simulation.current.vehicle;simulation.current={...simulation.current,vehicle:{...vehicle,shiftRequest:Math.max(-2,Math.min(2,(vehicle.shiftRequest||0)+d))}};if(navigator.vibrate){try{navigator.vibrate(8);}catch{}}publish();}
 function resetVehicle(){if(simulation.current.vehicle.speed>.3)return;simulation.current={...simulation.current,vehicle:initialVehicle()};publish();}
 function updateScene(s,c){const f=sanitizeFaults(c.faults);const vibration=s.power.combustion&&f.misfire>0?misfireEffect(f.misfire,s.meter.seconds,true).vibration:0;scene.current?.update({rpm:s.power.rpm,combustion:s.power.combustion,power:s.power,turbo:s.turbo,vibration,throttle:c.throttle,boostLimit:c.boostLimit,exhaust:{preset:c.exhaustPreset,popIntensity:c.popIntensity},faults:f,rates:s.rates,effects:c.fxMode,systemState:{tune:c.tune,bench:s.bench,rpm:s.power.rpm,spec:getSpec(c.engine),throttle:c.throttle}});}
 useEffect(()=>{
  try{scene.current=new EngineScene(mount.current,setAngle,setError,part=>{setInspection(part);if(part.cylinder)setFocus(part.cylinder);});}catch(e){console.error(e);setError('3D rendering unavailable. Engine telemetry is still functional.');}
  audio.current=new EngineAudio();
  const stopClock=startSimulationClock({
   getConfig:()=>latest.current,getState:()=>simulation.current,setState:s=>{simulation.current=s;},step:stepSimulation,
   onSuspend:()=>{releasePedals();audio.current?.setVolume(0);},
   onTick:(s,c,dt,now)=>{
    if(now-publishAt.current>=80){publishAt.current=now;setSnapshot(s);}
    if(now-sampleAt.current>=500){sampleAt.current=now;historyRef.current=addSample(historyRef.current,s.power,{...s.rates,hp:s.output.hp,boost:s.turbo.boost,torque:s.output.torque,coolant:s.bench.coolant,blockTemp:s.bench.thermal?.blockTemp,radiatorOutlet:s.bench.thermal?.radiatorOutlet,heatKW:s.bench.thermal?.heatKW,rejectedKW:s.bench.thermal?.rejectedKW,pumpLpm:s.bench.thermal?.pumpLpm,fan:s.bench.thermal?.fan,oilPressure:s.bench.oilPressure,speed:s.vehicle.speed*3.6,gear:c.selector==='D'||c.selector==='M'||c.selector==='R'?s.vehicle.gear:0,wheelKW:s.vehicle.wheelKW,regenKW:s.vehicle.regenKW,slip:s.vehicle.slip,pressure:s.bench.pressure,bsfc:s.bench.bsfc,bmep:s.bench.bmep},c.throttle,s.meter.seconds);setHistory(historyRef.current);}
    updateScene(s,c);
    if(!scene.current){fallbackAngle.current=(fallbackAngle.current+s.power.rpm/60*Math.PI*2*dt*c.speed)%CYCLE;setAngle(fallbackAngle.current);}
    const psAudio=!!spec.vehicleProfile?.powerSplit;
    const audioMotorKW=psAudio?(s.vehicle.motorAssistKW+(s.vehicle.regenKW||0)):s.power.motorKW;
    const audioMotorRPM=psAudio?Math.max(0,s.vehicle.shaftRPM||(s.vehicle.wheelRPM||0)*8):Math.max(0,s.power.motorRPM||0);
    audio.current?.update({rpm:Math.max(1,s.power.rpm),throttle:c.throttle,load:(s.power.rpm>spec.idleRPM+400&&c.throttle<.02&&!s.power.combustion)?0:s.power.combustion?Math.max(c.throttle,Math.min(1,(s.rates?.manifoldBar??1)-.35)*.55):c.throttle,manifoldBar:s.rates.manifoldBar,combustion:s.power.combustion,fuelCut:s.power.fuelCut,knock:s.bench.knock,boost:s.turbo.boost,turboShaftRPM:s.turbo.shaftRPM,motorKW:audioMotorKW,motorRPM:audioMotorRPM,regenKW:s.vehicle.regenKW,exhaustPreset:c.exhaustPreset,popIntensity:c.popIntensity,balance:c.balance,room:c.exhaustRoom,volumeBoost:c.exhaustBoost,vehicleId:c.vehicleId,misfire:(c.faults?.misfire||0)/100,boostLeak:hasBoost(c.turboType)?(c.faults?.boostLeak||0)/100:0});
    // v3.11 fix: never collapse the master volume on lift-off. The exhaust model already shapes
    // idle/overrun/load levels; the old 0.30 floor cut ~10 dB the instant the pedal was released.
    const electricFactor=Math.min(1,Math.max(s.power.motorKW||0,s.vehicle.regenKW||0,s.vehicle.motorAssistKW||0)/25);
    const drivePresence=Math.max(c.throttle,electricFactor,s.power.combustion?0.55:0);
    const volumeFactor=.78+.22*Math.sqrt(Math.max(0,Math.min(1,drivePresence)));
    audio.current?.setVolume(c.sound&&audioActive({ignition:c.ignition,power:s.power,engine:c.engine,vehicle:s.vehicle})?c.volume*volumeFactor:0);
   }
  });
  const stopKeys=bindDrivingKeys({getConfig:()=>latest.current,accelerate:v=>{latest.current.throttle=v;setThrottle(v);},brake:v=>{releaseThrottle();latest.current.brake=v;setBrake(v);},releaseThrottle,releaseBrake,releaseAll:releasePedals});
  return()=>{stopClock();stopKeys();scene.current?.dispose();scene.current=null;audio.current?.dispose();audio.current=null;};
 },[releasePedals,releaseThrottle,releaseBrake]);
 useEffect(()=>{
  releasePedals();simulation.current=initialSimulation(engine);publish();historyRef.current=[];setHistory([]);sampleAt.current=0;setAngle(0);fallbackAngle.current=0;setFocus(1);setInspection(null);
  try{scene.current?.setEngine(engine);scene.current?.setTurbo(latest.current.turboType);updateScene(simulation.current,latest.current);}catch(e){console.error('Engine geometry setup',e);scene.current?.dispose();scene.current=null;setError('3D rendering unavailable. Engine telemetry is still functional.');}
  if(audio.current?.ctx)audio.current.setEngine(engine,1,selectedVehicle?.id||'');
 },[engine,releasePedals]);
 useEffect(()=>{simulation.current={...simulation.current,turbo:initialTurbo()};publish();scene.current?.setTurbo(turboType);scene.current?.update({turbo:simulation.current.turbo});},[turboType]);
 useEffect(()=>{scene.current?.update({running:!paused,speed,opacity,exploded,autoRotate,quality,heatMap,effects:fxMode});if(paused||!sound||!audioActive({ignition:power.phase!=='off'||power.rpm>0,power,engine,vehicle}))audio.current?.setVolume(0);},[paused,speed,opacity,exploded,autoRotate,quality,heatMap,sound,power.combustion,power.motorKW,power.regenKW,power.phase,vehicle.regenKW,fxMode]);
 // Mirror the effective graphics preset to storage through graphicsModel's guarded writer (no explicit-choice marker).
 useEffect(()=>{writeQuality(typeof localStorage!=='undefined'?localStorage:null,quality);},[quality]);
 function inspectPart(part,focusCamera=false){setInspection(part);if(part.cylinder){setFocus(part.cylinder);if(focusCamera)scene.current?.focusPiston(part.cylinder);}else if(focusCamera)scene.current?.focusComponent(part.part);}
 async function enableAudio(){if(audioStarting.current||latest.current.sound)return;audioStarting.current=true;try{await audio.current.start(engine,Math.max(1,simulation.current.power.rpm),0,selectedVehicle?.id||'');latest.current.sound=true;setSound(true);setAudioError('');}catch(e){setAudioError(e.message||'Unable to start audio.');}finally{audioStarting.current=false;}}
 async function toggleAudio(){if(audioStarting.current)return;if(sound){soundMuted.current=true;latest.current.sound=false;setSound(false);audio.current?.setVolume(0);return;}soundMuted.current=false;await enableAudio();}
 function repairBench(){simulation.current={...simulation.current,bench:initialBench(latest.current.tune.ambientC??25)};publish();setTune(v=>({...v,oilLevel:100,pumpEfficiency:1,thermostatMode:"auto",fanMode:"auto",cooling:1}));}
 function loadSetup(s){if(s?.vehicleId&&findVehicle(s.vehicleId)){selectVehicle(s.vehicleId);setTune({...defaultTune(),...(s.tune||{}),driveLayout:'auto'});setFaults(FAULT_DEFAULTS);return;}const e=ENGINES.find(e=>e.id===s?.id);if(!e)return;setId(e.id);setFaults(FAULT_DEFAULTS);setCustom(s.custom?customSpec(e,s.custom):null);setTune({...defaultTune(),...(s.tune||{})});const type=Object.hasOwn(TURBO_TYPES,s.type)?s.type:'none';setTurboType(type);setBoostLimit(Number.isFinite(s.limit)?Math.max(0,Math.min(TURBO_TYPES[type].max,s.limit)):1);}
 function resetMeter(){const s=simulation.current;simulation.current={...s,bench:{...s.bench,co2:0,peakHP:0,peakTorque:0},meter:emptyMeter()};publish();historyRef.current=[];setHistory([]);sampleAt.current=0;}
 // v3.7.0: ignition also starts engine audio unless the user has muted sound.
 function toggleIgnition(){releasePedals();const next=!ignition;setIgnition(next);setPaused(false);if(shouldStartAudioOnIgnition({ignition:next,sound,userMuted:soundMuted.current}))enableAudio();}
 function togglePause(){releasePedals();setPaused(v=>!v);}
 function step(){releasePedals();setPaused(true);if(scene.current&&!error)scene.current.step();else{fallbackAngle.current=(fallbackAngle.current+Math.PI/12)%CYCLE;setAngle(fallbackAngle.current);}}
 function resetBattery(){const s=simulation.current;simulation.current={...s,power:{...s.power,soc:65}};publish();}
 function selectTab(t){setTab(current=>current===t?'home':t);}
 const rpm=Math.round(power.rpm),states=cylinders(engine).map(c=>({...c,...cylinderState(angle,c,tune.valveTiming||0)})),active=states.find(s=>s.number===focus)||states[0],crankDegrees=Math.floor(angle*180/Math.PI)%(engine.twoStroke?360:720);
 return {heatMap,setHeatMap,fxMode,setFxMode,inspection,setInspection,inspectPart,id,setId,selectedVehicle,selectVehicle,custom,setCustom,engine,spec,faults,setFault,resetFaults,targetRPM,setTargetRPM,throttle,brake,selector,ignition,paused,speed,setSpeed,opacity,setOpacity,exploded,setExploded,autoRotate,setAutoRotate,quality,setQuality,resetQuality,angle,focus,setFocus,tab,setTab,sound,volume,setVolume,error,audioError,exhaustPreset,popIntensity,balance,setExhaustPreset,setPopIntensity,setBalance,exhaustRoom,exhaustBoost,setExhaustRoom,setExhaustBoost,exhaustCharacterId,mode,setMode,load,setLoad,turboType,setTurboType,boostLimit,setBoostLimit,tune,setTune,power,turbo,bench,output,meter,rates,vehicle,history,mount,scene,changeThrottle,releaseThrottle,changeBrake,releaseBrake,changeSelector,shiftManual,resetVehicle,toggleAudio,repairBench,loadSetup,resetMeter,toggleIgnition,togglePause,step,resetBattery,selectTab,rpm,states,active,crankDegrees};
}
