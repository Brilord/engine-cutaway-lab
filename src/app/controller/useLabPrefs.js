// Module: app/controller/useLabPrefs — persisted lab preferences: graphics quality/mode, combustion FX mode,
// exhaust tuning/room, haptics (toggle + intensity), muffler EQ, pedal calibration and the per-engine Tuning
// Workshop store (all through platform/storage).
import {useState,useMemo,useRef,useEffect,useCallback} from 'react';
import {readExhaustTuning,writeExhaustTuning,readExhaustSpace,writeExhaustSpace,readMufflerTuning,writeMufflerTuning,readMufflerUserPresets,writeMufflerUserPresets} from '../../audio/prefs.js';
import {getStorage} from '../../platform/storage.js';
import {readHapticsEnabled,writeHapticsEnabled,readHapticsIntensity,writeHapticsIntensity,readPedalCalibration,writePedalCalibration} from '../../ui/prefs.js';
import {createHaptics} from '../../platform/haptics.js';
import {readFxMode,writeFxMode} from '../../render/model/fxModel.js';
import {readQuality,writeQuality,resetQualityPreference,normalizeQuality} from '../../render/model/quality.js';
import {readGraphicsMode,writeGraphicsMode,normalizeGraphicsMode,qualityForMode,modeForQuality,graphicsStatusModel} from '../../render/model/autoGraphics.js';
import {readTuningStore,writeTuningStore,tuningForEngine,withEngineTuning} from '../../ui/tuningPrefs.js';
import {normalizeTuning,TUNING_PRESETS,matchTuningPreset} from '../../core/engine/tuning.js';
import {mufflerPresetValues,MUFFLER_PRESET_IDS} from '../../audio/model/index.js';

