// v4.5.0 time attack & ghost lap (pure). A lap is measured on the existing driving tracks
// (flat / touge / circuit) from the travelled distance: three sectors (1/3, 2/3, finish),
// split times, a per-sector delta against the saved best lap and a 20 Hz ghost trace
// [elapsed s, distance m, speed km/h] for the live distance / speed / time comparison.
import {clamp} from '../math/physicsMath.js';

export const TIME_ATTACK=Object.freeze({
  sectorFractions:[1/3,2/3,1],
  lapLengths:{flat:1000,touge:2600,circuit:1900},
  defaultLapM:1000,
  maxGhostSamples:2400,
  startSpeedKmh:2.5,
  minLapS:1.5,
  tracePoints:36,
});
export const SECTOR_COUNT=TIME_ATTACK.sectorFractions.length;
// 20 Hz lap/ghost sampling step (seconds), same cadence as the run-replay recorder.
export const REPLAY_STEP=0.05;

export function lapLengthFor(track){return TIME_ATTACK.lapLengths[track]||TIME_ATTACK.defaultLapM;}
// Best laps are stored per powertrain and track: `<engineKey>|<track>`.
export function bestLapKey(engineKey,track){return `${engineKey||'engine'}|${track||'flat'}`;}

export function createTimeAttack(track='flat'){
  return {status:'idle',track,lapLengthM:lapLengthFor(track),startT:null,startDist:0,prevDist:null,prevT:null,
    elapsed:0,progress:0,speedKmh:0,sectorIndex:0,splits:[],sectorTimes:[],sectorDeltas:[],samples:[],result:null,lastEvent:null};
}
// Arm the timer: it starts automatically as soon as the car moves off (speed > startSpeedKmh).
export function armTimeAttack(track='flat'){return {...createTimeAttack(track),status:'armed'};}
export function abortTimeAttack(state){return createTimeAttack(state?.track||'flat');}

const sum=(a)=>a.reduce((s,x)=>s+x,0);
// Best-lap split durations (sector 1, 2, 3) from the cumulative splits of a saved lap.
export function bestSectorTimes(best){
  const sp=Array.isArray(best?.splits)?best.splits:[],out=[];
  for(let i=0;i<sp.length;i++)out.push(+(sp[i]-(i?sp[i-1]:0)).toFixed(3));
  return out;
}

