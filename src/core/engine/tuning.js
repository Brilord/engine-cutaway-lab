// v3.16.0 — Tuning Workshop pure model (boost trim, cam profile, ignition timing, exhaust flow).
// Depends only on core/math (no DOM/React/audio). Every helper is the exact identity at the
// Stock values (boostPct 0, cam 'stock', timing 0, exhaustPreset 'stock') so all v3.15 baseline
// calibrations and tests remain bit-for-bit unchanged until the driver tunes something.
import {clamp} from '../math/physicsMath.js';

const finite=(value,fallback=0)=>{const n=Number(value);return Number.isFinite(n)?n:fallback;};
const smooth=x=>{const v=clamp(x,0,1);return v*v*(3-2*v);};

export const TUNING_DEFAULTS=Object.freeze({preset:'stock',boostPct:0,cam:'stock',timing:0});
// Safe UI and physics bounds. Boost is a percentage trim of the powertrain's boost target,
// timing is an ignition advance/retard offset in crank degrees from the stock calibration.
export const TUNING_LIMITS=Object.freeze({
 boostPct:Object.freeze({min:-30,max:40,step:5}),
 timing:Object.freeze({min:-15,max:15,step:1}),
});

// Cam profiles: lift/duration are visual + breathing multipliers, overlap adds top-end VE and
// idle roughness. lowEnd/highEnd are VE/torque multipliers blended by engine speed.
export const CAM_PROFILE_IDS=Object.freeze(['stock','street','track','race']);
export const CAM_PROFILES=Object.freeze({
 stock:Object.freeze({id:'stock',lift:1,duration:1,overlap:0,advance:0,lowEnd:1,highEnd:1,idleBump:0,idleLope:1,idleRate:2.4,knock:0}),
 street:Object.freeze({id:'street',lift:1.04,duration:1.05,overlap:.05,advance:2,lowEnd:.985,highEnd:1.010,idleBump:.02,idleLope:1.15,idleRate:3.0,knock:.004}),
 track:Object.freeze({id:'track',lift:1.09,duration:1.12,overlap:.12,advance:4,lowEnd:.95,highEnd:1.025,idleBump:.05,idleLope:1.45,idleRate:4.0,knock:.015}),
 race:Object.freeze({id:'race',lift:1.18,duration:1.22,overlap:.22,advance:7,lowEnd:.90,highEnd:1.05,idleBump:.09,idleLope:1.95,idleRate:5.2,knock:.035}),
});

// Exhaust flow/backpressure families. The existing exhaust audio presets
// (stock/sport/track) own the sound multipliers; these are the matching breathing numbers.
export const EXHAUST_FLOW=Object.freeze({
 stock:Object.freeze({id:'stock',flow:1,backpressure:1,flame:1}),
 sport:Object.freeze({id:'sport',flow:1.018,backpressure:.94,flame:1.15}),
 track:Object.freeze({id:'track',flow:1.04,backpressure:.86,flame:1.32}),
});

// 1-tap workshop presets (all four systems at once). Stock is also the Reset target.
export const TUNING_PRESETS=Object.freeze({
 stock:Object.freeze({id:'stock',boostPct:0,cam:'stock',timing:0,exhaust:Object.freeze({preset:'stock',popIntensity:.35,balance:.5})}),
 street:Object.freeze({id:'street',boostPct:12,cam:'street',timing:3,exhaust:Object.freeze({preset:'sport',popIntensity:.45,balance:.5})}),
 track:Object.freeze({id:'track',boostPct:22,cam:'track',timing:5,exhaust:Object.freeze({preset:'track',popIntensity:.65,balance:.55})}),
 drag:Object.freeze({id:'drag',boostPct:35,cam:'race',timing:8,exhaust:Object.freeze({preset:'track',popIntensity:.85,balance:.6})}),
});
export const TUNING_PRESET_IDS=Object.freeze(Object.keys(TUNING_PRESETS));

export function camProfile(id){return CAM_PROFILES[id]||CAM_PROFILES.stock;}
export function exhaustFlowParams(preset){return EXHAUST_FLOW[preset]||EXHAUST_FLOW.stock;}
export function clampBoostPct(v){return clamp(finite(v,TUNING_DEFAULTS.boostPct),TUNING_LIMITS.boostPct.min,TUNING_LIMITS.boostPct.max);}
export function clampTiming(v){return clamp(finite(v,TUNING_DEFAULTS.timing),TUNING_LIMITS.timing.min,TUNING_LIMITS.timing.max);}

