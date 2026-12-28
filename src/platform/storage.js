// 모듈: platform/storage — 책임: try/catch로 감싼 유일한 브라우저 저장소 접근 지점(순수 어댑터). 의존: 없음. 공개: 이 파일. 테스트: tests/v3120-modules.test.js
// Domain prefs modules own their keys; everything goes through these helpers so private mode,
// missing storage or throwing storage (Node tests, embedded WebViews) never breaks the app.
// The only file allowed to mention `localStorage` (checked by tests/architecture.test.js).
export function getStorage(){
 try{return typeof localStorage!=='undefined'?localStorage:null;}catch{return null;}
}
export function safeGet(storage,key,fallback=null){
 try{const s=storage??getStorage(),v=s?.getItem?.(key);return v==null?fallback:v;}catch{return fallback;}
}
export function safeSet(storage,key,value){
 try{const s=storage??getStorage();if(!s?.setItem)return false;s.setItem(key,String(value));return true;}catch{return false;}
}
export function removeKey(storage,key){
 try{const s=storage??getStorage();if(!s?.removeItem)return false;s.removeItem(key);return true;}catch{return false;}
}
export function readJSON(storage,key,fallback=null){
 const raw=safeGet(storage,key,null);
 if(raw==null)return fallback;
 try{const v=JSON.parse(raw);return v==null?fallback:v;}catch{return fallback;}
}
export function writeJSON(storage,key,value){
 try{return safeSet(storage,key,JSON.stringify(value));}catch{return false;}
}
