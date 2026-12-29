// 모듈: ui/tuningPrefs — 책임: Tuning Workshop 설정(boost/cam/ignition)을 엔진별로 저장. 의존: core/engine/tuning, platform/storage. 테스트: tests/v3160-tuning-workshop.test.js
import {normalizeTuning,TUNING_DEFAULTS} from '../core/engine/tuning.js';
import {readJSON,writeJSON} from '../platform/storage.js';

// v3.16.0: one browser-storage record holds a small per-engine map so tuning a turbo car
// does not leak race cams / extra boost into a naturally aspirated or hybrid powertrain.
export const TUNING_STORAGE_KEY='engine-lab-tuning';
export const TUNING_STORE_VERSION=1;

export function sanitizeEngineKey(key){
 const k=typeof key==='string'?key.trim().slice(0,80):'';
 return k||'default';
}
export function emptyTuningStore(){return {version:TUNING_STORE_VERSION,engines:{}};}
export function readTuningStore(storage){
 const raw=readJSON(storage,TUNING_STORAGE_KEY,null),engines={};
 if(raw&&typeof raw==='object'&&raw.engines&&typeof raw.engines==='object'){
  for(const [key,value] of Object.entries(raw.engines)){
   if(value&&typeof value==='object')engines[sanitizeEngineKey(key)]=normalizeTuning(value);
  }
 }
 return {version:TUNING_STORE_VERSION,engines};
}
export function tuningForEngine(store,key){
 const k=sanitizeEngineKey(key);
 const saved=store&&store.engines?store.engines[k]:null;
 return saved?normalizeTuning(saved):normalizeTuning(TUNING_DEFAULTS);
}
export function readEngineTuning(storage,key){return tuningForEngine(readTuningStore(storage),key);}
export function withEngineTuning(store,key,value){
 const base=store&&store.engines?store:{...emptyTuningStore()};
 return {version:TUNING_STORE_VERSION,engines:{...base.engines,[sanitizeEngineKey(key)]:normalizeTuning(value)}};
}
export function writeTuningStore(storage,store){
 try{writeJSON(storage,TUNING_STORAGE_KEY,{version:TUNING_STORE_VERSION,engines:store?.engines||{}});}catch{}
 return store||emptyTuningStore();
}
export function writeEngineTuning(storage,key,value){
 const next=withEngineTuning(readTuningStore(storage),key,value);
 writeTuningStore(storage,next);
 return tuningForEngine(next,key);
}
