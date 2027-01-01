import React,{useEffect,useMemo,useRef,useState} from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {dragVehicles,runDragBattle,defaultDragKeys,sampleAt,DRAG_DISTANCE} from '../../core/analysis/drag.js';

const fmt=(v,d=2)=>Number.isFinite(v)?v.toFixed(d):'—';
const sign=(v,d=2)=>Number.isFinite(v)?(v>=0?'+':'')+v.toFixed(d):'—';
const ZERO={distance:0,kmh:0};

function Lane({side,name,frame,winner,t}){
 const progress=Math.max(0,Math.min(100,frame.distance/DRAG_DISTANCE*100));
 return <div className={'dragLane lane'+side.toUpperCase()+(winner?' winner':'')} data-lane={side}>
  <div className="dragLaneHead"><span>{t(side==='a'?'drag.laneA':'drag.laneB')}</span><b>{name}</b>{winner&&<i aria-label="winner">🏆</i>}</div>
  <div className="dragTrack" aria-hidden="true"><i style={{width:progress.toFixed(1)+'%'}}/><em style={{left:progress.toFixed(1)+'%'}}/></div>
  <div className="dragLaneStats">
   <span><b data-testid={'drag-speed-'+side}>{Math.round(frame.kmh)}</b> km/h</span>
   <span><b data-testid={'drag-dist-'+side}>{frame.distance.toFixed(1)}</b> m</span>
   <span>{t('drag.progress',{p:Math.round(progress)})}</span>
  </div>
 </div>;
}