// Advance the time attack with one telemetry sample {t (sim s), distanceM, speedKmh}.
// Returns a new state; `lastEvent` is 'started' | 'sector' | 'finished' | 'aborted' | null.
export function sampleTimeAttack(state,sample,best=null){
  if(!state||state.status==='idle'||state.status==='finished')return state;
  const t=Number(sample?.t),dist=Math.max(0,Number(sample?.distanceM)||0),kmh=Math.max(0,Number(sample?.speedKmh)||0);
  if(!Number.isFinite(t))return state;
  if(state.status==='armed'){
    if(kmh<TIME_ATTACK.startSpeedKmh)return state;
    return {...state,status:'running',startT:t,startDist:dist,prevDist:dist,prevT:t,speedKmh:+kmh.toFixed(1),elapsed:0,progress:0,
      samples:[[0,0,+kmh.toFixed(1)]],lastEvent:{type:'started'}};
  }
  const elapsed=Math.max(0,t-state.startT),travelled=dist-state.startDist,total=state.lapLengthM;
  if(travelled<-0.5)return {...armTimeAttack(state.track),lastEvent:{type:'aborted'}};
  const prevDist=state.prevDist??state.startDist,prevT=state.prevT??state.startT;
  const prevElapsed=Math.max(0,prevT-state.startT),span=Math.max(1e-6,dist-prevDist);
  const splits=[...state.splits],sectorTimes=[...state.sectorTimes],sectorDeltas=[...state.sectorDeltas];
  const bestDur=bestSectorTimes(best);
  let sectorIndex=state.sectorIndex,event=null,lapTime=null;
  for(let i=sectorIndex;i<TIME_ATTACK.sectorFractions.length;i++){
    const boundary=total*TIME_ATTACK.sectorFractions[i];
    if(travelled<boundary)break;
    const frac=clamp((boundary-(prevDist-state.startDist))/span,0,1);
    const crossElapsed=+(prevElapsed+frac*(elapsed-prevElapsed)).toFixed(3);
    const prevSplit=splits.length?splits[splits.length-1]:0;
    const dur=+(crossElapsed-prevSplit).toFixed(3);
    splits.push(crossElapsed);sectorTimes.push(dur);
    if(bestDur[i]!=null)sectorDeltas.push(+(dur-bestDur[i]).toFixed(3));
    sectorIndex=i+1;
    event={type:i===SECTOR_COUNT-1?'finished':'sector',sector:i+1,time:dur,split:crossElapsed,delta:bestDur[i]!=null?+(dur-bestDur[i]).toFixed(3):null};
    if(i===SECTOR_COUNT-1)lapTime=crossElapsed;
  }
  const samples=state.samples.concat([[+elapsed.toFixed(2),+Math.min(travelled,total).toFixed(2),+kmh.toFixed(1)]]);
  const base={...state,elapsed:+elapsed.toFixed(3),progress:+clamp(travelled/total,0,1).toFixed(4),speedKmh:+kmh.toFixed(1),prevDist:dist,prevT:t,
    sectorIndex,splits,sectorTimes,sectorDeltas,samples:samples.length>TIME_ATTACK.maxGhostSamples*2?samples.slice(-TIME_ATTACK.maxGhostSamples*2):samples,lastEvent:event};
  if(lapTime==null)return base;
  // Finished: settle the result against the previous best (if any).
  const prevBest=Number.isFinite(+(best?.lapTime))?+best.lapTime:null;
  const isNewBest=prevBest==null||lapTime<prevBest;
  const result={lapTime:+lapTime.toFixed(3),sectorTimes:sectorTimes.map(x=>+x.toFixed(3)),sectorDeltas:sectorDeltas.map(x=>+x.toFixed(3)),
    bestLapTime:isNewBest?+lapTime.toFixed(3):prevBest,previousBest:prevBest,isNewBest,deltaToBest:prevBest==null?null:+(lapTime-prevBest).toFixed(3)};
  return {...base,status:'finished',progress:1,elapsed:+lapTime.toFixed(3),result,lastEvent:{type:'finished',lapTime:result.lapTime,isNewBest,deltaToBest:result.deltaToBest}};
}

// Compact the finished lap into a storable ghost record (20 Hz trace → at most maxGhostSamples points).
export function buildGhost(state){
  if(!state||state.status!=='finished'||!state.result)return null;
  const src=state.samples||[],step=Math.max(1,Math.ceil(src.length/TIME_ATTACK.maxGhostSamples));
  const samples=src.filter((_,i)=>i%step===0||i===src.length-1).map(([t,d,v])=>[+t.toFixed(2),+d.toFixed(2),+v.toFixed(1)]);
  return {lapTime:+state.result.lapTime.toFixed(3),splits:state.splits.map(x=>+x.toFixed(3)),sectorTimes:state.result.sectorTimes.slice(),samples};
}

