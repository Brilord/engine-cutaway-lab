// v4.2.0 run replay recorder & stats-card model (pure). A run is sampled at 20 Hz into a
// bounded frame buffer; playback re-drives gauges, charts and the 3D scene from the frames.
export const REPLAY=Object.freeze({sampleSeconds:.05,maxFrames:3600,maxSeconds:180,chartPoints:140});

export function createReplay(){
 return {frames:[],duration:0,full:false,sampleSeconds:REPLAY.sampleSeconds};
}
// Project a live solver snapshot + config into one compact replay frame.
export function makeReplayFrame(s,c,time){
 const v=s?.vehicle||{},p=s?.power||{},o=s?.output||{},r=s?.rates||{},b=s?.bench||{},mf=s?.meter||{},f=s?.fuel||{};
 return {
  t:+(Number(time)||0).toFixed(3),rpm:Math.round(p.rpm||0),speedKmh:+((Math.abs(v.speed||0))*3.6).toFixed(2),
  gear:v.gear||1,selector:c?.selector||'D',throttle:+(clamp01(c?.throttle)).toFixed(3),brake:+(clamp01(c?.brake)).toFixed(3),
  clutch:+(clamp01(c?.clutch)).toFixed(3),combustion:!!p.combustion,fuelCut:!!p.fuelCut,
  kw:+(o.kw||0).toFixed(2),hp:+(o.hp||0).toFixed(2),torque:+(o.torque||0).toFixed(2),boost:+((s?.turbo?.boost||0)).toFixed(3),
  fuelLph:+(r.fuelLph||0).toFixed(3),fuelUsedL:+(f.usedL??mf.fuelL??0).toFixed(5),fuelLevelL:+(f.levelL??0).toFixed(4),
  distanceM:+(f.distanceM??v.distance??0).toFixed(2),coolant:+(b.coolant??25).toFixed(2),blockTemp:+(b.thermal?.blockTemp??b.coolant??25).toFixed(2),
  oilTemp:+(b.oilTemp??b.coolant??25).toFixed(2),exhaust:+(b.exhaust??25).toFixed(1),
  motorKW:+(p.motorKW||0).toFixed(2),regenKW:+(p.regenKW||0).toFixed(2),soc:+(p.soc||0).toFixed(2),drsActive:!!p.drsActive,ersMode:s?.ers?.mode||null,deployWh:+(s?.ers?.deployWh||0).toFixed(2),harvestWh:+(s?.ers?.harvestWh||0).toFixed(2),
  zeroTo100:Number.isFinite(v.zeroTo100)?+v.zeroTo100.toFixed(3):null,
 };
}
const clamp01=v=>{const n=Number(v);return Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;};

// Append a frame. Sampling is throttled to REPLAY.sampleSeconds and the buffer is bounded.
export function recordReplayFrame(replay,frame){
 if(!replay||!frame)return replay;
 const last=replay.frames[replay.frames.length-1];
 if(last&&frame.t-last.t<REPLAY.sampleSeconds-.002)return replay;
 if(replay.frames.length>=REPLAY.maxFrames){replay.full=true;return replay;}
 replay.frames.push(frame);
 replay.frames.sort((a,b)=>a.t-b.t);
 replay.duration=frame.t;
 return replay;
}
// Nearest frame at time t (linear interpolation of continuous channels is unnecessary for
// a 20 Hz buffer; nearest keeps every value a real recorded sample).
export function replayFrameAt(replay,time){
 const frames=replay?.frames||[];
 if(!frames.length)return null;
 const t=Math.max(frames[0].t,Math.min(frames[frames.length-1].t,Number(time)||0));
 let lo=0,hi=frames.length-1;
 while(lo<hi){const mid=(lo+hi)>>1;if(frames[mid].t<t)lo=mid+1;else hi=mid;}
 const a=frames[Math.max(0,lo-1)],b=frames[lo];
 return Math.abs(a.t-t)<=Math.abs(b.t-t)?a:b;
}
export function replayDuration(replay){const f=replay?.frames||[];return f.length?f[f.length-1].t-f[0].t:0;}
export function clearReplay(replay){if(replay){replay.frames=[];replay.duration=0;replay.full=false;}return replay;}

