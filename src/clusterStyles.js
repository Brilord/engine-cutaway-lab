// v3.8.0: instrument cluster style catalogue + pure gauge math.
// No DOM and no React: every function is importable in Node unit tests.

export const CLUSTER_STYLE_IDS=['classic','digital-bar','f1-shift','sport-gt','jdm-amber','cyber-neon','minimal','track'];
export const DEFAULT_CLUSTER_STYLE='classic';
export const CLUSTER_STORAGE_KEY='engine-lab-cluster-style';

export const CLUSTER_STYLES=CLUSTER_STYLE_IDS.map(id=>({
 id,
 nameKey:'cluster.style.'+id,
 shortKey:'cluster.style.'+id+'.short',
 descKey:'cluster.style.'+id+'.desc',
}));
export const CLUSTER_STYLE_META=Object.fromEntries(CLUSTER_STYLES.map(s=>[s.id,s]));

export function normalizeClusterStyle(value){return CLUSTER_STYLE_IDS.includes(value)?value:DEFAULT_CLUSTER_STYLE;}
export function nextClusterStyle(current,step=1){
 const i=CLUSTER_STYLE_IDS.indexOf(normalizeClusterStyle(current)),n=CLUSTER_STYLE_IDS.length;
 return CLUSTER_STYLE_IDS[((i+Math.trunc(step||0))%n+n)%n];
}
export function readClusterStyle(storage){
 try{return normalizeClusterStyle(storage?.getItem?.(CLUSTER_STORAGE_KEY));}catch{return DEFAULT_CLUSTER_STYLE;}
}
export function writeClusterStyle(storage,value){
 const style=normalizeClusterStyle(value);
 try{storage?.setItem?.(CLUSTER_STORAGE_KEY,style);}catch{}
 return style;
}

export const clamp01=n=>{const v=Number(n);return Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;};

// RPM as a 0–1 fraction of the rev ceiling (used by every bar, arc and ring).
export function rpmRatio(rpm,maxRPM){
 const max=Number(maxRPM);
 if(!(max>0))return 0;
 return clamp01(Number(rpm)/max);
}

// F1 shift-light strip: green → amber → red zones, all flashing at the limiter.
export function shiftLightState(rpm,maxRPM,count=15){
 const pct=rpmRatio(rpm,maxRPM),n=Math.max(1,Math.round(count));
 const lit=Math.max(0,Math.min(n,Math.floor(pct*n)));
 const zone=pct>=.97?'flash':pct>=.8?'red':pct>=.6?'amber':pct>=.3?'green':'off';
 const greenEnd=n*.4,amberEnd=n*.7;
 const leds=Array.from({length:n},(_,i)=>({on:i<lit,zone:i<greenEnd?'green':i<amberEnd?'amber':'red'}));
 return {pct,lit,count:n,zone,flash:zone==='flash',leds};
}

// S2000-style segmented RPM bar: cool segments, an amber sweep and a red zone.
export function segmentedRpmBar(rpm,maxRPM,count=28){
 const pct=rpmRatio(rpm,maxRPM),n=Math.max(1,Math.round(count));
 const lit=Math.max(0,Math.min(n,Math.round(pct*n)));
 const redStart=Math.floor(n*.9),amberStart=Math.floor(n*.76);
 const segments=Array.from({length:n},(_,i)=>({on:i<lit,zone:i>=redStart?'red':i>=amberStart?'amber':'cool'}));
 return {pct,lit,count:n,redStart,amberStart,segments};
}

// Circular progress ring stroke math (stroke-dasharray / stroke-dashoffset).
export function ringProgress(fraction,radius){
 const f=clamp01(fraction),c=2*Math.PI*Math.max(0,Number(radius)||0);
 return {circumference:c,dash:f*c,gap:c-f*c};
}

// Gauge geometry: degrees measured clockwise from 12 o'clock, matching the analog dial.
export function polarPoint(cx,cy,r,degrees){
 const a=degrees*Math.PI/180;
 return [cx+Math.sin(a)*r,cy-Math.cos(a)*r];
}
export function arcPath(cx,cy,r,startDeg,endDeg){
 const [x1,y1]=polarPoint(cx,cy,r,startDeg),[x2,y2]=polarPoint(cx,cy,r,endDeg);
 const large=Math.abs(endDeg-startDeg)>180?1:0,sweep=endDeg>=startDeg?1:0;
 return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${large} ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export function temperatureGauge(temp,warningTemperature=110){
 const w=Number(warningTemperature)||110,t=Number(temp),v=Number.isFinite(t)?t:0;
 return {temp:v,warning:w,hot:v>=w,pct:clamp01(v/(w+40))};
}
export function boostGauge(boost,boostLimit){
 const limit=Math.max(.1,Number(boostLimit)||1),b=Math.max(0,Number(boost)||0);
 return {boost:b,limit,pct:clamp01(b/limit)};
}
export function oilGauge(oilPressure){
 const o=Math.max(0,Number(oilPressure)||0);
 return {oil:o,pct:clamp01(o/7)};
}
export function pedalLoad(throttle,brake){
 return {throttle:clamp01(throttle),brake:clamp01(brake)};
}

// Live gear text shared by all cluster styles. `vehicle` matches the speedometer
// secondary readout; `cluster` matches the central cluster gear indicator.
export function gearTexts({selector='D',gear=1,hybrid=false,stationary=false,shiftTime=0}={}){
 const g=Math.max(1,Math.round(Number(gear)||1));
 const vehicle=selector==='D'?(hybrid?'D':'D'+g):selector==='M'?(hybrid?'M':'M'+g):selector;
 const cluster=stationary?'N':selector==='D'?(hybrid?'D':'D'+g):selector;
 const suffix=shiftTime>0?'SHIFT':selector==='M'?'MANUAL':selector==='R'?'REVERSE':hybrid?'E-DRIVE':'GEAR';
 return {vehicle,cluster,suffix,secondary:vehicle+' · '+suffix};
}

export function formatRpm(rpm){return Math.round(Math.max(0,Number(rpm)||0)).toLocaleString('en-US');}
export function formatSpeed(kmh){const v=Number(kmh);return (Number.isFinite(v)?Math.max(0,v):0).toFixed(1);}