// Ghost position (distance + speed) at an elapsed lap time; linear interpolation between samples.
export function ghostAt(best,elapsed){
  const s=Array.isArray(best?.samples)?best.samples:[];if(s.length<1)return null;
  const t=Number(elapsed)||0;
  if(t<=s[0][0])return {distanceM:s[0][1],speedKmh:s[0][2]};
  if(t>=s[s.length-1][0])return s.length>1&&t>s[s.length-1][0]+0.5?null:{distanceM:s[s.length-1][1],speedKmh:s[s.length-1][2]};
  let lo=0,hi=s.length-1;
  while(lo<hi-1){const mid=(lo+hi)>>1;if(s[mid][0]<=t)lo=mid;else hi=mid;}
  const a=s[lo],b=s[hi],k=(t-a[0])/Math.max(1e-6,b[0]-a[0]);
  return {distanceM:+(a[1]+(b[1]-a[1])*k).toFixed(2),speedKmh:+(a[2]+(b[2]-a[2])*k).toFixed(1)};
}
// Elapsed time at which the ghost reached a given distance (m). Null before the ghost's first sample or past its end.
export function ghostTimeAtDistance(best,distanceM){
  const s=Array.isArray(best?.samples)?best.samples:[],d=Number(distanceM);
  if(s.length<1||!Number.isFinite(d))return null;
  if(d<=s[0][1])return s[0][0];
  if(d>s[s.length-1][1]+0.5)return null;
  for(let i=1;i<s.length;i++){
    const a=s[i-1],b=s[i];
    if(d<=b[1]){const k=clamp((d-a[1])/Math.max(1e-6,b[1]-a[1]),0,1);return +(a[0]+(b[0]-a[0])*k).toFixed(3);}
  }
  return s[s.length-1][0];
}
// Live comparison against the best-lap ghost: time delta at the current distance (negative = ahead),
// distance delta at the current elapsed time (positive = ahead of the ghost) and the speed difference.
export function liveDelta(state,best){
  if(!state||state.status!=='running'||!best)return null;
  const travelled=clamp(state.progress,0,1)*state.lapLengthM,elapsed=state.elapsed;
  const ghostTime=ghostTimeAtDistance(best,travelled),ghost=ghostAt(best,elapsed);
  const timeDelta=ghostTime==null?null:+(elapsed-ghostTime).toFixed(3);
  const distanceDelta=ghost?+(travelled-ghost.distanceM).toFixed(1):null;
  const speedDeltaKmh=ghost?+(state.speedKmh-ghost.speedKmh).toFixed(1):null;
  return {travelledM:+travelled.toFixed(1),elapsed,ghostTime,timeDelta,distanceDelta,speedDeltaKmh,
    ghostDistanceM:ghost?ghost.distanceM:null,ghostSpeedKmh:ghost?ghost.speedKmh:null,
    ghostProgress:ghost?+clamp(ghost.distanceM/state.lapLengthM,0,1).toFixed(4):null};
}
// Down-sampled speed traces for the mini ghost graph: current run vs ghost (distance 0..lapLength → km/h).
export function speedTrace(samples,count=TIME_ATTACK.tracePoints){
  const src=Array.isArray(samples)?samples:[];if(src.length<2)return [];
  const maxD=src[src.length-1][1]||1,out=[];
  for(let i=0;i<count;i++){
    const d=maxD*i/(count-1);let v=src[src.length-1][2];
    for(let j=1;j<src.length;j++){if(src[j][1]>=d){const a=src[j-1],b=src[j],k=clamp((d-a[1])/Math.max(1e-6,b[1]-a[1]),0,1);v=a[2]+(b[2]-a[2])*k;break;}}
    out.push(Math.max(0,v));
  }
  return out;
}
export const formatLapTime=(s)=>{const n=Number(s);if(!Number.isFinite(n)||n<=0)return '—';const m=Math.floor(n/60),r=n-m*60;return m>0?`${m}:${r.toFixed(2).padStart(5,'0')}`:r.toFixed(2)+' s';};
export const formatDelta=(d)=>{const n=Number(d);if(!Number.isFinite(n))return '—';return (n>0?'+':n<0?'−':'±')+Math.abs(n).toFixed(2)+' s';};
// Compact lap summary carried into the PNG stats card (null when no lap has been completed).
export function lapSummary(state){
  const r=state?.result;if(!r||!Number.isFinite(+r.lapTime))return null;
  return {lapTime:+r.lapTime,sectorTimes:(r.sectorTimes||[]).slice(),sectorDeltas:(r.sectorDeltas||[]).slice(),
    isNewBest:!!r.isNewBest,deltaToBest:r.deltaToBest??null,bestLapTime:r.bestLapTime??null,track:state.track||'flat',lapLengthM:state.lapLengthM||TIME_ATTACK.defaultLapM};
}
