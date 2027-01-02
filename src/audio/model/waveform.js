// 모듈: audio/model/waveform — 책임: 배기 파형 샘플·고조파·리치 파형/스펙트럼(순수). 의존: core, audio/model/firing, audio/model/character.
import {clamp} from '../../core/math/physicsMath.js';
import {MAX_HARMONICS,toneProfile,firingSchedule,pulseShape} from './firing.js';
import {exhaustCharacter} from './character.js';
import {TURBO_AUDIO,isForcedInductionEngine} from './turboTone.js';
import {getSpec} from '../../core/sim/consumption.js';

// One-period time-domain exhaust waveform for a bank (or the full engine).
export function exhaustSamples(engine,{bank=null,samples=512}={}){
 const profile=toneProfile(engine),cyc=profile.cycleDeg;
 const sched=firingSchedule(engine).filter(e=>bank===null||e.bank===bank);
 const ev=sched.length?sched:firingSchedule(engine).slice(0,1);
 const out=new Float32Array(samples);
 for(let i=0;i<samples;i++){
  const ang=i/samples*cyc;let v=0;
  for(const e of ev){let d=ang-e.phaseDeg;if(d<0)d+=cyc;v+=pulseShape(d,cyc,profile);}
  out[i]=v;
 }
 // Odd-cylinder / boxer half-order rumble: a small crankshaft-rate (cycle
 // fundamental) component that the even pulse train alone would cancel.
 if(profile.rumble>0){
  for(let i=0;i<samples;i++){const th=2*Math.PI*i/samples;out[i]+=profile.rumble*Math.sin(th);}
 }
 let mean=0;for(let i=0;i<samples;i++)mean+=out[i];mean/=samples;
 let peak=0;for(let i=0;i<samples;i++){out[i]-=mean;peak=Math.max(peak,Math.abs(out[i]));}
 if(peak>0)for(let i=0;i<samples;i++)out[i]/=peak;
 return out;
}
// Harmonic coefficients for Web Audio PeriodicWave (index 0 = DC = 0).
export function exhaustHarmonics(engine,{bank=null,harmonics=MAX_HARMONICS}={}){
 const N=512,H=Math.min(MAX_HARMONICS,Math.max(1,harmonics)),wt=exhaustSamples(engine,{bank,samples:N});
 const real=new Float32Array(H+1),imag=new Float32Array(H+1);
 for(let h=1;h<=H;h++){
  let a=0,b=0;const w=2*Math.PI*h/N;
  for(let i=0;i<N;i++){const s=wt[i];a+=s*Math.cos(w*i);b+=s*Math.sin(w*i);}
  real[h]=a*2/N;imag[h]=b*2/N;
 }
 return {real,imag,harmonics:H};
}
// Spectral fingerprint used by tests and the tone selector: relative magnitudes
// of the first harmonics of the bank (or full-engine) waveform.
export function harmonicSpectrum(engine,{bank=null,harmonics=16}={}){
 const {real,imag,harmonics:H}=exhaustHarmonics(engine,{bank,harmonics});
 const mag=[];for(let h=1;h<=H;h++)mag.push(Math.hypot(real[h],imag[h]));
 const total=mag.reduce((s,x)=>s+x,0)||1;
 return mag.map(x=>+(x/total).toFixed(4));
}
// Asymmetric exhaust pulse: fast blow-down attack, long pressure tail, a delayed quarter-wave
// tailpipe reflection and the Helmholtz muffler ring. `char` shapes the hardness/reflection.
function richPulseShape(d,cyc,profile,char){
 let x=d%cyc;if(x<0)x+=cyc;
 const rise=Math.max(.15,profile.riseDeg*(char.attack||1)*.62);
 const decay=Math.max(.5,profile.decayDeg*.52);
 const spacing=profile.spacingDeg||cyc;
 const attack=1-Math.exp(-x/rise);
 const body=attack*(.78*Math.exp(-x/decay)+.22*Math.exp(-x/(decay*2.6)));
 // sharp blow-down pressure spike right at exhaust-valve opening (adds metallic rasp/howl harmonics)
 const spike=(char.howl>1.05?Math.min(.42,(char.howl-1)*.95):.16)*Math.exp(-x/Math.max(.2,spacing*.045));
 const refDelay=spacing*.82;
 let refl=0;
 if(x>refDelay){const xr=x-refDelay;refl=(char.reflection||.2)*(1-Math.exp(-xr/(rise*1.3)))*Math.exp(-xr/(decay*1.55));}
 const ring=Math.sin(2*Math.PI*x/profile.ringDeg+.6);
 const edge=profile.ringDepth*ring*(char.crackle||1);
 return (body+spike)*(1+edge)+refl;
}
// One-period rich exhaust waveform for a bank (or the whole engine), including per-cylinder
// amplitude/phase variation (engine "lumpiness"), low backpressure throb and half-order rumble.
export function richExhaustSamples(engine,{bank=null,samples=512,vehicleId=''}={}){
 const profile=toneProfile(engine),cyc=profile.cycleDeg,char=exhaustCharacter(engine,vehicleId);
 const all=firingSchedule(engine);
 const ev=all.filter(e=>bank===null||e.bank===bank);
 const use=ev.length?ev:all.slice(0,1);
 const out=new Float32Array(samples);
 const quirky=clamp(char.quirky||0,0,.1);
 for(let i=0;i<samples;i++){
  const ang=i/samples*cyc;let v=0;
  for(const e of use){
   // Per-cylinder trim: deterministic tiny timing/energy differences between cylinders.
   const trim=1+quirky*.5*Math.sin(e.cylinder*2.399+1.1)*2;
   const jitter=cyc/720*.9*Math.sin(e.cylinder*1.618+.7); // ±~0.9 crank°
   let d=ang-(e.phaseDeg+jitter);if(d<0)d+=cyc;
   v+=trim*richPulseShape(d,cyc,profile,char);
  }
  out[i]=v;
 }
 // Low backpressure throb at the cycle fundamental (30–120 Hz range at road rpm) — the chesty
 // low-mid "thump" of the exhaust, and half-order rumble for odd-cylinder/boxer/crossplane.
 const throb=char.lowThrob||0;
 const heavy=(char.lowBody-1);
 for(let i=0;i<samples;i++){
  const th=2*Math.PI*i/samples;
  out[i]+=throb*.6*(1+.6*Math.abs(heavy))*(.55*Math.sin(th+.3)+.6*Math.sin(2*th+.9)+.4*Math.sin(3*th+1.4)+.25*Math.sin(4*th+.2));
  if(profile.rumble>0)out[i]+=profile.rumble*(char.rumble||1)*(.5*Math.sin(th)+.2*Math.sin(2*th+.7));
 }
 let mean=0;for(let i=0;i<samples;i++)mean+=out[i];mean/=samples;
 let peak=0;for(let i=0;i<samples;i++){out[i]-=mean;peak=Math.max(peak,Math.abs(out[i]));}
 if(peak>0)for(let i=0;i<samples;i++)out[i]/=peak;
 return out;
}
// Harmonic coefficients of the rich waveform with character spectral shaping (low-body, growl,
// howl and brightness tilt). Used by the Web Audio PeriodicWave oscillator of each bank.
export function richExhaustHarmonics(engine,{bank=null,vehicleId='',harmonics=MAX_HARMONICS}={}){
 const N=512,H=clamp(Math.round(harmonics),1,MAX_HARMONICS),wt=richExhaustSamples(engine,{bank,samples:N,vehicleId});
 const char=exhaustCharacter(engine,vehicleId);
 const real=new Float32Array(H+1),imag=new Float32Array(H+1);
 // v3.17.0 phone-presence: few-cylinder engines (single, twins — wide pulse spacing) have
 // almost no upper harmonics, so their idle is pure sub-bass that phone speakers cannot play.
 // Add a spacing-based harmonic tilt so singles/twins carry an audible rasp above 200 Hz.
 const spacing=toneProfile(engine).spacingDeg||360;
 const spacingTilt=clamp((spacing-180)/420,0,1)*.8;
 // v3.17.0: diesel/marine/truck firing peaks crowd under 100 Hz — a diesel harmonic tilt lifts the
 // 100–800 Hz partials so the clatter has a defined knock on a phone speaker.
 const dieselTilt=char.id==='diesel'?.55:0;
 const tilt=clamp(.34+(char.brightness-1)*.8+spacingTilt+dieselTilt,-.1,1.3);
 const howlBoost=Math.max(0,(char.howl??1)-1);
 // v4.4.0: forced-induction engines roll off their upper harmonics faster (warm, throaty turbo voice).
 const forced=isForcedInductionEngine(engine);
 // Roll off only the upper band (~3 kHz and above at redline), so idle and low-mid body stay intact.
 const rolloffStart=clamp(Math.round(TURBO_AUDIO.harmonicRolloffHz/Math.max(1,(getSpec(engine).maxRPM||7000)/120)),TURBO_AUDIO.harmonicRolloffStart,140);
 for(let h=1;h<=H;h++){
  let a=0,b=0;const w=2*Math.PI*h/N;
  for(let i=0;i<N;i++){const s=wt[i];a+=s*Math.cos(w*i);b+=s*Math.sin(w*i);}
  a*=2/N;b*=2/N;
  // Exhaust-muffler roll-off compensation + per-character weights: low-body 1–4, growl 5–14, howl 16–256.
  const wLow=Math.exp(-(h-1)/3.2),wGrowl=Math.exp(-Math.pow((h-8)/5.2,2)),wHowl=clamp((h-10)/60,0,1);
  let g=1+(char.lowBody-1)*wLow*.9+(char.growl-1)*wGrowl*.8+(char.howl-1)*wHowl*1.2;
  g*=Math.pow(Math.max(1,h/4),tilt)*(1+howlBoost*2.2*wHowl);
  if(forced&&h>rolloffStart)g*=Math.pow(rolloffStart/h,TURBO_AUDIO.harmonicRolloffPower);
  g=clamp(g,.05,12);
  real[h]=a*g;imag[h]=b*g;
 }
 // Normalise the reconstructed peak to ±1 so PeriodicWave normalisation stays predictable.
 let peak=0;
 for(let i=0;i<N;i++){let v=0;for(let h=1;h<=H;h++){const w=2*Math.PI*h*i/N;v+=real[h]*Math.cos(w)+imag[h]*Math.sin(w);}peak=Math.max(peak,Math.abs(v));}
 const s=peak>1e-9?1/peak:1;
 for(let h=1;h<=H;h++){real[h]*=s;imag[h]*=s;}
 return {real,imag,harmonics:H};
}
