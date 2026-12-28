// Drag race solver (v3.6.0). Pure functions: no React, no DOM.
// Runs the same fixed-step longitudinal / transmission / traction solver as the
// live drive mode from a standing start at full throttle, and records the
// 0–100 km/h, 0–60 mph, 400 m (¼-mile) time, trap speed and a time series for
// the live battle playback. Only stock vehicles have a road model; generic
// engines return {valid:false, reason:'no-road-model'}.
import {vehicleEngine} from '../data/vehicleProfiles.js';
import {initialSimulation,stepSimulation} from '../sim/simulation.js';
import {defaultTune} from '../sim/bench.js';
import {initialCooling} from '../engine/cooling.js';
import {getSpec} from '../sim/consumption.js';
import {CATALOG} from '../data/powertrainCatalog.js';
import {catalogEntry} from './compare.js';
import {clamp} from '../math/physicsMath.js';

export const DRAG_DISTANCE=402.336; // ¼ mile (the "400 m" drag strip class)
export const DRAG_TRAP_SPAN=20.1168; // 1/8 mile speed trap before the finish
export const DRAG_DT=.01;
export const DRAG_SAMPLE_SECONDS=.05;
export const DRAG_MAX_SECONDS=60;
export const KMH_60MPH=96.56064;

const crossing=(before,after,target,t)=>t-DRAG_DT+DRAG_DT*clamp((target-before)/Math.max(1e-9,after-before),0,1);
const round=(v,d=3)=>Number.isFinite(v)?+v.toFixed(d):null;

export function dragVehicles(){return CATALOG.filter(x=>x.kind==='vehicles');}
export function dragEntry(key){const item=CATALOG.find(x=>x.key===key);const e=item?catalogEntry(item):null;return e&&e.profile?e:null;}

export function defaultDragKeys(currentKey=''){
 const vehicles=dragVehicles().map(x=>x.key);
 const preferred=['vehicle:mustang-gt','vehicle:gt3-992'];
 const a=vehicles.includes(currentKey)?currentKey:(preferred.find(k=>vehicles.includes(k))||vehicles[0]);
 const b=preferred.find(k=>k!==a&&vehicles.includes(k))||vehicles.find(k=>k!==a)||a;
 return {a,b};
}

