// Module: app/constants — workspace catalogue, panel-width settings (via platform/storage) and shared bench props.
import {getStorage,readJSON,writeJSON} from '../platform/storage.js';
export const WORKSPACES=[['drive','ws.drive','car'],['engine','ws.engine','wrench'],['dyno','ws.dyno','gauge'],['tests','ws.tests','check'],['systems','ws.systems','thermo']];
export const getSetting=(key,fallback)=>{try{return readJSON(getStorage(),key,fallback)??fallback;}catch{return fallback;}};
export const saveSetting=(key,value)=>{try{writeJSON(getStorage(),key,value);}catch{}};
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export const benchProps=lab=>({engine:lab.engine,spec:lab.spec,bench:lab.bench,tune:lab.tune,setTune:lab.setTune,type:lab.turboType,limit:lab.boostLimit,history:lab.history,onRepair:lab.repairBench,onLoad:lab.loadSetup});

