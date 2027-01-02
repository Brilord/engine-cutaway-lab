// 모듈: ui/timeAttackPrefs — 책임: 트랙·파워트레인별 베스트 랩/고스트 기록 저장(키 소유). 의존: platform/storage. 테스트: tests/v4500-*
import {readJSON,writeJSON} from '../platform/storage.js';
import {TIME_ATTACK,SECTOR_COUNT,bestLapKey} from '../core/sim/timeAttack.js';

export const TIME_ATTACK_STORAGE_KEY='engine-lab-time-attack';
// Keep the store bounded: at most 24 powertrain/track records (least recently set is dropped).
export const MAX_BEST_LAPS=24;

const num=(v,min,max)=>{const n=Number(v);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):null;};
// Validate one stored ghost record: lap time, 3 cumulative splits and a bounded [t,d,v] sample trace.
export function sanitizeLapRecord(raw){
  if(!raw||typeof raw!=='object')return null;
  const rawLap=Number(raw.lapTime);if(!Number.isFinite(rawLap)||rawLap<.5)return null;const lapTime=Math.min(3600,rawLap);
  const splits=Array.isArray(raw.splits)?raw.splits.slice(0,SECTOR_COUNT).map(x=>num(x,0,3600)):[];
  const cleanSplits=splits.length===SECTOR_COUNT&&splits.every(x=>x!=null&&x>=0)?splits:[];
  const sectorTimes=cleanSplits.map((s,i)=>+(s-(i?splits[i-1]:0)).toFixed(3));
  const samples=[];
  if(Array.isArray(raw.samples)){
    for(const p of raw.samples.slice(0,TIME_ATTACK.maxGhostSamples)){
      if(!Array.isArray(p)||p.length<3)continue;
      const t=Number(p[0]),d=Number(p[1]),v=Number(p[2]);
      if(!Number.isFinite(t)||!Number.isFinite(d)||!Number.isFinite(v)||t<0||t>3600||d<0||d>100000||v<0||v>600)continue;
      samples.push([+t.toFixed(2),+d.toFixed(2),+v.toFixed(1)]);
    }
  }
  const at=num(raw.at,0,Number.MAX_SAFE_INTEGER)||0;
  return {lapTime:+lapTime.toFixed(3),splits:cleanSplits,sectorTimes,samples,at:Math.round(at)};
}
export function readTimeAttackStore(storage){
  const raw=readJSON(storage,TIME_ATTACK_STORAGE_KEY,null);
  const laps={};
  if(raw&&typeof raw==='object'&&raw.laps&&typeof raw.laps==='object'){
    for(const [k,v] of Object.entries(raw.laps)){const rec=sanitizeLapRecord(v);if(rec)laps[k]=rec;}
  }
  return {laps};
}
export function bestLapFor(storage,engineKey,track){return readTimeAttackStore(storage).laps[bestLapKey(engineKey,track)]||null;}
// Store a new best lap for one powertrain/track. Returns the updated record (or the record written).
export function writeBestLap(storage,engineKey,track,record){
  const rec=sanitizeLapRecord({...record,at:record?.at??Date.now()});if(!rec)return null;
  const store=readTimeAttackStore(storage),key=bestLapKey(engineKey,track);
  const prev=store.laps[key];
  if(prev&&prev.lapTime<=rec.lapTime)return prev; // never overwrite a faster lap
  store.laps[key]=rec;
  const entries=Object.entries(store.laps);
  if(entries.length>MAX_BEST_LAPS){entries.sort((a,b)=>(a[1].at||0)-(b[1].at||0));for(const [k] of entries.slice(0,entries.length-MAX_BEST_LAPS))delete store.laps[k];}
  try{writeJSON(storage,TIME_ATTACK_STORAGE_KEY,{laps:store.laps});}catch{}
  return rec;
}
export function clearBestLap(storage,engineKey,track){
  const store=readTimeAttackStore(storage);delete store.laps[bestLapKey(engineKey,track)];
  try{writeJSON(storage,TIME_ATTACK_STORAGE_KEY,{laps:store.laps});}catch{}
  return store;
}
