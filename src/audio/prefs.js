// 모듈: audio/prefs — 책임: 배기 튜닝·공간/부스트 설정 저장(키 소유). 의존: audio/model, platform/storage. 테스트: tests/v350-improvements.test.js, tests/v3110-exhaust-bugs.test.js
import {EXHAUST_PRESETS,EXHAUST_TUNING_DEFAULTS,exhaustTuning,EXHAUST_ROOMS,EXHAUST_SPACE_DEFAULTS,exhaustSpace,normalizeMuffler} from './model/index.js';
import {readJSON,writeJSON,safeGet,safeSet} from '../platform/storage.js';

export const EXHAUST_STORAGE_KEY='engine-lab-exhaust-tuning';
// Exhaust tuning preferences (v3.5.0): preset + pop & bang intensity + exhaust/mechanical balance.
export function readExhaustTuning(storage){
 const raw=readJSON(storage,EXHAUST_STORAGE_KEY,null);
 const preset=raw&&EXHAUST_PRESETS[raw.preset]?raw.preset:EXHAUST_TUNING_DEFAULTS.preset;
 const popIntensity=Number.isFinite(raw?.popIntensity)?Math.max(0,Math.min(1,raw.popIntensity)):EXHAUST_TUNING_DEFAULTS.popIntensity;
 const balance=Number.isFinite(raw?.balance)?Math.max(0,Math.min(1,raw.balance)):EXHAUST_TUNING_DEFAULTS.balance;
 return {preset,popIntensity,balance};
}
export function writeExhaustTuning(storage,value){
 try{const t=exhaustTuning(value||{});writeJSON(storage,EXHAUST_STORAGE_KEY,{preset:t.preset,popIntensity:t.popIntensity,balance:t.balance});}catch{}
}
// v3.11.0: exhaust room ambience (off/street/tunnel/dyno) + volume boost (1.0–2.0). Kept in its own
// key so the v3.5 tuning record stays byte-compatible.
export const EXHAUST_SPACE_STORAGE_KEY='engine-lab-exhaust-space';
export function readExhaustSpace(storage){
 const raw=readJSON(storage,EXHAUST_SPACE_STORAGE_KEY,null);
 const s=exhaustSpace({room:raw&&EXHAUST_ROOMS[raw.room]?raw.room:EXHAUST_SPACE_DEFAULTS.room,boost:Number.isFinite(raw?.boost)?raw.boost:EXHAUST_SPACE_DEFAULTS.boost});
 return {room:s.room,boost:s.boost};
}
export function writeExhaustSpace(storage,value){
 try{const s=exhaustSpace(value||{});writeJSON(storage,EXHAUST_SPACE_STORAGE_KEY,{room:s.room,boost:s.boost});}catch{}
}

// v4.3.0 anti-lag crackle toggle (turbo engines only): stored as 'on'/'off', default off.
export const ANTI_LAG_STORAGE_KEY='engine-lab-antilag';
export function readAntiLag(storage){return safeGet(storage,ANTI_LAG_STORAGE_KEY,'off')==='on';}
export function writeAntiLag(storage,on){const v=on===true||on==='on';safeSet(storage,ANTI_LAG_STORAGE_KEY,v?'on':'off');return v;}
// v4.5.0 muffler & 3-band EQ state (preset + eqLow/eqMid/eqHigh dB + resonance) in its own key.
export const MUFFLER_STORAGE_KEY='engine-lab-muffler';
export function readMufflerTuning(storage){
 const raw=readJSON(storage,MUFFLER_STORAGE_KEY,null);
 return normalizeMuffler(raw||{});
}
export function writeMufflerTuning(storage,value){
 const m=normalizeMuffler(value||{});
 try{writeJSON(storage,MUFFLER_STORAGE_KEY,m);}catch{}
 return m;
}
// User-saved muffler/EQ presets: bounded list of {name, preset, eqLow, eqMid, eqHigh, resonance}.
export const MUFFLER_USER_STORAGE_KEY='engine-lab-muffler-presets';
export const MAX_USER_MUFFLERS=8;
export function sanitizeUserMufflers(list){
 const out=[];
 if(!Array.isArray(list))return out;
 for(const item of list){
  if(!item||typeof item!=='object')continue;
  const name=String(item.name??'').trim().slice(0,28);if(!name)continue;
  if(out.some(x=>x.name.toLowerCase()===name.toLowerCase()))continue;
  const m=normalizeMuffler(item);
  out.push({name,...m});
  if(out.length>=MAX_USER_MUFFLERS)break;
 }
 return out;
}
export function readMufflerUserPresets(storage){return sanitizeUserMufflers(readJSON(storage,MUFFLER_USER_STORAGE_KEY,null)?.presets);}
export function writeMufflerUserPresets(storage,list){
 const presets=sanitizeUserMufflers(list);
 try{writeJSON(storage,MUFFLER_USER_STORAGE_KEY,{presets});}catch{}
 return presets;
}
