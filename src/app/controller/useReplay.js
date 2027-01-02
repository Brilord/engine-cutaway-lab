// Module: app/controller/useReplay — v4.2.0 run replay playback controller.
// Records during live runs (useLabRuntime), then play/pause/scrub re-drives gauges, monitor
// charts and the 3D scene from stored frames while the live solver is paused.
import {useState,useRef,useEffect,useCallback,useMemo} from 'react';
import {replayFrameAt,replayMonitorHistory,buildReplaySnapshot,replayDuration,statsCardModel,REPLAY} from '../../core/sim/replay.js';
import {lapSummary} from '../../core/sim/timeAttack.js';
import {applySceneUpdate} from './sceneUpdate.js';
import {getSpec,engineTitle} from '../../core/sim/consumption.js';
import {vehicleSpec} from '../../core/drivetrain/vehicle.js';

export function useReplay({latest,simulation,replayRef,replayActiveRef,scene,setSnapshot,setHistory,setThrottle,setBrake,setPaused,releasePedals,engine,spec,selectedVehicle,engineKey,timeAttackRef}){
 const [meta,setMeta]=useState({frames:0,duration:0,full:false});
 const [time,setTime]=useState(0);
 const [playing,setPlaying]=useState(false);
 const [rate,setRate]=useState(1);
 const timeRef=useRef(0),durRef=useRef(0),playingRef=useRef(false);
 playingRef.current=playing;durRef.current=meta.duration;
 const refreshMeta=useCallback(()=>{
  const r=replayRef.current;if(!r)return;
  setMeta({frames:r.frames.length,duration:replayDuration(r),full:!!r.full});
 },[]);
 const applyFrame=useCallback(t=>{
  const r=replayRef.current,frame=replayFrameAt(r,t);if(!frame)return;
  const eng=latest.current.engine,sp=getSpec(eng);
  const snap=buildReplaySnapshot(frame,{engine:eng,spec:sp,base:simulation.current});
  setSnapshot(snap);setThrottle(frame.throttle);setBrake(frame.brake);
  setHistory(replayMonitorHistory(r,frame.t));
  if(scene.current)applySceneUpdate(scene.current,snap,{...latest.current,throttle:frame.throttle,brake:frame.brake,selector:frame.selector||latest.current.selector,ignition:true,replayActive:true});
 },[latest,simulation,replayRef,scene,setSnapshot,setHistory,setThrottle,setBrake]);
 const restore=useCallback(()=>{
  setSnapshot(simulation.current);
  setThrottle(latest.current.ignition&&!latest.current.paused?latest.current.throttle||0:0);setBrake(latest.current.brake||0);
  if(scene.current)applySceneUpdate(scene.current,simulation.current,latest.current);
 },[latest,simulation,scene,setSnapshot,setThrottle,setBrake]);
 const enterReplay=useCallback(()=>{
  if(replayActiveRef)replayActiveRef.current=true;latest.current.replayActive=true;
  if(!latest.current.paused){latest.current.paused=true;setPaused(true);}
  releasePedals?.();
 },[]);
 const replayToggle=useCallback(()=>{
  const r=replayRef.current;if(!r||r.frames.length<2)return;
  if(playingRef.current){setPlaying(false);return;}
  enterReplay();
  if(timeRef.current>=replayDuration(r)-.02)timeRef.current=0;
  setTime(timeRef.current);applyFrame(timeRef.current);setPlaying(true);
 },[applyFrame,enterReplay]);
 const replaySeek=useCallback(t=>{
  const r=replayRef.current;if(!r||r.frames.length<2)return;
  enterReplay();
  const nt=Math.max(0,Math.min(replayDuration(r),Number(t)||0));
  timeRef.current=nt;setTime(nt);applyFrame(nt);
 },[applyFrame,enterReplay]);
 const replayStop=useCallback(()=>{
  setPlaying(false);if(replayActiveRef)replayActiveRef.current=false;latest.current.replayActive=false;
  timeRef.current=0;setTime(0);restore();
 },[restore]);
 const replayReset=useCallback(()=>{
  setPlaying(false);if(replayActiveRef)replayActiveRef.current=false;latest.current.replayActive=false;timeRef.current=0;setTime(0);
  const r=replayRef.current;if(r){r.frames=[];r.duration=0;r.full=false;}setMeta({frames:0,duration:0,full:false});
 },[]);
 // Fixed 50 ms playback frames; rate multiplies playback speed.
 useEffect(()=>{
  if(!playing)return undefined;
  let last=typeof performance!=='undefined'?performance.now():Date.now();
  const id=setInterval(()=>{
   const now=typeof performance!=='undefined'?performance.now():Date.now();
   const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
   const dur=replayDuration(replayRef.current);
   let nt=timeRef.current+dt*rate;
   if(nt>=dur){nt=dur;timeRef.current=nt;setTime(nt);applyFrame(nt);setPlaying(false);return;}
   timeRef.current=nt;setTime(nt);applyFrame(nt);
  },REPLAY.sampleSeconds*1000);
  return()=>clearInterval(id);
 },[playing,rate,applyFrame,replayRef]);
 // Stop playback and restore the live snapshot when the selected powertrain changes.
 useEffect(()=>{setPlaying(false);if(replayActiveRef)replayActiveRef.current=false;latest.current.replayActive=false;timeRef.current=0;setTime(0);setMeta({frames:0,duration:0,full:false});},[engineKey]);
 // v4.5.0: the finished time-attack lap (lap time, sector splits, new-best flag) rides on the stats card.
 const lap=timeAttackRef?.current?lapSummary(timeAttackRef.current):null;
 const lapKey=lap?`${lap.lapTime}|${lap.isNewBest}|${lap.track}`:'';
 const statsCard=useMemo(()=>statsCardModel({replay:replayRef.current,engine,spec,vehicleName:selectedVehicle?.name||engineTitle(engine),transmissionName:vehicleSpec(spec,!!engine?.hybrid).transmission?.label||'',lap}),[meta,engine,spec,selectedVehicle,lapKey]);
 return {replayMeta:meta,replayTime:time,replayPlaying:playing,replayRate:rate,setReplayRate:setRate,replayToggle,replaySeek,replayStop,replayReset,refreshReplayMeta:refreshMeta,statsCard};
}