// Monitor history (60-point rolling sparklines) reconstructed from the replay up to time t.
export function replayMonitorHistory(replay,time,count=60){
 const frames=replay?.frames||[],dur=replayDuration(replay),t=Number(time)||0,first=frames[0]?.t||0;
 if(!frames.length)return [];
 const span=Math.max(dur,1),from=Math.max(0,t-span);
 const out=[];
 for(let i=0;i<count;i++){
  const tt=from+(t-from)*(i/Math.max(1,count-1));
  const f=replayFrameAt({frames},tt)||frames[0];
  out.push({time:t-i,tt,rpm:f.rpm,hp:f.hp,fuel:f.fuelLph,oxygen:0,torque:f.torque,speed:f.speedKmh,gear:f.gear,wheelKW:0,regenKW:f.regenKW,slip:0,pressure:0,bsfc:0,bmep:0,coolant:f.coolant,blockTemp:f.blockTemp,radiatorOutlet:f.coolant,heatKW:0,rejectedKW:0,pumpLpm:0,fan:0,oilPressure:0,throttle:f.throttle});
 }
 return out;
}
// Build a snapshot-shaped object from a replay frame so existing gauges/HUDs/3D scene can
// render it without knowing it is playback.
export function buildReplaySnapshot(frame,{engine=null,spec=null,base={}}={}){
 if(!frame)return base;
 const speedMs=(frame.speedKmh||0)/3.6;
 const power=base.power||{},vehicle=base.vehicle||{},bench=base.bench||{},fuel=base.fuel||{},rates=base.rates||{},meter=base.meter||{},turbo=base.turbo||{},output=base.output||{};
 const combustion=!!frame.combustion&&(frame.rpm>0||frame.kw>0);
 return {...base,
  power:{...power,rpm:frame.rpm,phase:combustion?'running':(frame.rpm>0?'running':'standby'),combustion,fuelCut:!!frame.fuelCut,
   motorKW:frame.motorKW||0,regenKW:frame.regenKW||0,soc:frame.soc??power.soc??65,drsActive:!!frame.drsActive},
  output:{...output,kw:frame.kw,hp:frame.hp,torque:frame.torque,availableKW:frame.kw},
  vehicle:{...vehicle,speed:speedMs,gear:frame.gear||vehicle.gear||1,distance:frame.distanceM??vehicle.distance??0,zeroTo100:frame.zeroTo100??null,shiftTime:0,acceleration:0,wheelKW:frame.kw*.88},
  rates:{...rates,fuelLph:frame.fuelLph||0,hp:frame.hp,torque:frame.torque,boost:frame.boost||0},
  bench:{...bench,coolant:frame.coolant??bench.coolant??25,oilTemp:frame.oilTemp??bench.oilTemp??25,exhaust:frame.exhaust??bench.exhaust??25,
   thermal:{...(bench.thermal||{}),coolant:frame.coolant??25,blockTemp:frame.blockTemp??frame.coolant??25,radiatorOutlet:bench.thermal?.radiatorOutlet??frame.coolant??25}},
  fuel:{...fuel,levelL:frame.fuelLevelL??fuel.levelL??0,usedL:frame.fuelUsedL??fuel.usedL??0,distanceM:frame.distanceM??fuel.distanceM??0,capacityL:fuel.capacityL??0},
  turbo:{...turbo,boost:frame.boost||0},meter:{...meter,fuelL:frame.fuelUsedL??meter.fuelL??0},
 };
}
// Summary + chart series for the shareable PNG stats card.
export function statsCardModel({replay,engine,spec,vehicleName,transmissionName,lap=null}={}){
 const frames=replay?.frames||[];
 const peak=frames.reduce((a,f)=>({kw:Math.max(a.kw,f.kw||0),torque:Math.max(a.torque,f.torque||0),rpm:Math.max(a.rpm,f.rpm||0)}),{kw:0,torque:0,rpm:0});
 const topSpeed=frames.reduce((m,f)=>Math.max(m,f.speedKmh||0),0);
 let zeroTo100=null;
 for(let i=1;i<frames.length;i++){
  const a=frames[i-1],b=frames[i];
  if(a.speedKmh<100&&b.speedKmh>=100){
   const k=(100-a.speedKmh)/Math.max(.01,b.speedKmh-a.speedKmh);
   zeroTo100=+(a.t+(b.t-a.t)*k-(frames[0]?.t||0)).toFixed(2);break;
  }
 }
 const first=frames[0],last=frames[frames.length-1];
 const fuelUsedL=last?Math.max(0,last.fuelUsedL-(first?.fuelUsedL||0)):0;
 const distanceKm=last?Math.max(0,(last.distanceM-(first?.distanceM||0))/1000):0;
 const kmPerL=fuelUsedL>.0001&&distanceKm>.001?distanceKm/fuelUsedL:null;
 // Down-sample the series for the card's compact charts.
 const step=Math.max(1,Math.ceil(frames.length/REPLAY.chartPoints));
 const series=frames.filter((_,i)=>i%step===0||i===frames.length-1).map(f=>({t:+(f.t-(first?.t||0)).toFixed(2),speed:f.speedKmh,rpm:f.rpm,kw:f.kw,torque:f.torque}));
 const duration=last&&first?last.t-first.t:0;
 return {engineName:engine?.name||'Engine',engineId:engine?.id||'',vehicleName:vehicleName||'',transmissionName:transmissionName||'',
  peakKW:+peak.kw.toFixed(1),peakHP:+(peak.kw/.745699872).toFixed(1),peakTorque:+peak.torque.toFixed(1),maxRPM:Math.round(peak.rpm),
  topSpeedKmh:+topSpeed.toFixed(1),zeroTo100,fuelUsedL:+fuelUsedL.toFixed(3),distanceKm:+distanceKm.toFixed(3),kmPerL:kmPerL==null?null:+kmPerL.toFixed(2),
  duration:+duration.toFixed(2),frames:frames.length,series,
  // v4.5.0 time-attack lap data (null when no lap was completed in this run)
  lap:lap&&Number.isFinite(+lap.lapTime)?lap:null,
  hybrid:!!(engine?.hybrid||engine?.ev),parallel:!!spec?.hybridProfile?.parallel,ersDeployedWh:last?.deployWh??null,ersHarvestedWh:last?.harvestWh??null};
}