export function useLabPrefs(engineKey){
 // v3.10.0: maximum graphics is the first-load default on every device. A choice the user makes in Workspace settings is stored explicitly and always respected; legacy cached defaults are upgraded once.
 const [quality,setQualityState]=useState(()=>readQuality(getStorage()));
 // v4.5.0: graphics mode — Auto (frame-time driven) / High / Balanced / Battery Saver. Auto starts at High.
 const [graphicsMode,setGraphicsModeState]=useState(()=>readGraphicsMode(getStorage()));
 const [graphicsStatus,setGraphicsStatusState]=useState(()=>{const m=readGraphicsMode(getStorage());return graphicsStatusModel({mode:m,effective:readQuality(getStorage()),frameAvgMs:16.7,pixelRatio:1,auto:m==='auto'});});
 const setGraphicsStatus=useCallback(ev=>{if(ev)setGraphicsStatusState(graphicsStatusModel(ev));},[]);
 // v3.15.0: haptic feedback preference (default on) + v4.5.0 intensity 0..1 (default 1), via ui/prefs → platform/storage.
 const [hapticsOn,setHapticsOn]=useState(()=>readHapticsEnabled(getStorage()));
 const [hapticsIntensity,setHapticsIntensityState]=useState(()=>readHapticsIntensity(getStorage()));
 const hapticsRef=useRef(null);if(!hapticsRef.current)hapticsRef.current=createHaptics({enabled:hapticsOn,intensity:hapticsIntensity});
 const setHaptics=useCallback(v=>setHapticsOn(!!v),[]);
 const setHapticsIntensity=useCallback(v=>setHapticsIntensityState(writeHapticsIntensity(getStorage(),v)),[]);
 const testHaptics=useCallback(()=>{try{return hapticsRef.current?.test?.()??false;}catch{return false;}},[]);
 useEffect(()=>{hapticsRef.current?.setEnabled(hapticsOn);writeHapticsEnabled(getStorage(),hapticsOn);},[hapticsOn]);
 useEffect(()=>{hapticsRef.current?.setIntensity(hapticsIntensity);},[hapticsIntensity]);
 // v4.5.0: accelerator pedal calibration (dead zone, sensitivity, response curve). Defaults are the identity.
 const [pedalCalibration,setPedalCalibrationState]=useState(()=>readPedalCalibration(getStorage()));
 const pedalCalibrationRef=useRef(pedalCalibration);pedalCalibrationRef.current=pedalCalibration;
 const setPedalCalibration=useCallback(updater=>{const prev=pedalCalibrationRef.current;const patch=typeof updater==='function'?updater(prev):(updater||{});const next=writePedalCalibration(getStorage(),{...prev,...patch});pedalCalibrationRef.current=next;setPedalCalibrationState(next);},[]);
 const [exhaust,setExhaust]=useState(()=>readExhaustTuning(getStorage()));
 const {preset:exhaustPreset,popIntensity,balance}=exhaust;
 // v3.11.0: exhaust room ambience + loudness boost (own storage key, defaults street / 100 %).
 const [exhaustSpace,setExhaustSpace]=useState(()=>readExhaustSpace(getStorage()));
 const {room:exhaustRoom,boost:exhaustBoost}=exhaustSpace;
 const setExhaustRoom=useCallback(v=>setExhaustSpace(s=>({...s,room:v})),[]);
 const setExhaustBoost=useCallback(v=>setExhaustSpace(s=>({...s,boost:v})),[]);
 useEffect(()=>{writeExhaustSpace(getStorage(),exhaustSpace);},[exhaustSpace]);
 // v4.5.0: muffler preset + 3-band EQ + resonance (own key) and user-saved muffler presets.
 const [muffler,setMufflerState]=useState(()=>readMufflerTuning(getStorage()));
 const mufflerRef=useRef(muffler);mufflerRef.current=muffler;
 const setMuffler=useCallback(updater=>{const prev=mufflerRef.current;const patch=typeof updater==='function'?updater(prev):(updater||{});const next=writeMufflerTuning(getStorage(),{...prev,...patch});mufflerRef.current=next;setMufflerState(next);return next;},[]);
 const setMufflerPreset=useCallback(id=>{if(!MUFFLER_PRESET_IDS.includes(id))return;setMuffler(mufflerPresetValues(id));},[setMuffler]);
 const setMufflerField=useCallback((key,value)=>setMuffler(prev=>({...prev,[key]:value})),[setMuffler]);
 const [mufflerUserPresets,setMufflerUserPresetsState]=useState(()=>readMufflerUserPresets(getStorage()));
 const userPresetsRef=useRef(mufflerUserPresets);userPresetsRef.current=mufflerUserPresets;
 const saveMufflerUserPreset=useCallback(name=>{const n=String(name??'').trim().slice(0,28);if(!n)return false;const entry={name:n,...mufflerRef.current};const next=writeMufflerUserPresets(getStorage(),[...userPresetsRef.current.filter(x=>x.name.toLowerCase()!==n.toLowerCase()),entry]);userPresetsRef.current=next;setMufflerUserPresetsState(next);return true;},[]);
 const applyMufflerUserPreset=useCallback(name=>{const p=userPresetsRef.current.find(x=>x.name===name);if(p)setMuffler({preset:p.preset,eqLow:p.eqLow,eqMid:p.eqMid,eqHigh:p.eqHigh,resonance:p.resonance});},[setMuffler]);
 const deleteMufflerUserPreset=useCallback(name=>{const next=writeMufflerUserPresets(getStorage(),userPresetsRef.current.filter(x=>x.name!==name));userPresetsRef.current=next;setMufflerUserPresetsState(next);},[]);
 // v3.9.0: combustion / smoke / afterfire visual level, default cinematic (enhanced).
 const [fxMode,setFxModeState]=useState(()=>readFxMode(getStorage()));
 const setFxMode=useCallback(v=>{setFxModeState(writeFxMode(getStorage(),v));},[]);
 // v4.5.0: an explicit Rendering quality pick (legacy select) also moves the graphics mode to its tier.
 const setQuality=useCallback(v=>{const q=writeQuality(getStorage(),v,{explicit:true});setQualityState(q);const m=writeGraphicsMode(getStorage(),modeForQuality(normalizeQuality(q)));setGraphicsModeState(m);},[]);
 const setGraphicsMode=useCallback(v=>{const m=writeGraphicsMode(getStorage(),normalizeGraphicsMode(v));setGraphicsModeState(m);setQualityState(writeQuality(getStorage(),qualityForMode(m),{explicit:true}));},[]);
 const resetQuality=useCallback(()=>{setQualityState(resetQualityPreference(getStorage()));setGraphicsModeState(writeGraphicsMode(getStorage(),'high'));},[]);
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
 return {quality,setQuality,resetQuality,graphicsMode,setGraphicsMode,graphicsStatus,setGraphicsStatus,fxMode,setFxMode,hapticsOn,setHaptics,hapticsRef,hapticsIntensity,setHapticsIntensity,testHaptics,pedalCalibration,setPedalCalibration,
  exhaust,setExhaust,exhaustPreset,popIntensity,balance,setExhaustPreset,setPopIntensity,setBalance,exhaustSpace,exhaustRoom,exhaustBoost,setExhaustRoom,setExhaustBoost,
  muffler,setMuffler,setMufflerPreset,setMufflerField,mufflerUserPresets,saveMufflerUserPreset,applyMufflerUserPreset,deleteMufflerUserPreset,
  tuning,setTuning,setTuningField,applyTuningPreset,tuningPreset};
}
