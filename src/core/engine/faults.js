// Fault & diagnostics model (v3.6.0). Pure functions: no React, no DOM.
// Intensities are 0..100 (percent), default 0 for every fault (healthy engine).
// With every fault at 0 every multiplier is exactly 1, so the existing physics
// benchmarks and validation numbers are unchanged bit-for-bit.
import {clamp} from '../math/physicsMath.js';
import {TURBO_TYPES} from './turbo.js';

export const FAULT_KEYS=Object.freeze(['misfire','boostLeak','overheat']);
export const FAULT_DEFAULTS=Object.freeze({misfire:0,boostLeak:0,overheat:0});
export const FAULT_ORDER=FAULT_KEYS;

const clean=v=>Number.isFinite(+v)?clamp(+v,0,100):0;
export function sanitizeFaults(input={}){
 return {misfire:clean(input?.misfire),boostLeak:clean(input?.boostLeak),overheat:clean(input?.overheat)};
}
export const faultActive=faults=>FAULT_KEYS.some(k=>sanitizeFaults(faults)[k]>0);
export const hasBoost=turboType=>!!(TURBO_TYPES[turboType]?.max>0);

// ---- Misfire: a cylinder fails to ignite, so its torque pulse is missing. ----
// Representative loss per fully misfiring engine: 34 % mean torque and a ±24 %
// pulsation, plus a ±3.5 % RPM flutter. The pulse is a deterministic two-tone
// waveform of elapsed engine time so tests and replays are reproducible.
export const MISFIRE={meanLoss:.34,pulseLoss:.24,rpmFlutter:.035};
export function misfirePulse(timeSec){
 const t=Math.max(0,Number.isFinite(+timeSec)?+timeSec:0);
 return clamp(.6*Math.sin(2*Math.PI*3.7*t)+.4*Math.sin(2*Math.PI*8.3*t+1.1),-1,1);
}
export function misfireEffect(intensity,timeSec,running=true){
 const i=clamp((Number(intensity)||0)/100,0,1);
 if(!i||!running)return {torqueScale:1,rpmJitter:0,vibration:0,active:false,pulse:0};
 const pulse=misfirePulse(timeSec);
 return {torqueScale:clamp(1-i*(MISFIRE.meanLoss+MISFIRE.pulseLoss*pulse),.05,1),rpmJitter:i*MISFIRE.rpmFlutter*pulse,vibration:i*(.55+.45*Math.abs(pulse)),active:true,pulse};
}

// ---- Boost leak: pressurised charge escapes before the intake valves. ----
// The turbo/supercharger can only reach (1 − 0.82·intensity) of its commanded
// boost limit; naturally aspirated engines have no boost to leak.
export const BOOST_LEAK={limitLoss:.82,powerLoss:.22};
export function boostLeakFactor(intensity,turboType){
 const i=clamp((Number(intensity)||0)/100,0,1);
 if(!i||!hasBoost(turboType))return {limitScale:1,active:false,lossPct:0};
 return {limitScale:1-BOOST_LEAK.limitLoss*i,active:true,lossPct:BOOST_LEAK.powerLoss*i*100};
}

// ---- Overheat / cooling fault: heat rejection degrades, hot engine limits power. ----
export const OVERHEAT={coolingLoss:.85,limpCut:.62,knockBonus:.35};
export function coolingFaultScale(intensity){
 const i=clamp((Number(intensity)||0)/100,0,1);
 return 1-OVERHEAT.coolingLoss*i;
}
// Limp-mode temperature bands [start, full] in °C. Liquid engines watch coolant
// and (block − 35); air-cooled radials watch fin/metal temperature.
export const LIMP={liquid:[112,124],marine:[112,124],air:[180,200]};
export function limpScale(intensity,coolant,blockTemp,coolingType='liquid'){
 const i=clamp((Number(intensity)||0)/100,0,1);
 if(i<=0)return {scale:1,active:false,progress:0};
 const band=LIMP[coolingType]||LIMP.liquid;
 const c=Number.isFinite(+coolant)?+coolant:0,b=Number.isFinite(+blockTemp)?+blockTemp:c;
 const hot=coolingType==='air'?Math.max(c,b):Math.max(c,b-35);
 const progress=clamp((hot-band[0])/(band[1]-band[0]),0,1);
 return {scale:1-OVERHEAT.limpCut*progress*i,active:progress>0,progress};
}

