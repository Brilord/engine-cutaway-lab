// Module: app/controller/useLabPrefs — persisted lab preferences: graphics quality, combustion FX mode,
// exhaust tuning/room, haptics and the per-engine Tuning Workshop store (all through platform/storage).
import {useState,useMemo,useRef,useEffect,useCallback} from 'react';
import {readExhaustTuning,writeExhaustTuning,readExhaustSpace,writeExhaustSpace} from '../../audio/prefs.js';
import {getStorage} from '../../platform/storage.js';
import {readHapticsEnabled,writeHapticsEnabled} from '../../ui/prefs.js';
import {createHaptics} from '../../platform/haptics.js';
import {readFxMode,writeFxMode} from '../../render/model/fxModel.js';
import {readQuality,writeQuality,resetQualityPreference} from '../../render/model/quality.js';
import {readTuningStore,writeTuningStore,tuningForEngine,withEngineTuning} from '../../ui/tuningPrefs.js';
import {normalizeTuning,TUNING_PRESETS,matchTuningPreset} from '../../core/engine/tuning.js';

export function useLabPrefs(engineKey){
 // v3.10.0: maximum graphics is the first-load default on every device. A choice the user makes in Workspace settings is stored explicitly and always respected; legacy cached defaults are upgraded once.
 const [quality,setQualityState]=useState(()=>readQuality(getStorage()));
 // v3.15.0: haptic feedback preference (default on), stored via ui/prefs → platform/storage.
 const [hapticsOn,setHapticsOn]=useState(()=>readHapticsEnabled(getStorage()));
 const hapticsRef=useRef(null);if(!hapticsRef.current)hapticsRef.current=createHaptics({enabled:hapticsOn});
 const setHaptics=useCallback(v=>setHapticsOn(!!v),[]);
 useEffect(()=>{hapticsRef.current?.setEnabled(hapticsOn);writeHapticsEnabled(getStorage(),hapticsOn);},[hapticsOn]);
 const [exhaust,setExhaust]=useState(()=>readExhaustTuning(getStorage()));
 const {preset:exhaustPreset,popIntensity,balance}=exhaust;
 // v3.11.0: exhaust room ambience + loudness boost (own storage key, defaults street / 100 %).
 const [exhaustSpace,setExhaustSpace]=useState(()=>readExhaustSpace(getStorage()));
 const {room:exhaustRoom,boost:exhaustBoost}=exhaustSpace;
 const setExhaustRoom=useCallback(v=>setExhaustSpace(s=>({...s,room:v})),[]);
 const setExhaustBoost=useCallback(v=>setExhaustSpace(s=>({...s,boost:v})),[]);
 useEffect(()=>{writeExhaustSpace(getStorage(),exhaustSpace);},[exhaustSpace]);
 // v3.9.0: combustion / smoke / afterfire visual level, default cinematic (enhanced).
 const [fxMode,setFxModeState]=useState(()=>readFxMode(getStorage()));
 const setFxMode=useCallback(v=>{setFxModeState(writeFxMode(getStorage(),v));},[]);
 const setQuality=useCallback(v=>{setQualityState(writeQuality(getStorage(),v,{explicit:true}));},[]);
 const resetQuality=useCallback(()=>{setQualityState(resetQualityPreference(getStorage()));},[]);
 const setExhaustPreset=v=>setExhaust(e=>({...e,preset:v}));
 const setPopIntensity=v=>setExhaust(e=>({...e,popIntensity:v}));
 const setBalance=v=>setExhaust(e=>({...e,balance:v}));
 useEffect(()=>{writeExhaustTuning(getStorage(),exhaust);},[exhaust]);
 // v3.16.0: Tuning Workshop state (boost trim, cam profile, ignition timing) is saved per engine
 // through ui/tuningPrefs → platform/storage. Exhaust uses the existing persisted exhaust record.
 const [tuningStore,setTuningStore]=useState(()=>readTuningStore(getStorage()));
 const tuning=useMemo(()=>tuningForEngine(tuningStore,engineKey),[tuningStore,engineKey]);
 const setTuning=useCallback(updater=>{
  setTuningStore(prev=>{
   const current=tuningForEngine(prev,engineKey);
   const patch=typeof updater==='function'?updater(current):(updater||{});
   const next=normalizeTuning({preset:'custom',...current,...patch,preset:patch.preset||'custom'});
   const store=withEngineTuning(prev,engineKey,next);
   writeTuningStore(getStorage(),store);
   return store;
  });
 },[engineKey]);
 const setTuningField=useCallback((key,value)=>setTuning(cur=>({...cur,[key]:value,preset:'custom'})),[setTuning]);
 const applyTuningPreset=useCallback(id=>{
  const p=TUNING_PRESETS[id]||TUNING_PRESETS.stock;
  setTuning({preset:p.id,boostPct:p.boostPct,cam:p.cam,timing:p.timing});
  setExhaust(e=>({...e,preset:p.exhaust.preset,popIntensity:p.exhaust.popIntensity,balance:p.exhaust.balance}));
 },[setTuning]);
 const tuningPreset=matchTuningPreset(tuning,{preset:exhaustPreset,popIntensity,balance});
 return {quality,setQuality,resetQuality,fxMode,setFxMode,hapticsOn,setHaptics,hapticsRef,exhaust,setExhaust,exhaustPreset,popIntensity,balance,setExhaustPreset,setPopIntensity,setBalance,exhaustSpace,exhaustRoom,exhaustBoost,setExhaustRoom,setExhaustBoost,tuning,setTuning,setTuningField,applyTuningPreset,tuningPreset};
}
