// v3.11.0 — pure offline exhaust renderer and drive-sweep scenario builder.
// Mirrors the Web Audio graph in audio.js (rich bank periodic waves, five formant
// bands, overrun path, intake/noise, soft clip, glue compressor, master gain)
// sample-by-sample so tests and sample generators can verify continuity:
//   idle → full throttle → lift-off (overrun) → shift → re-accel → stop → vehicle switch.
// No DOM, no Web Audio objects: importable in Node unit tests.
import {audioParams,softClip,masterGain,exhaustCharacter,firingSchedule,richExhaustHarmonics} from '../../audio/model/index.js';
import {initialSimulation,stepSimulation} from '../../core/sim/simulation.js';
import {defaultTune} from '../../core/sim/bench.js';
import {findVehicle,vehicleEngine} from '../../core/data/vehicleProfiles.js';
import {getSpec} from '../../core/sim/consumption.js';

const TABLE=1024;
// Precompute the per-bank periodic waveform tables (the same rich samples the live graph uses).
export function buildBankTables(engine,vehicleId='',banks=null){
 let list=banks;
 if(!list||!list.length){
  const sched=firingSchedule(engine),ids=[...new Set(sched.map(e=>e.bank))];
  list=ids.length>1?[ids[0],ids[1]]:[null];
 }
 return list.map(bank=>{
  // Same band-limited harmonic set the live PeriodicWave oscillator plays (inverse DFT of
  // richExhaustHarmonics), so the offline render matches the browser graph tone-for-tone.
  const h=richExhaustHarmonics(engine,{bank,vehicleId});
  const table=new Float32Array(TABLE);let peak=0;
  for(let i=0;i<TABLE;i++){let v=0;for(let k=1;k<=h.harmonics;k++){const w=2*Math.PI*k*i/TABLE;v+=h.real[k]*Math.cos(w)+h.imag[k]*Math.sin(w);}table[i]=v;peak=Math.max(peak,Math.abs(v));}
  if(peak>0)for(let i=0;i<TABLE;i++)table[i]/=peak;
  return {bank,table};
 });
}
const biquadCoeffs=(type,f0,Q,sr)=>{
 const w0=2*Math.PI*Math.max(10,Math.min(sr*.45,f0))/sr,cw=Math.cos(w0),sw=Math.sin(w0),alpha=sw/(2*Math.max(.1,Q));
 let b0,b1,b2,a0,a1,a2;
 if(type==='lowpass'){b0=(1-cw)/2;b1=1-cw;b2=(1-cw)/2;a0=1+alpha;a1=-2*cw;a2=1-alpha;}
 else if(type==='highpass'){b0=(1+cw)/2;b1=-(1+cw);b2=(1+cw)/2;a0=1+alpha;a1=-2*cw;a2=1-alpha;}
 else {b0=alpha;b1=0;b2=-alpha;a0=1+alpha;a1=-2*cw;a2=1-alpha;}
 return {b0:b0/a0,b1:b1/a0,b2:b2/a0,a1:a1/a0,a2:a2/a0};
};
class Biquad {
 constructor(){this.x1=0;this.x2=0;this.y1=0;this.y2=0;this.c=null;}
 set(type,f0,Q,sr){this.c=biquadCoeffs(type,f0,Q,sr);}
 run(x){const c=this.c;if(!c)return x;const y=c.b0*x+c.b1*this.x1+c.b2*this.x2-c.a1*this.y1-c.a2*this.y2;this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y;return y;}
}
// Build audioParams control frames from a real physics drive sweep for a powertrain.
// timeline: [{seconds, throttle, brake, selector, label}] — each segment is integrated with the real
// 10 ms stepSimulation and sampled into frames. Mirrors useEngineLab's audio.update call.
export function sweepExhaustScenario({vehicleId,engine=null,sampleDt=.01,volume=.55,space={room:'street',boost:1},exhaust={preset:'stock',popIntensity:.35,balance:.5},timeline}){
 const v=vehicleId?findVehicle(vehicleId):null;
 const eng=v?vehicleEngine(v):engine;
 const spec=getSpec(eng);
 const targetId=v?.id||'';
 let s=initialSimulation(eng);
 const baseConfig={engine:eng,ignition:true,targetRPM:spec.maxRPM,tune:{...defaultTune(),payloadKg:v?75:0},
  selector:v?'D':(eng.radial||eng.id==='marine100'?'N':'N'),mode:'auto',load:.2,
  turboType:v?v.induction:'none',boostLimit:v?v.boost:0};
 const frames=[];
 let t=0,thr=0,label='';
 const push=()=>{
  const ps=!!spec.vehicleProfile?.powerSplit;
  const motorKW=ps?(s.vehicle.motorAssistKW+(s.vehicle.regenKW||0)):s.power.motorKW;
  const motorRPM=ps?Math.max(0,s.vehicle.shaftRPM||(s.vehicle.wheelRPM||0)*8):Math.max(0,s.power.motorRPM||0);
  const load=(s.power.rpm>spec.idleRPM+400&&thr<.02&&!s.power.combustion)?0:s.power.combustion?Math.max(thr,Math.min(1,(s.rates?.manifoldBar??1)-.35)*.55):thr;
  const p=audioParams({engine:eng,vehicleId:targetId,rpm:Math.max(1,s.power.rpm),throttle:thr,load,manifoldBar:s.rates.manifoldBar,combustion:s.power.combustion,fuelCut:s.power.fuelCut,knock:s.bench.knock,boost:s.turbo.boost,turboShaftRPM:s.turbo.shaftRPM,motorKW,motorRPM,regenKW:s.vehicle.regenKW,exhaustPreset:exhaust.preset,popIntensity:exhaust.popIntensity,balance:exhaust.balance,room:space.room,volumeBoost:space.boost});
  frames.push({t,p,throttle:thr,brake:s.vehicle.speed>=0?undefined:undefined,combustion:s.power.combustion,fuelCut:s.power.fuelCut,rpm:s.power.rpm,speed:s.vehicle.speed,label});
 };
 for(const seg of timeline){
  const steps=Math.max(1,Math.round(seg.seconds/sampleDt));
  thr=seg.throttle??0;label=seg.label||seg.id||'';
  const config={...baseConfig,throttle:thr,brake:seg.brake??0,selector:seg.selector??baseConfig.selector};
  for(let i=0;i<steps;i++){s=stepSimulation(s,config,sampleDt);t+=sampleDt;push();}
 }
 return {frames,sampleDt,engine:eng,vehicleId:targetId,vehicleProfile:v,volume,finalState:s};
}
// Render a control-rate frame list into a mono Float32Array through the v3.11 chain.
export function renderExhaustOffline({frames,sampleDt=.01,tables,engine,vehicleId='',sampleRate=22050,volume=.55,boost=1,drive=1.35}={}){
 const n=Math.max(1,Math.round((frames.length-1)*sampleDt*sampleRate))+1;
 const out=new Float32Array(n);
 const tbs=tables||buildBankTables(engine,vehicleId);
 const two=tbs.length>1;
 const cur={...frames[0].p};
 const target0=frames[0].p;
 const smoothTo=(k,tg,dt,tau)=>{if(!Number.isFinite(tg))return;if(!Number.isFinite(cur[k])){cur[k]=tg;return;}const a=1-Math.exp(-dt/tau);cur[k]+=(tg-cur[k])*a;};
 cur.exhaustBusMix=target0.running?.82+.18*target0.load:0;
 cur.driveGain=Math.min(2.4,target0.tuningDrive??1)*(1+.22*((target0.volumeBoost??1)-1));
 cur.boost=target0.volumeBoost??1;cur.volFactor=.78+.22*Math.sqrt(Math.max(0,Math.min(1,target0.combustion?.55:0)));
 const flt={body:new Biquad(),punch:new Biquad(),growl:new Biquad(),presence:new Biquad(),lowBody:new Biquad(),howl:new Biquad(),overrun:new Biquad(),sub:new Biquad(),noise:new Biquad(),intake:new Biquad()};
 const phases=tbs.map(()=>0);
 let seed=0x1234567;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return (seed/4294967296)*2-1;};
 let env=0,gr=1,volumeFactor=.78+.22*Math.sqrt(Math.max(0,Math.min(1,target0.combustion?.55:0)));
 const combs=[{buf:new Float32Array(Math.floor(sampleRate*.041)),i:0},{buf:new Float32Array(Math.floor(sampleRate*.067)),i:0}];
 let frameIndex=-1;
 for(let i=0;i<n;i++){
  const t=i/sampleRate;
  const fi=Math.min(frames.length-1,Math.floor(t/sampleDt));
  const f=frames[fi];const target=f.p;
  if(fi!==frameIndex){frameIndex=fi;}
  const dt=1/sampleRate;
  smoothTo('cycleHz',target.cycleHz,dt,.045);smoothTo('rpm',target.rpm,dt,.06);smoothTo('load',target.load,dt,.08);smoothTo('throttle',target.throttle,dt,.08);
  smoothTo('lopeDepth',target.lopeDepth||0,dt,.1);
  for(const k of ['sourceGain','exhaustGain','punchGain','growlGain','presenceGain','lowBodyGain','howlGain','overrunGain'])smoothTo(k,target[k],dt,.085);
  smoothTo('exhaustBusMix',target.running?.82+.18*target.load:0,dt,.11);
  for(const k of ['cutoffHz','midBassHz','growlHz','presenceHz','lowBodyHz','howlHz','overrunHz','intakeHz','rumbleGain','noiseGain','filterQ','midBassQ','growlQ','presenceQ','lowBodyQ','howlQ'])smoothTo(k,target[k],dt,.09);
  smoothTo('reverbWet',target.reverbWet||0,dt,.15);
  smoothTo('driveGain',Math.min(2.4,target.tuningDrive??1)*(1+.22*((target.volumeBoost??1)-1)),dt,.12);
  smoothTo('boost',target.volumeBoost??1,dt,.12);
  smoothTo('volFactor',.78+.22*Math.sqrt(Math.max(0,Math.min(1,Math.max(target.throttle,target.combustion?.55:0)))),dt,.08);
  flt.sub.set('highpass',36,.7,sampleRate);
  flt.body.set('lowpass',cur.cutoffHz,cur.filterQ,sampleRate);
  flt.punch.set('bandpass',cur.midBassHz,cur.midBassQ,sampleRate);
  flt.growl.set('bandpass',cur.growlHz,cur.growlQ,sampleRate);
  flt.presence.set('bandpass',cur.presenceHz||340,cur.presenceQ||1,sampleRate);
  flt.lowBody.set('bandpass',cur.lowBodyHz,cur.lowBodyQ,sampleRate);
  flt.howl.set('bandpass',cur.howlHz,cur.howlQ,sampleRate);
  flt.overrun.set('bandpass',cur.overrunHz,.9,sampleRate);
  flt.noise.set('bandpass',140+cur.rpm*.045+cur.load*260,.8,sampleRate);
  flt.intake.set('bandpass',cur.intakeHz,.9,sampleRate);
  let osc=0;
  if(two){
   for(let b=0;b<2;b++){const tbl=tbs[b].table;const idx=phases[b]*tbl.length,lo=Math.floor(idx)%tbl.length,hi=(lo+1)%tbl.length,fr=idx-Math.floor(idx);osc+=(tbl[lo]+(tbl[hi]-tbl[lo])*fr)*.46;phases[b]=(phases[b]+cur.cycleHz/sampleRate)%1;}
  }else{
   const tbl=tbs[0].table;const idx=phases[0]*tbl.length,lo=Math.floor(idx)%tbl.length,hi=(lo+1)%tbl.length,fr=idx-Math.floor(idx);osc+=(tbl[lo]+(tbl[hi]-tbl[lo])*fr)*.64;phases[0]=(phases[0]+cur.cycleHz/sampleRate)%1;
  }
  osc*=cur.sourceGain;
  const lope=cur.lopeDepth>0?1+cur.lopeDepth*(.6*Math.sin(2*Math.PI*cur.lopeRateHz*t)+.28*Math.sin(2*Math.PI*cur.lopeRateHz*2.37*t+1.7)+.12*Math.sin(2*Math.PI*cur.lopeRateHz*5.1*t+.4)):1;
  const rum=cur.rumbleGain>0?((phases[0]*2%2)-1)*cur.rumbleGain*.5:0;
  const srcAll=osc*lope+rum;
  const white=rnd();
  let mix=0;
  mix+=flt.body.run(srcAll)*cur.exhaustBusMix;
  mix+=flt.punch.run(srcAll)*cur.punchGain;
  mix+=flt.growl.run(srcAll)*cur.growlGain;
  mix+=flt.presence.run(srcAll)*(cur.presenceGain||0);
  mix+=flt.lowBody.run(srcAll)*cur.lowBodyGain;
  mix+=flt.howl.run(srcAll)*cur.howlGain;
  mix+=flt.overrun.run(srcAll)*cur.overrunGain*.9;
  mix+=flt.noise.run(white)*cur.noiseGain;
  mix+=flt.intake.run(white)*cur.intakeGain;
  let wet=0;
  for(const c of combs){const o=c.buf[c.i];c.buf[c.i]=mix+o*.78;c.i=(c.i+1)%c.buf.length;wet+=o;}
  mix+=wet*cur.reverbWet*.5;
  let y=flt.sub.run(mix);
  const x=Math.max(-1,Math.min(1,y*cur.driveGain));
  y=softClip(x,drive);
  const lvl=Math.abs(y);
  env+=(lvl-env)*(lvl>env?.25:.015);
  const th=Math.pow(10,-16/20);let g=1;
  if(env>th){const over=20*Math.log10(env/th);const comp=over*(1-1/9);g=Math.pow(10,-comp/20);}
  gr=Math.min(g,gr*.99+.01*g);
  y*=gr*2.05*masterGain(volume*cur.volFactor,1)*Math.max(1,Math.min(2,cur.boost));
  if(!Number.isFinite(y))y=0;
  out[i]=Math.max(-1,Math.min(1,y));
 }
 return out;
}
// Helper metrics for tests/reports.
export function signalStats(samples){
 let peak=0,sum=0,sumSq=0,nan=0,maxJump=0,prev=0;
 for(let i=0;i<samples.length;i++){const v=samples[i];if(!Number.isFinite(v))nan++;else{peak=Math.max(peak,Math.abs(v));sum+=v;sumSq+=v*v;if(i>0)maxJump=Math.max(maxJump,Math.abs(v-prev));prev=v;}}
 const n=Math.max(1,samples.length);
 return {samples:samples.length,peak:+peak.toFixed(4),rms:+Math.sqrt(sumSq/n).toFixed(5),mean:+(sum/n).toFixed(5),maxJump:+maxJump.toFixed(4),nan};
}
// Sliding-window RMS over `windowMs` windows → used to prove no silent drop-outs on lift-off.
export function windowRms(samples,sampleRate,windowMs=50){
 const w=Math.max(1,Math.floor(sampleRate*windowMs/1000)),out=[];
 for(let i=0;i+w<=samples.length;i+=w){let s=0;for(let j=0;j<w;j++){const v=samples[i+j];s+=v*v;}out.push({t:+(i/sampleRate).toFixed(3),rms:+Math.sqrt(s/w).toFixed(5)});}
 return out;
}
// Energy share of the rendered signal in arbitrary bands via a Hann-windowed FFT.
export function bandShares(samples,sampleRate,bands=[{id:'low',lo:40,hi:220},{id:'mid',lo:220,hi:800},{id:'growl',lo:800,hi:3500}]){
 const n=samples.length;let N=1;while(N<n)N*=2;
 const re=new Float64Array(N),im=new Float64Array(N);
 for(let i=0;i<n;i++){const w=.5-.5*Math.cos(2*Math.PI*i/(n-1));re[i]=samples[i]*w;}
 // iterative radix-2 FFT
 for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=re[i];re[i]=re[j];re[j]=t;}}
 for(let len=2;len<=N;len<<=1){const ang=-2*Math.PI/len,wr=Math.cos(ang),wi=Math.sin(ang);for(let i=0;i<N;i+=len){let cr=1,ci=0;for(let k=0;k<len/2;k++){const ur=re[i+k],ui=im[i+k],vr=re[i+k+len/2]*cr-im[i+k+len/2]*ci,vi=re[i+k+len/2]*ci+im[i+k+len/2]*cr;re[i+k]=ur+vr;im[i+k]=ui+vi;re[i+k+len/2]=ur-vr;im[i+k+len/2]=ui-vi;const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr;}}}
 const res={};let total=0;
 for(const b of bands){let e=0;for(let k=1;k<N/2;k++){const f=k*sampleRate/N;if(f>=b.lo&&f<b.hi)e+=re[k]*re[k]+im[k]*im[k];}res[b.id]=e;total+=e;}
 for(const b of bands)res[b.id]=+(res[b.id]/(total||1)).toFixed(4);
 return res;
}
export {exhaustCharacter};