// Drag race battle tab inside the Compare dialog (v3.6.0). Results are solved
// by the live physics solver in drag.js; this component only runs the
// countdown and lane playback along the precomputed time series.
export function DragRacePanel({lab,session}){
 const {t}=useUi();
 const vehicles=useMemo(()=>dragVehicles(),[]);
 const [aKey,setAKey]=useState('vehicle:mustang-gt'),[bKey,setBKey]=useState('vehicle:gt3-992');
 const [battle,setBattle]=useState(null),[busy,setBusy]=useState(false);
 const [phase,setPhase]=useState('idle'),[count,setCount]=useState(3);
 const [frame,setFrame]=useState({a:ZERO,b:ZERO});
 const raf=useRef(0),timers=useRef([]);
 const stopTimers=()=>{cancelAnimationFrame(raf.current);raf.current=0;for(const id of timers.current)clearTimeout(id);timers.current=[];};
 useEffect(()=>{const cur=lab.selectedVehicle?'vehicle:'+lab.selectedVehicle.id:'';const d=defaultDragKeys(cur);setAKey(d.a);setBKey(d.b);},[session]);
 useEffect(()=>()=>stopTimers(),[]);
 useEffect(()=>{
  if(!aKey||!bKey)return;
  stopTimers();setBusy(true);setPhase('idle');setBattle(null);setFrame({a:ZERO,b:ZERO});
  const id=setTimeout(()=>{
   try{setBattle(runDragBattle(aKey,bKey,{payloadKg:75}));}
   catch(e){console.error(e);setBattle(null);}
   setBusy(false);
  },0);
  return()=>clearTimeout(id);
 },[aKey,bKey,session]);
 const swap=()=>{setAKey(bKey);setBKey(aKey);};
 const start=()=>{
  if(!battle?.valid)return;
  stopTimers();setPhase('countdown');setCount(3);setFrame({a:ZERO,b:ZERO});
  timers.current.push(setTimeout(()=>setCount(2),700),setTimeout(()=>setCount(1),1400),setTimeout(()=>setCount(0),2100),setTimeout(()=>{
   setPhase('racing');
   const t0=performance.now(),duration=battle.duration;
   const tick=now=>{
    const elapsed=(now-t0)/1000;
    if(elapsed>=duration){setFrame({a:sampleAt(battle.a,duration),b:sampleAt(battle.b,duration)});setPhase('finished');raf.current=0;return;}
    setFrame({a:sampleAt(battle.a,elapsed),b:sampleAt(battle.b,elapsed)});
    raf.current=requestAnimationFrame(tick);
   };
   raf.current=requestAnimationFrame(tick);
  },2600));
 };
 const a=battle?.valid?battle.a:null,b=battle?.valid?battle.b:null;
 const rows=a&&b?[
  {id:'0to100',label:t('drag.metric.0to100'),a:`${fmt(a.zeroTo100,2)} s`,b:`${fmt(b.zeroTo100,2)} s`,d:sign(b.zeroTo100-a.zeroTo100,2)+' s'},
  {id:'0to60',label:t('drag.metric.0to60'),a:`${fmt(a.zeroTo60mph,2)} s`,b:`${fmt(b.zeroTo60mph,2)} s`,d:sign(b.zeroTo60mph-a.zeroTo60mph,2)+' s'},
  {id:'quarter',label:t('drag.metric.quarter'),a:`${fmt(a.quarterSeconds,2)} s`,b:`${fmt(b.quarterSeconds,2)} s`,d:sign(b.quarterSeconds-a.quarterSeconds,2)+' s'},
  {id:'trap',label:t('drag.metric.trap'),a:`${fmt(a.trapKmh,1)} km/h`,b:`${fmt(b.trapKmh,1)} km/h`,d:sign(b.trapKmh-a.trapKmh,1)+' km/h'},
 ]:[];
 const winnerSide=phase==='finished'?battle?.winner:null;
 return <div className="dragPanel">
  <div className="dragPickers">
   <label className="label compareSelect">{t('drag.a')}<select aria-label={t('drag.a')} value={aKey} onChange={e=>setAKey(e.target.value)}>{vehicles.map(v=><option key={v.key} value={v.key}>{v.name}</option>)}</select></label>
   <button type="button" className="compareSwap" onClick={swap} aria-label={t('drag.swap')} title={t('drag.swap')}>⇄</button>
   <label className="label compareSelect">{t('drag.b')}<select aria-label={t('drag.b')} value={bKey} onChange={e=>setBKey(e.target.value)}>{vehicles.map(v=><option key={v.key} value={v.key}>{v.name}</option>)}</select></label>
  </div>
  <p className="consoleNote">{t('drag.notice')}</p>
  {busy&&<p className="consoleNote" role="status">{t('drag.calculating')}</p>}
  {a&&b&&<>
   <div className="dragLanes" data-phase={phase}>
    <Lane side="a" name={a.name} frame={frame.a} winner={winnerSide==='a'} t={t}/>
    <Lane side="b" name={b.name} frame={frame.b} winner={winnerSide==='b'} t={t}/>
    {phase==='countdown'&&<div className="dragCountdown" role="status" aria-live="assertive">{count>0?count:'GO!'}</div>}
   </div>
   <div className="dragActions">
    <button type="button" className="wide dragStart" onClick={start} disabled={phase==='countdown'||phase==='racing'}>{phase==='finished'?t('drag.restart'):t('drag.start')}</button>
    {phase==='idle'&&<p className="consoleNote">{t('drag.readyTitle')}</p>}
   </div>
   {phase==='finished'&&<div className="dragResult" role="status" aria-live="polite">
    <div className="dragWinner" data-testid="drag-winner">{battle.winner?t('drag.winner',{name:battle.result.name}):t('drag.tie')}</div>
    <div className="dragDeltas">
     <span>{t('drag.deltaTime')} <b data-testid="drag-delta-time">{t('drag.deltaTimeValue',{s:battle.absDeltaSeconds.toFixed(2)})}</b></span>
     <span>{t('drag.deltaTrap')} <b data-testid="drag-delta-trap">{t('drag.deltaTrapValue',{v:Math.abs(battle.deltaTrapKmh).toFixed(1)})}</b></span>
     <span>{t('drag.deltaZeroTo100')} <b data-testid="drag-delta-100">{t('drag.deltaTimeValue',{s:Math.abs(battle.deltaZeroTo100).toFixed(2)})}</b></span>
    </div>
   </div>}
   <table className="compareTable dragTable"><thead><tr><th scope="col">{t('drag.metric')}</th><th scope="col">A</th><th scope="col">B</th><th scope="col">{t('drag.metric.delta')}</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.id} data-row={r.id}><th scope="row">{r.label}</th><td>{r.a}</td><td>{r.b}</td><td>{r.d}</td></tr>)}</tbody></table>
  </>}
  <p className="consoleNote">{t('drag.note')}</p>
 </div>;
}
