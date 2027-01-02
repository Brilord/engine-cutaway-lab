// v4.3.0 saved Custom Engine Builder builds: persistence through platform/storage + pure list operations.
import {readJSON,writeJSON} from '../platform/storage.js';
import {normalizeCustomBuild,newBuildId,CUSTOM_STORAGE_KEY} from '../core/engine/customBuild.js';

export const CUSTOM_BUILDS_STORAGE_KEY=CUSTOM_STORAGE_KEY;
export const MAX_CUSTOM_BUILDS=20;
export function readCustomBuilds(storage){
 const raw=readJSON(storage,CUSTOM_BUILDS_STORAGE_KEY,[]);
 if(!Array.isArray(raw))return [];
 const out=[];const seen=new Set();
 for(const item of raw){if(!item||typeof item!=='object')continue;const b=normalizeCustomBuild(item);if(seen.has(b.id))continue;seen.add(b.id);out.push(b);if(out.length>=MAX_CUSTOM_BUILDS)break;}
 return out;
}
export function writeCustomBuilds(storage,builds){
 const list=(Array.isArray(builds)?builds:[]).slice(0,MAX_CUSTOM_BUILDS).map(normalizeCustomBuild);
 try{writeJSON(storage,CUSTOM_BUILDS_STORAGE_KEY,list);}catch{}
 return list;
}
// Pure list operations: create, rename, duplicate, delete. Unknown ids leave the list unchanged.
export function addCustomBuild(list,build){
 const b=normalizeCustomBuild({...build,id:build?.id||newBuildId()});
 return [b,...(Array.isArray(list)?list:[]).filter(x=>x.id!==b.id)].slice(0,MAX_CUSTOM_BUILDS);
}
export function renameCustomBuild(list,id,name){
 const n=String(name||'').trim().slice(0,42);if(!n)return list;
 return (list||[]).map(b=>b.id===id?normalizeCustomBuild({...b,name:n}):b);
}
export function duplicateCustomBuild(list,id){
 const src=(list||[]).find(b=>b.id===id);if(!src)return list;
 const copy=normalizeCustomBuild({...src,id:newBuildId(),name:(src.name+' copy').slice(0,42)});
 return [copy,...(list||[])].slice(0,MAX_CUSTOM_BUILDS);
}
export function deleteCustomBuild(list,id){return (list||[]).filter(b=>b.id!==id);}