export function runDrag(keyOrEntry,{payloadKg=75,aeroMode='top'}={}){
 const entry=typeof keyOrEntry==='string'?dragEntry(keyOrEntry):(keyOrEntry?.profile?keyOrEntry:null);
 if(!entry||!entry.profile)return {valid:false,key:typeof keyOrEntry==='string'?keyOrEntry:'',name:entry?.name||'',reason:'no-road-model'};
 const profile=entry.profile,engine=entry.engine,spec=getSpec(engine),c=profile.calibration;
 const config={engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:profile.induction,boostLimit:profile.boost,tune:{...defaultTune(),payloadKg,aeroMode}};
 const init=initialSimulation(engine);
 let state={...init,power:{...init.power,rpm:800,phase:'running',combustion:true,wantsEngine:true},bench:{...init.bench,coolant:90,oilTemp:90,thermal:{...initialCooling(90),blockTemp:96,thermostat:.55}}};
 // Same preloaded launch as runVehicleBenchmark (launch RPM + pre-boost).
 const launchRPM=Math.max(800,c.launchRPM||800);
 state={...state,power:{...state.power,rpm:launchRPM},turbo:{...state.turbo,boost:profile.boost*(c.preboost||0)}};
 const samples=[{t:0,distance:0,kmh:0,gear:1,rpm:launchRPM}];
 let t100=null,t60=null,t400=null,tTrapStart=null,finished=false,nextSample=DRAG_SAMPLE_SECONDS;
 let peakKmh=0,peakG=0,shifts=0,prevGear=1,maxRPM=0;
 const steps=Math.round(DRAG_MAX_SECONDS/DRAG_DT);
 for(let i=0;i<steps&&!finished;i++){
  const prev=state.vehicle;state=stepSimulation(state,config,DRAG_DT);
  const now=state.vehicle,t=(i+1)*DRAG_DT,kmh=now.speed*3.6;
  peakKmh=Math.max(peakKmh,kmh);peakG=Math.max(peakG,Math.abs(now.acceleration));maxRPM=Math.max(maxRPM,state.power.rpm||0);
  if(now.gear!==prevGear){shifts++;prevGear=now.gear;}
  if(t60===null&&now.speed>=KMH_60MPH/3.6)t60=crossing(prev.speed,now.speed,KMH_60MPH/3.6,t);
  if(t100===null&&now.speed>=100/3.6)t100=crossing(prev.speed,now.speed,100/3.6,t);
  if(tTrapStart===null&&now.distance>=DRAG_DISTANCE-DRAG_TRAP_SPAN)tTrapStart=crossing(prev.distance,now.distance,DRAG_DISTANCE-DRAG_TRAP_SPAN,t);
  if(t>=nextSample-1e-9&&now.distance<DRAG_DISTANCE){samples.push({t:+t.toFixed(3),distance:round(now.distance,2),kmh:round(kmh,2),gear:now.gear,rpm:Math.round(state.power.rpm||0)});nextSample+=DRAG_SAMPLE_SECONDS;}
  if(t400===null&&now.distance>=DRAG_DISTANCE){
   t400=crossing(prev.distance,now.distance,DRAG_DISTANCE,t);
   const frac=clamp((DRAG_DISTANCE-prev.distance)/Math.max(1e-9,now.distance-prev.distance),0,1);
   const vFinish=prev.speed+(now.speed-prev.speed)*frac;
   samples.push({t:+t400.toFixed(3),distance:DRAG_DISTANCE,kmh:round(vFinish*3.6,2),gear:now.gear,rpm:Math.round(state.power.rpm||0)});
   finished=true;
  }
 }
 if(!finished||t400===null)return {valid:false,key:entry.key,name:entry.name,reason:'did-not-finish'};
 const trapKmh=tTrapStart!==null&&t400>tTrapStart?DRAG_TRAP_SPAN/(t400-tTrapStart)*3.6:null;
 let trapStartSpeed=null;
 return {
  valid:true,key:entry.key,profileId:profile.id,name:entry.name,
  zeroTo60mph:round(t60,3),zeroTo100:round(t100,3),
  quarterSeconds:round(t400,3),trapKmh:round(trapKmh,2),
  peakKmh:round(peakKmh,2),peakG:round(peakG,2),shifts,maxRPM:Math.round(maxRPM),
  samples,payloadKg,aeroMode,
 };
}

// Interpolate the recorded time series for the live lane playback.
export function sampleAt(result,t){
 const samples=result?.samples||[];
 if(!samples.length)return {t:0,distance:0,kmh:0,gear:1,rpm:0};
 const time=Math.max(0,Number.isFinite(+t)?+t:0),last=samples[samples.length-1];
 if(time>=last.t)return last;
 let lo=0,hi=samples.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(samples[mid].t<=time)lo=mid;else hi=mid;}
 const a=samples[lo],b=samples[hi],f=(time-a.t)/Math.max(1e-9,b.t-a.t);
 return {t:time,distance:a.distance+(b.distance-a.distance)*f,kmh:a.kmh+(b.kmh-a.kmh)*f,gear:a.gear,rpm:a.rpm+(b.rpm-a.rpm)*f};
}

export function runDragBattle(aKey,bKey,opts={}){
 const a=runDrag(aKey,opts),b=runDrag(bKey,opts);
 if(!a.valid||!b.valid)return {valid:false,a,b,winner:null,reason:!a.valid?'a':'b'};
 const deltaSeconds=round(b.quarterSeconds-a.quarterSeconds,3);
 const deltaZeroTo100=round((b.zeroTo100??0)-(a.zeroTo100??0),3);
 const deltaTrapKmh=round((b.trapKmh??0)-(a.trapKmh??0),2);
 const winner=deltaSeconds===0?null:deltaSeconds>0?'a':'b';
 const duration=Math.max(a.quarterSeconds,b.quarterSeconds);
 return {valid:true,a,b,winner,winnerKey:winner==='a'?a.key:winner==='b'?b.key:null,
  deltaSeconds,absDeltaSeconds:Math.abs(deltaSeconds),deltaZeroTo100,deltaTrapKmh,
  duration:round(duration,3),result:winner==='a'?a:b};
}