// Sanitise a saved or user tuning record. Unknown presets fall back to custom fields or stock.
export function normalizeTuning(input={}){
 const raw=input&&typeof input==='object'?input:{};
 const presetKnown=typeof raw.preset==='string'&&(TUNING_PRESET_IDS.includes(raw.preset)||raw.preset==='custom');
 const presetPrompt=raw.preset&&TUNING_PRESETS[raw.preset]?TUNING_PRESETS[raw.preset]:null;
 const fallback=presetPrompt||TUNING_DEFAULTS;
 const boostPct=clampBoostPct(raw.boostPct!==undefined?raw.boostPct:fallback.boostPct);
 const cam=typeof raw.cam==='string'&&CAM_PROFILES[raw.cam]?raw.cam:(fallback.cam||'stock');
 const timing=clampTiming(raw.timing!==undefined?raw.timing:fallback.timing);
 const preset=presetKnown?raw.preset:'custom';
 return {preset,boostPct:+boostPct.toFixed(1),cam,timing:+timing.toFixed(1)};
}

// Returns the matching one-tap preset id for the combined workshop state, or 'custom'.
export function matchTuningPreset(tuning={},exhaust={}){
 const t=normalizeTuning(tuning);
 const ex=exhaust||{};
 for(const id of TUNING_PRESET_IDS){
  const p=TUNING_PRESETS[id];
  if(Math.abs(t.boostPct-p.boostPct)>.01||t.cam!==p.cam||Math.abs(t.timing-p.timing)>.01)continue;
  if(ex.preset!==p.exhaust.preset)continue;
  if(ex.popIntensity!==undefined&&Math.abs(finite(ex.popIntensity,0)-p.exhaust.popIntensity)>.01)continue;
  if(ex.balance!==undefined&&Math.abs(finite(ex.balance,0)-p.exhaust.balance)>.01)continue;
  return id;
 }
 return 'custom';
}

// Boost trim multiplier on the turbo/supercharger target. 0 % => exactly 1.
export function boostFactor(boostPct){const p=clampBoostPct(boostPct);return p===0?1:clamp(1+p/100,.70,1.40);}
export function boostTarget(limit,boostPct){return Math.max(0,finite(limit,0))*boostFactor(boostPct);}
// Higher boost trims spool a little slower; lower boost trims spool faster. 0 % => exactly 1.
export function boostSpoolScale(boostPct){const p=clampBoostPct(boostPct);return p===0?1:clamp(1+p*.004,.88,1.16);}

// Cam breathing multiplier across engine speed (speed = rpm/maxRPM). Stock => exactly 1.
export function camVeFactor(camId,speed){
 const c=camProfile(camId);
 if(c.lowEnd===1&&c.highEnd===1)return 1;
 const hi=smooth((clamp(finite(speed,0),0,1.2)-.22)/.58);
 return c.lowEnd+(c.highEnd-c.lowEnd)*hi;
}
// Freer exhaust adds top-end breathing and loses a touch of low-RPM scavenging. Stock => exactly 1.
export function exhaustFlowFactor(exhaustPreset,speed){
 const ex=exhaustFlowParams(exhaustPreset);
 if(ex.flow===1)return 1;
 const hi=smooth((clamp(finite(speed,0),0,1.2)-.28)/.62);
 return 1+(ex.flow-1)*(hi*.82-(1-hi)*.10);
}
export function idleRpmScale(camId){const c=camProfile(camId);return c.idleBump===0?1:1+c.idleBump;}

// Ignition-timing torque trim: identity at 0°, advance adds a little torque up to ~5-6° then
// fades (and knock derates it), retard loses torque progressively.
export function timingTorqueTrim(timing,knock=0){
 const d=clampTiming(timing);
 if(d===0)return 1;
 const retard=d<0?d*.0065:0;
 const advance=d>0?Math.min(d,5)*.0045-Math.max(0,d-5)*.0035:0;
 const k=clamp(finite(knock,0),0,1);
 return clamp(1+retard+advance-(d>5?k*.05:0),.84,1.03);
}

