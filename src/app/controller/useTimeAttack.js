// Module: app/controller/useTimeAttack — v4.5.0 time attack & ghost lap controller.
// Samples the live solver at the replay cadence (20 Hz), runs the pure time-attack state machine,
// stores the best lap/ghost per powertrain+track and publishes a throttled view for the HUD/panel.
import {useState,useRef,useEffect,useCallback} from 'react';
import {armTimeAttack,createTimeAttack,sampleTimeAttack,buildGhost,liveDelta,speedTrace,bestLapKey,REPLAY_STEP} from '../../core/sim/timeAttack.js';
import {readTimeAttackStore,writeBestLap,clearBestLap} from '../../ui/timeAttackPrefs.js';
import {getStorage} from '../../platform/storage.js';

const nowMs=()=>{try{return typeof performance!=='undefined'?performance.now():Date.now();}catch{return Date.now();}};
function buildView(st,best){
  const delta=st.status==='running'?liveDelta(st,best):null;
  return {status:st.status,track:st.track,lapLengthM:st.lapLengthM,elapsed:st.elapsed,progress:st.progress,kmh:st.speedKmh,
    splits:st.splits.slice(),sectorTimes:st.sectorTimes.slice(),sectorDeltas:st.sectorDeltas.slice(),sectorIndex:st.sectorIndex,
    result:st.result,lastEvent:st.lastEvent,delta,
    best:best?{lapTime:best.lapTime,splits:best.splits.slice(),sectorTimes:(best.sectorTimes||[]).slice()}:null,
    trace:speedTrace(st.samples),ghostTrace:best&&best.samples&&best.samples.length>1?speedTrace(best.samples):[]};
}
export function useTimeAttack({engineKey,trackId}){
  const keyRef=useRef(engineKey);keyRef.current=engineKey;const trackRef=useRef(trackId);trackRef.current=trackId;
  const stateRef=useRef(null),bestRef=useRef(null),lastPush=useRef(0),keyNow=useRef(''),lastT=useRef(-1);
  const [view,setView]=useState(()=>buildView(createTimeAttack(trackId),null));
  const viewRef=useRef(view);
  const push=useCallback((st,best,force=false)=>{lastPush.current=nowMs();const next=buildView(st,best);viewRef.current=next;setView(next);void force;},[]);
  const load=useCallback(()=>{
    const k=bestLapKey(keyRef.current,trackRef.current);keyNow.current=k;
    const best=readTimeAttackStore(getStorage()).laps[k]||null;bestRef.current=best;
    const st=createTimeAttack(trackRef.current);stateRef.current=st;lastT.current=-1;push(st,best,true);
  },[]);
  useEffect(()=>{load();},[engineKey,trackId,load]);
  // Stable telemetry sink called by the runtime clock (20 Hz replay cadence).
  const telemetry=useCallback((s,c)=>{
    const st=stateRef.current;if(!st||st.status==='idle'||st.status==='finished')return;
    const dist=Number(s?.vehicle?.distance)||0,t=Number(s?.meter?.seconds)||0,kmh=Math.abs(Number(s?.vehicle?.speed)||0)*3.6;
    // 20 Hz lap sampling (same cadence as the run replay); the armed→running start always goes through.
    if(st.status==='running'&&t-lastT.current<REPLAY_STEP-.002)return;
    const next=sampleTimeAttack(st,{t,distanceM:dist,speedKmh:kmh},bestRef.current);
    if(next===st)return;stateRef.current=next;lastT.current=t;
    const ev=next.lastEvent?.type;
    if(ev==='finished'){
      const ghost=buildGhost(next);
      if(next.result?.isNewBest&&ghost){const rec=writeBestLap(getStorage(),keyRef.current,trackRef.current,{...ghost});if(rec)bestRef.current=rec;}
      push(next,bestRef.current,true);return;
    }
    if(ev==='started'||ev==='sector'||ev==='aborted'||ev==='armed'){push(next,bestRef.current,true);return;}
    const now=nowMs();if(now-lastPush.current>=110){push(next,bestRef.current);}
  },[]);
  const arm=useCallback(()=>{
    const cur=stateRef.current;
    if(cur&&cur.status==='running')return;
    const st=armTimeAttack(trackRef.current);stateRef.current=st;lastT.current=-1;push(st,bestRef.current,true);
  },[]);
  const reset=useCallback(()=>{
    const st=createTimeAttack(trackRef.current);stateRef.current=st;lastT.current=-1;push(st,bestRef.current,true);
  },[]);
  const clearBest=useCallback(()=>{
    clearBestLap(getStorage(),keyRef.current,trackRef.current);bestRef.current=null;push(stateRef.current||createTimeAttack(trackRef.current),null,true);
  },[]);
  return {timeAttack:view,timeAttackRef:viewRef,timeAttackTelemetry:telemetry,armTimeAttack:arm,resetTimeAttack:reset,clearTimeAttackBest:clearBest,reloadTimeAttack:load};
}
