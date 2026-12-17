import {useState,useMemo,useRef,useEffect,useCallback} from 'react';
import {ENGINES,CYCLE,cylinders,cylinderState} from './engine.js';
import {getSpec,customSpec,emptyMeter} from './consumption.js';
import {EngineScene} from './scene.js';
import {EngineAudio} from './audio.js';
import {defaultTune,initialBench} from './bench.js';
import {initialTurbo,TURBO_TYPES} from './turbo.js';
import {initialSimulation,stepSimulation} from './simulation.js';
import {initialVehicle} from './vehicle.js';
import {addSample} from './monitor.js';

export function useEngineLab(){
 const [id,setId]=useState('single'),[custom,setCustom]=useState(null);
 const engine=useMemo(()=>{const e=ENGINES.find(e=>e.id===id)||ENGINES[0];return custom?.id===e.id?{...e,customSpec:custom}:e;},[id,custom]);
 const spec=getSpec(engine);
 const [targetRPM,setTargetRPM]=useState(9000),[throttle,setThrottle]=useState(0),[brake,setBrake]=useState(0),[selector,setSelector]=useState('D'),[ignition,setIgnition]=useState(false),[paused,setPaused]=useState(false);
 const [speed,setSpeed]=useState(1),[opacity,setOpacity]=useState(.19),[exploded,setExploded]=useState(false),[autoRotate,setAutoRotate]=useState(false),[quality,setQuality]=useState('high'),[angle,setAngle]=useState(0),[focus,setFocus]=useState(1),[tab,setTab]=useState('monitor');
 const [sound,setSound]=useState(false),[volume,setVolume]=useState(.55),[error,setError]=useState(''),[audioError,setAudioError]=useState('');
 const [mode,setMode]=useState('auto'),[load,setLoad]=useState(.2),[turboType,setTurboType]=useState('single'),[boostLimit,setBoostLimit]=useState(1),[tune,setTune]=useState(defaultTune);
 const [snapshot,setSnapshot]=useState(()=>initialSimulation(engine)),[history,setHistory]=useState([]);
 const {power,turbo,bench,output,meter,rates,vehicle}=snapshot;
 const mount=useRef(null),scene=useRef(null),audio=useRef(null),audioStarting=useRef(false),latest=useRef({}),simulation=useRef(snapshot),fallbackAngle=useRef(0),historyRef=useRef([]);
 const sampleAt=useRef(0),publishAt=useRef(0);
 latest.current={engine,ignition,paused,targetRPM,mode,load,sound,volume,speed,throttle,brake,selector,turboType,boostLimit,tune};
 const publish=()=>setSnapshot(simulation.current);
 const releaseThrottle=useCallback(()=>{latest.current.throttle=0;setThrottle(0);},[]);
 const releaseBrake=useCallback(()=>{latest.current.brake=0;setBrake(0);},[]);
 const releasePedals=useCallback(()=>{releaseThrottle();releaseBrake();},[releaseThrottle,releaseBrake]);
 function changeThrottle(v){const n=ignition&&!paused&&latest.current.brake<.02?Math.max(0,Math.min(1,v)):0;if(n>0&&latest.current.throttle===0&&navigator.vibrate){try{navigator.vibrate(10);}catch{}}latest.current.throttle=n;setThrottle(n);}
 function changeBrake(v){const n=paused?0:Math.max(0,Math.min(1,v));if(n>.02)releaseThrottle();latest.current.brake=n;setBrake(n);}
 function changeSelector(v){if(!['P','N','D'].includes(v)||v==='P'&&simulation.current.vehicle.speed>.3)return;releasePedals();latest.current.selector=v;setSelector(v);}
 function resetVehicle(){if(simulation.current.vehicle.speed>.3)return;simulation.current={...simulation.current,vehicle:initialVehicle()};publish();}
 function updateScene(s,c){scene.current?.update({rpm:s.power.rpm,combustion:s.power.combustion,power:s.power,turbo:s.turbo,systemState:{tune:c.tune,bench:s.bench,rpm:s.power.rpm}});}
 useEffect(()=>{
  try{scene.current=new EngineScene(mount.current,setAngle,setError);}catch(e){console.error(e);setError('3D rendering unavailable. Engine telemetry is still functional.');}
  audio.current=new EngineAudio();let last=performance.now();
  const timer=setInterval(()=>{
   const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;const c=latest.current;if(document.hidden||c.paused)return;
   const s=stepSimulation(simulation.current,c,dt);simulation.current=s;
   if(now-publishAt.current>=80){publishAt.current=now;setSnapshot(s);}
   if(now-sampleAt.current>=500){sampleAt.current=now;historyRef.current=addSample(historyRef.current,s.power,{...s.rates,hp:s.output.hp,boost:s.turbo.boost,torque:s.output.torque,coolant:s.bench.coolant,oilPressure:s.bench.oilPressure,speed:s.vehicle.speed*3.6,gear:c.selector==='D'?s.vehicle.gear:0},c.throttle,s.meter.seconds);setHistory(historyRef.current);}
   updateScene(s,c);
   if(!scene.current){fallbackAngle.current=(fallbackAngle.current+s.power.rpm/60*Math.PI*2*dt*c.speed)%CYCLE;setAngle(fallbackAngle.current);}
   audio.current?.update(Math.max(1,s.power.rpm),s.turbo.shaftRPM,s.turbo.boost);audio.current?.setVolume(c.sound&&s.power.combustion?c.volume:0);
  },50);
  function visibility(){last=performance.now();if(document.hidden){releasePedals();audio.current?.setVolume(0);}}
  function keyDown(e){if(e.repeat||e.target.closest?.('input,button,select,textarea,[contenteditable]'))return;const c=latest.current;if(e.code==='Space'||e.code==='ArrowUp'){e.preventDefault();if(c.ignition&&!c.paused&&c.brake<.02){c.throttle=1;setThrottle(1);}}else if(e.code==='ArrowDown'||e.code==='KeyB'){e.preventDefault();if(!c.paused){releaseThrottle();c.brake=1;setBrake(1);}}}
  function keyUp(e){if(['Space','ArrowUp'].includes(e.code))releaseThrottle();if(['ArrowDown','KeyB'].includes(e.code))releaseBrake();}
  document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',releasePedals);window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);
  return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',releasePedals);window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);scene.current?.dispose();scene.current=null;audio.current?.dispose();audio.current=null;};
 },[releasePedals,releaseThrottle,releaseBrake]);
 useEffect(()=>{
  releasePedals();simulation.current=initialSimulation(engine);publish();historyRef.current=[];setHistory([]);sampleAt.current=0;setAngle(0);fallbackAngle.current=0;setFocus(1);
  try{scene.current?.setEngine(engine);scene.current?.setTurbo(latest.current.turboType);updateScene(simulation.current,latest.current);}catch(e){console.error('Engine geometry setup',e);scene.current?.dispose();scene.current=null;setError('3D rendering unavailable. Engine telemetry is still functional.');}
  if(audio.current?.ctx)audio.current.setEngine(engine,1);
 },[engine,releasePedals]);
 useEffect(()=>{simulation.current={...simulation.current,turbo:initialTurbo()};publish();scene.current?.setTurbo(turboType);scene.current?.update({turbo:simulation.current.turbo});},[turboType]);
 useEffect(()=>{scene.current?.update({running:!paused,speed,opacity,exploded,autoRotate,quality});if(paused||!sound||!power.combustion)audio.current?.setVolume(0);},[paused,speed,opacity,exploded,autoRotate,quality,sound,power.combustion]);
 async function toggleAudio(){if(audioStarting.current)return;if(sound){setSound(false);audio.current?.setVolume(0);return;}audioStarting.current=true;try{await audio.current.start(engine,Math.max(1,simulation.current.power.rpm),0);setSound(true);setAudioError('');}catch(e){setAudioError(e.message||'Unable to start audio.');}finally{audioStarting.current=false;}}
 function repairBench(){simulation.current={...simulation.current,bench:initialBench()};publish();setTune(v=>({...v,oilLevel:100}));}
 function loadSetup(s){const e=ENGINES.find(e=>e.id===s?.id);if(!e)return;setId(e.id);setCustom(s.custom?customSpec(e,s.custom):null);setTune({...defaultTune(),...(s.tune||{})});const type=Object.hasOwn(TURBO_TYPES,s.type)?s.type:'none';setTurboType(type);setBoostLimit(Number.isFinite(s.limit)?Math.max(0,Math.min(TURBO_TYPES[type].max,s.limit)):1);}
 function resetMeter(){const s=simulation.current;simulation.current={...s,bench:{...s.bench,co2:0,peakHP:0,peakTorque:0},meter:emptyMeter()};publish();historyRef.current=[];setHistory([]);sampleAt.current=0;}
 function toggleIgnition(){releasePedals();setIgnition(v=>!v);setPaused(false);}
 function togglePause(){releasePedals();setPaused(v=>!v);}
 function step(){releasePedals();setPaused(true);if(scene.current&&!error)scene.current.step();else{fallbackAngle.current=(fallbackAngle.current+Math.PI/12)%CYCLE;setAngle(fallbackAngle.current);}}
 function resetBattery(){const s=simulation.current;simulation.current={...s,power:{...s.power,soc:65}};publish();}
 function selectTab(t){releasePedals();setTab(current=>current===t?'home':t);}
 const rpm=Math.round(power.rpm),states=cylinders(engine).map(c=>({...c,...cylinderState(angle,c)})),active=states.find(s=>s.number===focus)||states[0],crankDegrees=Math.floor(angle*180/Math.PI)%(engine.twoStroke?360:720);
 return {id,setId,custom,setCustom,engine,spec,targetRPM,setTargetRPM,throttle,brake,selector,ignition,paused,speed,setSpeed,opacity,setOpacity,exploded,setExploded,autoRotate,setAutoRotate,quality,setQuality,angle,focus,setFocus,tab,setTab,sound,volume,setVolume,error,audioError,mode,setMode,load,setLoad,turboType,setTurboType,boostLimit,setBoostLimit,tune,setTune,power,turbo,bench,output,meter,rates,vehicle,history,mount,scene,changeThrottle,releaseThrottle,changeBrake,releaseBrake,changeSelector,resetVehicle,toggleAudio,repairBench,loadSetup,resetMeter,toggleIgnition,togglePause,step,resetBattery,selectTab,rpm,states,active,crankDegrees};
}