// Combined torque multiplier for the live solver (misfire × limp mode).
export function faultTorqueScale({faults,timeSec=0,running=true,coolant=25,blockTemp=coolant,coolingType='liquid',turboType='none'}={}){
 const f=sanitizeFaults(faults);
 const misfire=misfireEffect(f.misfire,timeSec,running);
 const limp=limpScale(f.overheat,coolant,blockTemp,coolingType);
 const boostLeak=boostLeakFactor(f.boostLeak,turboType);
 return {scale:clamp(misfire.torqueScale*limp.scale,.02,1),misfire,limp,boostLeak};
}

// UI diagnostics: what is active, its symptom, estimated output loss and cause.
export function diagnoseFaults({faults,spec={},bench={},turbo={},power={},boostLimit=0,turboType='none'}={}){
 const f=sanitizeFaults(faults),coolingType=spec.coolingType||'liquid',thermal=bench.thermal||{};
 const coolant=Number.isFinite(+bench.coolant)?+bench.coolant:(Number.isFinite(+thermal.coolant)?+thermal.coolant:25);
 const blockTemp=Number.isFinite(+thermal.blockTemp)?+thermal.blockTemp:coolant;
 const running=!!power.combustion;
 const misfire=misfireEffect(f.misfire,0,true);
 const boostApplicable=hasBoost(turboType);
 const boostLeak=boostLeakFactor(f.boostLeak,boostApplicable?turboType:'none');
 const limp=limpScale(f.overheat,coolant,blockTemp,coolingType);
 const boost=Math.max(0,Number(turbo.boost)||0);
 const items=[
  {id:'misfire',intensity:Math.round(f.misfire),active:f.misfire>0,applicable:true,
   lossPct:Math.round(f.misfire/100*MISFIRE.meanLoss*100),
   symptomKey:'fault.misfire.symptom',causeKey:'fault.misfire.cause',timeSec:0},
  {id:'boostLeak',intensity:Math.round(f.boostLeak),active:boostLeak.active,applicable:boostApplicable,
   lossPct:Math.round(boostLeak.lossPct),
   noticeKey:boostApplicable?null:'fault.boostLeak.na',
   symptomKey:'fault.boostLeak.symptom',causeKey:'fault.boostLeak.cause'},
  {id:'overheat',intensity:Math.round(f.overheat),active:f.overheat>0,applicable:true,
   lossPct:Math.round((1-limp.scale)*100),limpActive:limp.active,limpProgress:+limp.progress.toFixed(3),
   tempC:Math.round(coolingType==='air'?blockTemp:coolant),
   symptomKey:'fault.overheat.symptom',causeKey:'fault.overheat.cause'},
 ];
 const active=items.filter(x=>x.active);
 // Combined (multiplicative) estimated output loss of the active faults.
 const retain=active.reduce((acc,x)=>acc*(1-x.lossPct/100),1);
 const lossPct=Math.round((1-retain)*100);
 const count=active.length;
 const danger=limp.active||items.some(x=>x.id==='overheat'&&x.active&&x.tempC>=(coolingType==='air'?200:124));
 const sev=count===0?'ok':danger?'danger':'warn';
 return {items,active,count,lossPct,sev,limpActive:limp.active,limpScale:+limp.scale.toFixed(3),coolant:Math.round(coolant),blockTemp:Math.round(blockTemp),
  statusKey:count===0?'fault.status.ok':limp.active?'fault.status.limp':'fault.status.active',
  badgeValue:count===0?'':`${count} · −${lossPct}%`,
  boostLive:{boost:+boost.toFixed(2),limit:Number(boostLimit)||0,leakActive:boostLeak.active}};
}
