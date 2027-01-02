// 모듈: ui/prefs — 책임: UI 모드·언어·팁·계기판 스타일 저장 키와 읽기/쓰기(순수). 의존: ui/i18n, platform/storage. 공개: 이 파일. 테스트: tests/ui-ux.test.js, tests/v380-improvements.test.js
import {LANGS,normalizeLang,detectLanguage} from './i18n/index.js';
import {safeGet,safeSet,readJSON,writeJSON} from '../platform/storage.js';
import {normalizePedalCalibration} from './pedalCalibration.js';

export const CLUSTER_STYLE_IDS=['classic','digital-bar','f1-shift','sport-gt','jdm-amber','cyber-neon','minimal','track'];
export const DEFAULT_CLUSTER_STYLE='classic';
export const CLUSTER_STORAGE_KEY='engine-lab-cluster-style';

export function normalizeClusterStyle(value){return CLUSTER_STYLE_IDS.includes(value)?value:DEFAULT_CLUSTER_STYLE;}
export function nextClusterStyle(current,step=1){
 const i=CLUSTER_STYLE_IDS.indexOf(normalizeClusterStyle(current)),n=CLUSTER_STYLE_IDS.length;
 return CLUSTER_STYLE_IDS[((i+Math.trunc(step||0))%n+n)%n];
}
export function readClusterStyle(storage){return normalizeClusterStyle(safeGet(storage,CLUSTER_STORAGE_KEY,null));}
export function writeClusterStyle(storage,value){
 const style=normalizeClusterStyle(value);
 safeSet(storage,CLUSTER_STORAGE_KEY,style);
 return style;
}

// v3.15.0: haptic feedback preference (default ON). Stored as 'on'/'off' in its own key so the v3.12 keys stay byte-compatible.
export const HAPTICS_STORAGE_KEY='engine-lab-haptics';
export function readHapticsEnabled(storage){return safeGet(storage,HAPTICS_STORAGE_KEY,'on')!=='off';}
export function writeHapticsEnabled(storage,enabled){const on=enabled!==false;safeSet(storage,HAPTICS_STORAGE_KEY,on?'on':'off');return on;}
// v4.5.0: haptic intensity 0..1 (default 1 = full strength) stored as a decimal string in its own key.
export const HAPTICS_INTENSITY_KEY='engine-lab-haptics-intensity';
export function readHapticsIntensity(storage){const stored=safeGet(storage,HAPTICS_INTENSITY_KEY,null);if(stored==null||stored==='')return 1;const raw=Number(stored);return Number.isFinite(raw)?Math.max(0,Math.min(1,raw)):1;}
export function writeHapticsIntensity(storage,value){const v=Number.isFinite(+value)?Math.max(0,Math.min(1,+value)):1;safeSet(storage,HAPTICS_INTENSITY_KEY,String(+v.toFixed(2)));return v;}
// v4.5.0: accelerator pedal calibration (dead zone, sensitivity, response curve) in its own JSON key.
export const PEDAL_CALIBRATION_KEY='engine-lab-pedal-calibration';
export function readPedalCalibration(storage){return normalizePedalCalibration(readJSON(storage,PEDAL_CALIBRATION_KEY,null)||{});}
export function writePedalCalibration(storage,value){const cal=normalizePedalCalibration(value||{});try{writeJSON(storage,PEDAL_CALIBRATION_KEY,cal);}catch{}return cal;}

export const VIEW_MODES=['simple','pro'];
export const STORAGE_KEYS={mode:'engine-lab-ui-mode',lang:'engine-lab-ui-lang',tips:'engine-lab-ui-tips',cluster:CLUSTER_STORAGE_KEY};
export const normalizeMode=value=>value==='pro'?'pro':'simple';

// Browser storage may be unavailable (private mode, Node tests). Falls back to safe defaults.
export function readUiPrefs(storage,browserLanguage){
 const mode=safeGet(storage,STORAGE_KEYS.mode,null),lang=safeGet(storage,STORAGE_KEYS.lang,null);
 const tipsDismissed=safeGet(storage,STORAGE_KEYS.tips,null)==='dismissed';
 return {mode:mode==='pro'||mode==='simple'?mode:'simple',lang:LANGS.includes(lang)?lang:detectLanguage(browserLanguage),tipsDismissed};
}

export function writeUiPref(storage,key,value){
 if(!STORAGE_KEYS[key])return;
 safeSet(storage,STORAGE_KEYS[key],key==='cluster'?normalizeClusterStyle(value):String(value));
}