// Combined torque/flow multiplier for stock vehicle profiles, which otherwise use published
// rated peaks. At Stock defaults this is exactly 1, preserving every calibrated stock number.
export function tuningTorqueFactor(tune={},speed=0,knock=0,boostAllowed=true){
 const t=tune||{};
 const bp=clampBoostPct(t.boostPct);
 const cam=camProfile(t.camProfile);
 const ex=exhaustFlowParams(t.exhaustPreset);
 const timing=clampTiming(t.timing);
 if(bp===0&&cam.id==='stock'&&ex.id==='stock'&&timing===0)return 1;
 let f=1;
 if(boostAllowed&&bp>0)f*=1+(bp/100)*.28*(1-.22*clamp(finite(knock,0),0,1));
 f*=camVeFactor(cam.id,speed);
 f*=exhaustFlowFactor(ex.id,speed);
 f*=timingTorqueTrim(timing,knock);
 return clamp(f,.55,1.65);
}

// Exhaust-gas temperature offset (°C) for the bench exhaust / thermal glow model.
// Retard, added boost, aggressive overlap and free-flowing exhaust add heat/flame energy.
export function tuningHeatOffset(tune={}){
 const t=tune||{};
 const timing=finite(t.timing,0);
 const bp=finite(t.boostPct,0);
 const cam=camProfile(t.camProfile);
 const ex=exhaustFlowParams(t.exhaustPreset);
 let d=0;
 if(timing<0)d+=-timing*4.2;
 else if(timing>6)d+=(timing-6)*1.8;
 d+=bp*.55;
 d+=cam.overlap*50;
 d+=(ex.flame-1)*15;
 return +d.toFixed(2);
}

// Afterfire/pop multiplier from tuning (timing retard, cam overlap, added boost).
export function tuningPopFactor(tune={}){
 const t=tune||{};
 const timing=finite(t.timing,0);
 const bp=finite(t.boostPct,0);
 const cam=camProfile(t.camProfile);
 return 1+Math.max(0,-timing)*.055+cam.overlap*.75+Math.max(0,bp)*.003;
}

// Merge the workshop state into a physics tune object. `exhaust` comes from the existing
// audio/prefs exhaust record (preset/popIntensity/balance) so exhaust is configured in one place.
export function applyTuningToTune(baseTune={},tuning={},exhaust={}){
 const t=normalizeTuning(tuning);
 const cam=camProfile(t.cam);
 const ex=exhaust&&typeof exhaust==='object'?exhaust:{};
 const base=baseTune||{};
 const baseValve=finite(base.valveTiming,0);
 return {
  ...base,
  boostPct:t.boostPct,
  camProfile:t.cam,
  timing:t.timing,
  valveTiming:baseValve+cam.advance,
  exhaustPreset:EXHAUST_FLOW[ex.preset]?ex.preset:'stock',
  exhaustBalance:Number.isFinite(+ex.balance)?clamp(+ex.balance,0,1):.5,
  popIntensity:Number.isFinite(+ex.popIntensity)?clamp(+ex.popIntensity,0,1):.35,
 };
}

// Lightweight workshop warning estimate (works while parked; live bench values refine it in the UI).
export function estimateTuningHealth({spec={},tune={},boostLimit=0}={}){
 const t=tune||{};
 const cam=camProfile(t.camProfile);
 const timing=clampTiming(t.timing);
 const fuel=spec.fuel||'Gasoline';
 const knockNA=fuel==='Diesel'||!!spec.rotary;
 const fuelMargin=fuel==='Ethanol'?.55:fuel==='Hydrogen'?.16:fuel==='LPG'?.14:0;
 const boost=Math.max(0,finite(boostLimit,0))*boostFactor(t.boostPct);
 const manifoldBar=(fuel==='Diesel'?.94+.02*1:.19+.81*1)+boost*.55; // representative 70-80 % load
 const compression=Number.isFinite(+spec.compression)?+spec.compression:10;
 const knock=knockNA?0:clamp((compression-10)*.055+(manifoldBar-1.4)*.42+timing*.025+(90-95)*.006-fuelMargin+cam.knock,0,1);
 const heatOffset=tuningHeatOffset(t);
 const knockSev=knockNA?'na':knock>=.65?'high':knock>=.4?'caution':'ok';
 const heatSev=heatOffset>=35?'high':heatOffset>=18?'caution':'ok';
 return {
  knock:+knock.toFixed(3),knockSev,knockNA,
  heatOffset,heatSev,
  roughIdle:cam.overlap>=.1||cam.idleBump>=.045,
  idleBumpPct:Math.round((idleRpmScale(cam.id)-1)*100),
  boostApplicable:false, // caller knows turboType; kept for callers that read the object
  popFactor:+tuningPopFactor(t).toFixed(3),
 };
}
