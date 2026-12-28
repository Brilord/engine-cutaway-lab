// Pure engine-sound synthesis model (v3.3.0): no DOM, no Web Audio objects.
// Turns the engine geometry (cylinder count, firing order, banks, stroke) and the
// live physics state into periodic-waveform harmonic coefficients and synthesis
// parameters. The browser audio class (audio.js) is only a player of this model.
import {cylinders} from './engine.js';
import {clamp} from './physicsMath.js';

const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
export const MAX_HARMONICS=128;
export const REFERENCE_RPM=1200;
const isDieselEngine=engine=>/diesel|truck13|marine100/i.test(engine?.id||'');
export const engineHasDieselNote=engine=>isDieselEngine(engine);

// Firing events per crankshaft revolution: 4-stroke = n/2, 2-stroke = n,
// twin-rotor Wankel = n (each rotor fires once per eccentric-shaft revolution).
export function eventsPerRevolution(engine){
 const n=engine?.order?.length||1;
 return engine?.twoStroke||engine?.rotary?n:n/2;
}
// Fundamental cycle frequency of the repeating exhaust waveform (Hz).
export function cycleFrequency(rpm,engine){
 const r=Math.max(0,finite(rpm,0));
 return r/60/(engine?.twoStroke||engine?.rotary?1:2);
}
// Mechanical firing (power-stroke) frequency in Hz: f = RPM·n/120 (4-stroke),
// RPM·n/60 (2-stroke) and RPM·n/60 for the twin-rotor rotary.
export function firingFrequency(rpm,engine){
 const r=Math.max(0,finite(rpm,0));
 const n=engine?.order?.length||1;
 const perRev=engine?.twoStroke||engine?.rotary?n:n/2;
 return r/60*perRev;
}
export function cycleDegrees(engine){return engine?.twoStroke||engine?.rotary?360:720;}
// Firing schedule in crank degrees 0..cycleDeg, in firing order.
export function firingSchedule(engine){
 const n=engine?.order?.length||1,cyc=cycleDegrees(engine);
 const cs=cylinders(engine),order=engine?.order||[1];
 return order.map((num,slot)=>{
  const c=cs.find(x=>x.number===num)||{number:num,bank:0};
  return {slot,cylinder:num,bank:c.bank,phaseDeg:slot/n*cyc};
 });
}
// Per-bank exhaust pulse pattern: the spacing of pulses that arrive at one
// exhaust manifold. Crossplane V8 banks receive uneven intervals
// (270/180/90/180°) while a flat-plane V8 alternates banks so every bank sees
// even 180° pulses; a boxer pairs two pulses per bank then a gap.
export function bankPattern(engine){
 const sched=firingSchedule(engine),cyc=cycleDegrees(engine);
 const ids=[...new Set(sched.map(e=>e.bank))];
 const banks=ids.map(bank=>{
  const phases=sched.filter(e=>e.bank===bank).map(e=>e.phaseDeg).sort((a,b)=>a-b);
  const intervals=phases.map((p,i)=>{const next=i+1<phases.length?phases[i+1]:phases[0]+cyc;return +(next-p).toFixed(3);});
  const min=Math.min(...intervals),max=Math.max(...intervals);
  return {bank,phases,intervals,irregular:max-min>1e-6,irregularity:intervals.length?+((max-min)/Math.max(1e-6,cyc/intervals.length)).toFixed(3):0};
 });
 const schedBanks=sched.map(e=>e.bank);
 const alternates=schedBanks.length>2&&schedBanks.every((b,i)=>i===0||b!==schedBanks[i-1]);
 return {banks,alternates};
}
// Acoustic pulse shape (in crank degrees) per engine architecture.
export function toneProfile(engine){
 const n=engine?.order?.length||1,twoStroke=!!engine?.twoStroke,rotary=!!engine?.rotary,diesel=isDieselEngine(engine);
 const cyc=cycleDegrees(engine),spacing=cyc/n;
 const boxer=/boxer/i.test(engine?.id||'');
 const odd=!twoStroke&&!rotary&&n>1&&n%2===1;
 return {
  cycleDeg:cyc,spacingDeg:spacing,twoStroke,rotary,diesel,
  riseDeg:Math.max(1.2,spacing*(diesel?.05:.07)),
  decayDeg:spacing*(diesel?.42:twoStroke?.5:rotary?.38:.55),
  ringDeg:spacing/(diesel?2.0:twoStroke?2.8:rotary?3.2:2.4),
  ringDepth:diesel?.55:twoStroke?.5:rotary?.45:.32,
  // Half-order rumble added for odd-cylinder 4-strokes (I3/I5/radial), boxers
  // and the coupled pairs of boxer layouts — the barrel/cross-plane growl.
  rumble:(odd||boxer||engine?.radial)?((n===3||/boxer4/i.test(engine?.id||''))?.3:n===5?.16:.2):0,
  harmonicTilt:diesel?.7:twoStroke?.45:rotary?.55:.85,
 };
}
function pulseShape(d,deg,profile){
 let x=d%deg;if(x<0)x+=deg;
 const env=(1-Math.exp(-x/profile.riseDeg))*Math.exp(-x/profile.decayDeg);
 const ring=Math.sin(2*Math.PI*x/profile.ringDeg+.6);
 return env*(1+profile.ringDepth*ring);
}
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
// Engine-independent state mapping: live physics -> synthesis parameters.
// Every output is finite and clamped so a NaN in telemetry can not reach the
// audio graph.
// Exhaust tuning presets (v3.5.0): pure parameter layers over the physics model.
// level: exhaust/rumble loudness, cutoff: brightness, pop: pop & bang map, drive: saturation.
export const EXHAUST_PRESETS={
 stock:{level:1,cutoff:1,pop:1,drive:1,noise:1},
 sport:{level:1.18,cutoff:1.16,pop:1.5,drive:1.15,noise:1.1},
 track:{level:1.42,cutoff:1.34,pop:2.2,drive:1.3,noise:1.25},
};
export const EXHAUST_TUNING_DEFAULTS=Object.freeze({preset:'stock',popIntensity:.35,balance:.5});
// Returns bounded multipliers only; unknown presets fall back to stock and non-finite input is sanitised.
export function exhaustTuning(input={}){
 const preset=EXHAUST_PRESETS[input.preset]?input.preset:'stock',base=EXHAUST_PRESETS[preset];
 const popIntensity=clamp(finite(input.popIntensity,EXHAUST_TUNING_DEFAULTS.popIntensity),0,1);
 const balance=clamp(finite(input.balance,EXHAUST_TUNING_DEFAULTS.balance),0,1);
 const exhaustScale=base.level*(.7+.6*balance);
 const mechScale=(1.3-.6*balance)*base.noise;
 const cutoffScale=base.cutoff*(.9+.2*balance);
 const popScale=popIntensity<=0?0:base.pop*popIntensity;
 const popRateScale=popIntensity<=0?0:.5+.5*base.pop*popIntensity;
 const drive=base.drive*(1+.25*(popIntensity-EXHAUST_TUNING_DEFAULTS.popIntensity));
 return {preset,popIntensity:+popIntensity.toFixed(3),balance:+balance.toFixed(3),exhaustScale:+exhaustScale.toFixed(4),mechScale:+mechScale.toFixed(4),cutoffScale:+cutoffScale.toFixed(4),popScale:+popScale.toFixed(4),popRateScale:+popRateScale.toFixed(4),drive:+drive.toFixed(3)};
}
// ===== v3.11.0 rich exhaust engine: pulse asymmetry, tailpipe reflection, per-cylinder lope, =====
// vehicle-specific exhaust character, overrun rumble/burbles, procedural room space and loudness boost.
// Character multipliers: 1.0 is the neutral architecture baseline; >1 emphasises that band/behaviour.
const CHARACTER_BASE={label:{en:'Exhaust · balanced',ko:'배기 · 밸런스'},lowBody:1,midBass:1,growl:1,howl:1,brightness:1,popBoost:1,overrun:1,burble:1,crackle:1,reflection:.2,rumble:1,lowThrob:.08,attack:1,quirky:.03};
const CHAR_DEFS={
 'elantra-n':{label:{en:'I4 turbo · crackle & bang',ko:'I4 터보 · 크래클 팝앤뱅'},lowBody:.98,midBass:1.02,growl:1.18,howl:1.24,brightness:1.10,popBoost:1.55,overrun:1.18,burble:1.45,crackle:1.6,reflection:.18,lowThrob:.10,attack:1.12,quirky:.065},
 'm340i':{label:{en:'I6 turbo · smooth metallic howl',ko:'I6 터보 · 매끄러운 메탈릭 하울'},lowBody:.94,midBass:1.04,growl:1.14,howl:1.36,brightness:1.06,popBoost:.72,overrun:1.0,burble:.68,crackle:.7,reflection:.26,lowThrob:.06,attack:1.0,quirky:.025},
 'mustang-gt':{label:{en:'V8 crossplane · deep rumble & burble',ko:'V8 크로스플레인 · 묵직한 럼블·버블링'},lowBody:1.46,midBass:1.30,growl:1.12,howl:.86,brightness:.92,popBoost:.96,overrun:1.3,burble:1.5,crackle:1.05,reflection:.22,lowThrob:.22,attack:1.05,quirky:.04},
 'chiron':{label:{en:'W16 quad-turbo · colossal low + wastegate',ko:'W16 쿼드터보 · 묵직한 저음·웨스트게이트'},lowBody:1.62,midBass:1.22,growl:1.02,howl:.84,brightness:.86,popBoost:.8,overrun:1.12,burble:.95,crackle:.85,reflection:.30,lowThrob:.26,attack:1.15,quirky:.02},
 'gt3-992':{label:{en:'Flat-6 NA · 9,000 rpm scream',ko:'플랫6 NA · 9,000 rpm 스크림'},lowBody:.86,midBass:.94,growl:1.16,howl:1.62,brightness:1.28,popBoost:.8,overrun:1.24,burble:.86,crackle:.8,reflection:.16,lowThrob:.05,attack:.88,quirky:.03},
 'g70-33t':{label:{en:'V6 twin-turbo · mid-heavy growl',ko:'V6 트윈터보 · 중역 그로울'},lowBody:1.12,midBass:1.16,growl:1.08,howl:1.0,brightness:.98,popBoost:.86,overrun:1.0,burble:.92,crackle:.95,reflection:.24,lowThrob:.14,attack:1.05,quirky:.03},
 'prius-le':{label:{en:'Hybrid · quiet stock',ko:'하이브리드 · 조용한 순정'},lowBody:.68,midBass:.78,growl:.64,howl:.58,brightness:.84,popBoost:0,overrun:.55,burble:.2,crackle:.15,reflection:.1,lowThrob:.03,attack:1.1,quirky:.015},
 'i4':{label:{en:'I4 · even-fire growl',ko:'I4 · 균등 점화 그로울'},lowBody:.96,midBass:1.02,growl:1.02,howl:1.04,brightness:1.02,reflection:.18,lowThrob:.09,quirky:.045},
 'i6':{label:{en:'I6 · smooth howl',ko:'I6 · 부드러운 하울'},lowBody:.94,midBass:1.04,growl:1.12,howl:1.26,brightness:1.08,reflection:.24,lowThrob:.06,quirky:.025},
 'v8c':{label:{en:'V8 crossplane · rumble',ko:'V8 크로스플레인 · 럼블'},lowBody:1.4,midBass:1.26,growl:1.10,howl:.9,brightness:.94,reflection:.22,lowThrob:.2,quirky:.04},
 'v8f':{label:{en:'V8 flat-plane · sharp howl',ko:'V8 플랫플레인 · 날카로운 하울'},lowBody:.95,midBass:1.02,growl:1.18,howl:1.42,brightness:1.18,reflection:.16,lowThrob:.07,quirky:.02},
 'v6':{label:{en:'V6 · broad growl',ko:'V6 · 넓은 그로울'},lowBody:1.1,midBass:1.12,growl:1.04,howl:.98,brightness:.98,reflection:.22,lowThrob:.14,quirky:.03},
 'boxer6':{label:{en:'Flat-6 · high-rev scream',ko:'플랫6 · 고회전 스크림'},lowBody:.88,midBass:.95,growl:1.16,howl:1.55,brightness:1.24,reflection:.16,lowThrob:.06,quirky:.03},
 'boxer4':{label:{en:'Flat-4 · burble',ko:'플랫4 · 버블'},lowBody:1.05,midBass:1.02,growl:1.06,howl:1.0,brightness:1.0,reflection:.18,lowThrob:.12,quirky:.05},
 'w16':{label:{en:'W16 · colossal low',ko:'W16 · 거대한 저음'},lowBody:1.55,midBass:1.2,growl:1.02,howl:.84,brightness:.88,reflection:.3,lowThrob:.24,quirky:.02},
 'diesel':{label:{en:'Diesel · heavy clatter',ko:'디젤 · 묵직한 클랫터'},lowBody:1.25,midBass:1.08,growl:.92,howl:.75,brightness:.88,reflection:.16,lowThrob:.18,quirky:.02},
 'rotary':{label:{en:'Rotary · buzzing rasp',ko:'로터리 · 링잉 라스프'},lowBody:.9,midBass:1.0,growl:1.2,howl:1.3,brightness:1.15,reflection:.14,lowThrob:.07,quirky:.015},
 'twoStroke':{label:{en:'Two-stroke · tinny ring',ko:'2행정 · 얇은 링'},lowBody:.8,midBass:.92,growl:1.12,howl:1.2,brightness:1.15,reflection:.12,lowThrob:.05,quirky:.02},
 'hybrid':{label:{en:'Hybrid · quiet stock',ko:'하이브리드 · 조용한 순정'},lowBody:.68,midBass:.78,growl:.64,howl:.58,brightness:.84,popBoost:0,overrun:.55,burble:.2,crackle:.15,reflection:.1,lowThrob:.03,attack:1.1,quirky:.015},
};
function architectureCharacterId(engine){
 const id=engine?.id||'single';
 if(CHAR_DEFS[id])return id;
 if(/diesel|truck13|marine100/i.test(id))return 'diesel';
 if(engine?.rotary)return 'rotary';
 if(engine?.twoStroke)return 'twoStroke';
 if(/boxer6/i.test(id))return 'boxer6';
 if(/boxer4/i.test(id))return 'boxer4';
 if(/hybrid/i.test(id))return 'hybrid';
 const n=engine?.order?.length||1;
 if(n>=8&&id.startsWith('w'))return 'w16';
 if(n===8)return 'v8c';
 if(n===6&&/^v/i.test(id))return 'v6';
 if(n===6)return 'i6';
 if(n===4)return 'i4';
 return 'generic';
}
// Resolve the exhaust personality for a stock vehicle or, when no vehicle is given,
// from the engine architecture (I4/I6/V8/boxer/W16/diesel/rotary...). Pure and deterministic.
export function exhaustCharacter(engine,vehicleId){
 const key=vehicleId&&CHAR_DEFS[vehicleId]?vehicleId:architectureCharacterId(engine);
 const def=CHAR_DEFS[key]||CHARACTER_BASE;
 return {...CHARACTER_BASE,...def,id:key};
}
// Procedural room / tailpipe ambience presets (v3.11): dry by default is "street" (subtle open-air).
export const EXHAUST_ROOMS={
 off:{id:'off',wet:0,preDelay:.004,decay:.18,dampHz:6000,flutter:0},
 street:{id:'street',wet:.12,preDelay:.006,decay:.34,dampHz:4200,flutter:0},
 tunnel:{id:'tunnel',wet:.30,preDelay:.018,decay:1.15,dampHz:3000,flutter:.55},
 dyno:{id:'dyno',wet:.19,preDelay:.008,decay:.58,dampHz:2400,flutter:.15},
};
export const EXHAUST_SPACE_DEFAULTS=Object.freeze({room:'street',boost:1});
// Normalise the space settings (room preset + master volume boost 1.0–2.0).
export function exhaustSpace(input={}){
 const room=EXHAUST_ROOMS[input.room]?input.room:EXHAUST_SPACE_DEFAULTS.room;
 const boost=clamp(finite(input.boost,EXHAUST_SPACE_DEFAULTS.boost),1,2);
 const r=EXHAUST_ROOMS[room];
 return {room,boost:+boost.toFixed(2),wet:+r.wet.toFixed(3),preDelay:r.preDelay,decay:r.decay,dampHz:r.dampHz,flutter:r.flutter};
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
 const tilt=clamp(.34+(char.brightness-1)*.8,-.1,.8);
 const howlBoost=Math.max(0,(char.howl??1)-1);
 for(let h=1;h<=H;h++){
  let a=0,b=0;const w=2*Math.PI*h/N;
  for(let i=0;i<N;i++){const s=wt[i];a+=s*Math.cos(w*i);b+=s*Math.sin(w*i);}
  a*=2/N;b*=2/N;
  // Exhaust-muffler roll-off compensation + per-character weights: low-body 1–4, growl 5–14, howl 16–128.
  const wLow=Math.exp(-(h-1)/3.2),wGrowl=Math.exp(-Math.pow((h-8)/5.2,2)),wHowl=clamp((h-10)/60,0,1);
  let g=1+(char.lowBody-1)*wLow*.9+(char.growl-1)*wGrowl*.8+(char.howl-1)*wHowl*1.2;
  g*=Math.pow(Math.max(1,h/4),tilt)*(1+howlBoost*2.2*wHowl);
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
// Shift-cut / ignition-cut transient: fuel cut beginning under power (upshift, quick throttle dip at
// high rpm) or a large rpm drop while on the throttle (gear change) emits a short crack/fart.
export function shiftCutEvent(previous={},next={}){
 const prevRpm=Math.max(0,finite(previous.rpm,0)),rpm=Math.max(0,finite(next.rpm,0));
 const throttle=clamp(finite(next.throttle,0),0,1),prevThrottle=clamp(finite(previous.throttle,0),0,1);
 const cut=!previous.fuelCut&&!!next.fuelCut;
 const drop=prevRpm-rpm;
 const underPower=cut&&(throttle>.3||prevThrottle>.3)&&prevRpm>1500;
 const upshift=prevRpm>1500&&drop>Math.max(700,prevRpm*.22)&&throttle>.15;
 if(!underPower&&!upshift)return {trigger:false,intensity:0,kind:'none'};
 const strength=clamp(underPower?(.35+.5*prevThrottle)*(prevRpm/7000+.25):drop/3000,.2,1);
 return {trigger:true,intensity:+strength.toFixed(3),kind:underPower?'ignition-cut':'shift-drop'};
}
// ===== v3.10.0 tone engine: exhaust/header formants, idle life, load dynamics, soft clipping =====
// Mix bands tuned for phone speakers: keep the body in the mid-bass (90–350 Hz) and
// mid-growl (500–1800 Hz) instead of spending headroom on inaudible sub-bass.
export const AUDIO_MIX=Object.freeze({subCutHz:36,midBassLow:90,midBassHigh:350,growlLow:500,growlHigh:1800});
// Resonance centres (Hz) of the muffler/header mid-bass chamber, the mid-growl chamber
// and the intake honk, derived from the engine architecture, rpm and load.
export function formantBands(engine,{rpm=1000,load=0}={}){
 const profile=toneProfile(engine);
 const r=clamp(finite(rpm,0),0,20000),l=clamp(finite(load,0),0,1),firing=firingFrequency(r,engine);
 const midBassHz=clamp(profile.diesel?104+firing*.95+r*.014+l*40:82+firing*.90+r*.010+l*35,90,350);
 const growlHz=clamp(520+r*.10+l*420+(profile.twoStroke?180:profile.rotary?110:profile.diesel?-90:0),420,1800);
 const intakeHz=clamp(170+r*.075+l*300+(profile.diesel?0:25),160,1500);
 return {firingHz:+firing.toFixed(2),midBassHz:+midBassHz.toFixed(1),growlHz:+growlHz.toFixed(1),intakeHz:+intakeHz.toFixed(1),midBassQ:profile.diesel?2.4:2.0,growlQ:profile.diesel?1.4:1.3};
}
// Idle life: a subtle cyclic lope (slow surge + faster per-cycle wobble) so a settled
// idle is never a perfectly steady drone. Deterministic (no RNG state) and bounded.
export function idleLope(engine,{rpm=800,load=0,time=0,seed=0}={}){
 const r=clamp(finite(rpm,0),0,20000),l=clamp(finite(load,0),0,1),t=finite(time,0);
 const idle=clamp(1-(r-700)/1400,0,1)*clamp(1-l*2.2,0,1);
 const depth=clamp(.11*idle,0,.12);
 const rate=.55+(engine?.order?.length||4)*.08;
 const slow=Math.sin(2*Math.PI*rate*t+seed);
 const mid=Math.sin(2*Math.PI*rate*2.37*t+1.7+seed*.5);
 const fast=Math.sin(2*Math.PI*rate*5.1*t+.4+seed*1.3);
 const wave=.6*slow+.28*mid+.12*fast;
 return {depth:+depth.toFixed(4),lope:+wave.toFixed(4),gainMod:+(1+depth*wave).toFixed(4),pitchMod:+(1+depth*.15*mid).toFixed(4),rateHz:+rate.toFixed(2)};
}
// Warm soft clipper (tanh saturation normalised so ±1 input maps to ±1, never above).
export function softClip(x,drive=1.35){
 const d=clamp(finite(drive,1.35),.2,4),v=clamp(finite(x,0),-1,1);
 return Math.tanh(v*d)/Math.tanh(d);
}
// Approximate magnitude response of a 2nd-order band-pass at `freq`.
export function bandpassMagnitude(freq,centre,q=1.6){
 const f=Math.max(1e-3,freq),c=Math.max(1,centre),qq=Math.max(.1,q);
 return 1/Math.sqrt(1+Math.pow(qq*(f/c-c/f),2));
}
// Offline spectral balance check: shares of the exhaust harmonics landing in each mix band
// after the formant weighting (used by tests to verify the mobile balance and layout differences).
export function exhaustBandEnergy(engine,{rpm=3000,load=.5,bank=null,harmonics=24}={}){
 const H=clamp(Math.round(harmonics),4,MAX_HARMONICS),h=exhaustHarmonics(engine,{bank,harmonics:H});
 const cf=cycleFrequency(rpm,engine)||1,f=formantBands(engine,{rpm,load});
 const bands={sub:0,midBass:0,growl:0,high:0};
 for(let k=1;k<=H;k++){
  const hz=k*cf,mag=Math.hypot(h.real[k],h.imag[k]);
  if(!(mag>1e-7))continue;
  if(hz<90)bands.sub+=mag*(1-hz/90*.5);
  bands.midBass+=mag*bandpassMagnitude(hz,f.midBassHz,f.midBassQ);
  bands.growl+=mag*bandpassMagnitude(hz,f.growlHz,f.growlQ);
  if(hz>1500)bands.high+=mag*clamp((hz-1500)/2500,0,1);
 }
 const total=bands.sub+bands.midBass+bands.growl+bands.high||1;
 return {midBassShare:+(bands.midBass/total).toFixed(4),growlShare:+(bands.growl/total).toFixed(4),subShare:+(bands.sub/total).toFixed(4),highShare:+(bands.high/total).toFixed(4),bands};
}
// Should the audio bus be audible at all? ICE combustion or fuel-cut pops for combustion
// engines; for hybrids and the power-split vehicle the electric motor / regen whine keeps
// the sound alive in EV mode while the combustion layers are silent.
export function audioActive({power={},engine,ignition=true,vehicle}={}){
 const p=power||{},v=vehicle||{};
 if(!ignition&&!Math.abs(finite(p.motorKW,0))&&!Math.abs(finite(p.regenKW,0))&&!Math.abs(finite(v.regenKW,0)))return false;
 if(p.combustion||p.fuelCut)return true;
 if(Math.abs(finite(p.motorKW,0))>.05||Math.abs(finite(p.regenKW,0))>.05||Math.abs(finite(v.regenKW,0))>.05||Math.abs(finite(v.motorAssistKW,0))>.05||Math.abs(finite(v.engineChargeKW,0))>.05)return true;
 return p.phase==='running'||p.phase==='cranking';
}
export function audioParams(input={}){
 const tuning=exhaustTuning({preset:input.exhaustPreset??input.preset,popIntensity:input.popIntensity,balance:input.balance});
 const engine=input.engine||{id:'single',order:[1]};
 const rpm=clamp(finite(input.rpm,0),0,20000);
 const throttle=clamp(finite(input.throttle,0),0,1);
 const load=clamp(finite(input.load,throttle),0,1);
 const manifoldBar=clamp(finite(input.manifoldBar,1),.1,5);
 // v3.11 fix: power.combustion is false while fuel is cut (overrun / rev limiter), yet the engine
 // is still spinning. Treat a fuel-cut request at rpm>0 as a turning engine so the overrun rumble,
 // burbles and pops are actually produced instead of silencing the exhaust on lift-off.
 const fuelCutRequested=!!input.fuelCut&&rpm>0;
 const combustion=rpm>0&&(input.combustion!==false||fuelCutRequested);
 const fuelCut=fuelCutRequested&&combustion;
 const knock=clamp(finite(input.knock,0),0,1);
 const boost=clamp(finite(input.boost,0),0,6);
 const turboRPM=Math.max(0,finite(input.turboShaftRPM,0));
 const motorKW=finite(input.motorKW,0),regenKW=finite(input.regenKW,0),motorRPM=Math.max(0,finite(input.motorRPM,0));
 // v3.6 fault layers (0 = off): misfire irregular pops and boost-leak hiss.
 const misfire=clamp(finite(input.misfire,0),0,1),boostLeak=clamp(finite(input.boostLeak,0),0,1);
 const profile=toneProfile(engine);
 const firingHz=firingFrequency(rpm,engine),cycleHz=cycleFrequency(rpm,engine);
 const diesel=profile.diesel,twoStroke=profile.twoStroke,rotary=profile.rotary;
 const n=engine?.order?.length||1;
 const running=combustion&&!fuelCut;
 // v3.11: vehicle/architecture exhaust personality + procedural room space + loudness boost.
 const character=exhaustCharacter(engine,input.vehicleId||'');
 const space=exhaustSpace({room:input.room,boost:input.volumeBoost});
 // Exhaust: muted during fuel cut (overrun/rev limiter) except for pop events.
 const exhaustGain=clamp((combustion?(fuelCut?.05:clamp(.32+.68*load,0,1)):0)*tuning.exhaustScale,0,1.6);
 const cutoffHz=clamp((260+rpm*.34+load*2500+(diesel?120:0)+(twoStroke?300:0))*tuning.cutoffScale*character.brightness,220,Math.min(11000,9000*Math.max(1,tuning.cutoffScale)));
 const knockGain=knock>.55?clamp((knock-.55)*.55,0,.24):0;
 const motorPower=Math.abs(motorKW)+Math.abs(regenKW)*.7;
 const motorWhineHz=clamp(motorRPM/60*6,0,5200);
 const turboWhistleHz=clamp(300+turboRPM*.018,220,6200);
 const fireRumble=profile.rumble>0?clamp(profile.rumble*(.4+.6*load)*tuning.exhaustScale*(character.rumble??1),0,.55):0;
 // v3.10 tone layers: formant centres, load-driven punch/growl/intake, idle lope, valve tick.
 const bands=formantBands(engine,{rpm,load});
 const lope=idleLope(engine,{rpm,load,time:0});
 const loadCurve=clamp(.18+.82*Math.sqrt(load),0,1);
 // v3.11 rich layers: 60–220 Hz backpressure/low body, 800–3500 Hz metallic howl/rasp,
 // overrun rumble (keeps the exhaust alive when the throttle is released and fuel is cut)
 // and lower-rpm deceleration burbles.
 const lowBodyHz=clamp(58+firingHz*.22+rpm*.006+load*22+(diesel?14:0),60,220);
 const lowBodyGain=running?clamp((.12+.32*loadCurve)*tuning.exhaustScale*(character.lowBody??1),0,.85):0;
 const howlHz=clamp(720+rpm*.20+load*850+(diesel?-180:0),800,2400);
 const howlGain=running?clamp((.06+.62*loadCurve*(.45+.55*clamp(rpm/6500,0,1)))*tuning.exhaustScale*(character.howl??1),0,1.0):0;
 const overrunActive=fuelCut&&combustion&&rpm>1150;
 const overrunFactor=clamp((rpm-1150)/1800,0,1);
 const overrunGain=overrunActive?clamp((.30+.50*overrunFactor)*tuning.exhaustScale*(character.overrun??1),0,.9):0;
 const overrunHz=clamp(170+rpm*.022+(diesel?30:0),150,420);
 const burbleOn=overrunActive&&tuning.popScale>0&&rpm>1300;
 const burbleRateHz=burbleOn?clamp(clamp((rpm-1300)/650,0,5.5)*(.45+.55*Math.min(1.5,tuning.popScale))*(character.burble??1),0,7):0;
 const burbleGain=burbleOn?clamp((.10+.14*clamp((rpm-1300)/4000,0,1))*tuning.popScale*(character.burble??1),0,.45):0;
 const reverbWet=+(space.wet*(combustion?1:0)*(running?1:.55)*(.6+.4*loadCurve)).toFixed(3);
 const sourceGain=Math.max(exhaustGain,overrunGain);
 return {
  engineId:engine.id||'engine',vehicleId:input.vehicleId||'',characterId:character.id,characterLabel:character.label,
  rpm,throttle,load,manifoldBar,combustion,fuelCut,running,
  firingHz:+firingHz.toFixed(3),cycleHz:+cycleHz.toFixed(3),
  cycleEnergy:+clamp((rpm/REFERENCE_RPM),0,8).toFixed(3),
  exhaustGain:+exhaustGain.toFixed(4),sourceGain:+sourceGain.toFixed(4),
  cutoffHz:+cutoffHz.toFixed(1),filterQ:+(diesel?1.5:twoStroke?1.2:.9).toFixed(2),
  drive:+((diesel?2.4:twoStroke?1.8:rotary?1.5:1.3)*tuning.drive).toFixed(2),
  rumbleGain:+fireRumble.toFixed(4),
  // v3.10 exhaust formants & load dynamics (mobile mid-bass / mid-growl balance)
  midBassHz:bands.midBassHz,midBassQ:bands.midBassQ,growlHz:bands.growlHz,growlQ:bands.growlQ,intakeHz:bands.intakeHz,
  punchGain:+(running?clamp((.10+.54*loadCurve)*tuning.exhaustScale*(character.midBass??1),0,.95):0).toFixed(4),
  growlGain:+(running?clamp((.06+.30*loadCurve+Math.min(.10,rpm/90000))*tuning.exhaustScale*(character.growl??1),0,.7):0).toFixed(4),
  // v3.11 rich bands: backpressure/low body, metallic howl/rasp, overrun rumble and burbles.
  lowBodyHz:+lowBodyHz.toFixed(1),lowBodyQ:1.7,lowBodyGain:+lowBodyGain.toFixed(4),
  howlHz:+howlHz.toFixed(1),howlQ:+(diesel?1.5:1.35).toFixed(2),howlGain:+howlGain.toFixed(4),
  overrunGain:+overrunGain.toFixed(4),overrunHz:+overrunHz.toFixed(1),
  burbleRateHz:+burbleRateHz.toFixed(2),burbleGain:+burbleGain.toFixed(3),
  reverbWet,roomId:space.room,volumeBoost:space.boost,
  intakeGain:+(running?clamp(load*(.04+.38*loadCurve*clamp((rpm-700)/5200,0,1)),0,.5)*tuning.mechScale:0).toFixed(4),
  lopeDepth:+(running?lope.depth:0).toFixed(4),lopeRateHz:lope.rateHz,
  mechTickHz:+clamp(900+rpm*.22,700,3400).toFixed(1),
  mechTickGain:+(running?clamp((.012+.03*load+Math.min(.02,rpm/200000))*tuning.mechScale,0,.08):0).toFixed(4),
  subCutHz:AUDIO_MIX.subCutHz,softClipDrive:+(1.2+.3*tuning.drive).toFixed(2),
  engineFade:combustion&&!fuelCut?1:0,
  // Diesel combustion rattle: low-mid band noise gated by load.
  dieselClatterGain:+(diesel&&combustion?clamp((.1+.3*load)*tuning.mechScale,0,.6):0).toFixed(4),
  dieselClatterHz:+(86+n*6).toFixed(1),
  // Two-stroke expansion-chamber ring: a narrow resonant peak at 2× firing.
  twoStrokeGain:+(twoStroke&&combustion?clamp((.16+.24*load)*tuning.mechScale,0,.6):0).toFixed(4),
  twoStrokeHz:+clamp(firingHz*2,0,6000).toFixed(1),
  rotaryGain:+(rotary&&combustion?clamp((.14+.22*load)*tuning.mechScale,0,.55):0).toFixed(4),
  rotaryHz:+clamp(firingHz*3,0,7000).toFixed(1),
  // Knock: high-frequency ping band above a risk threshold.
  knockGain:+knockGain.toFixed(4),knockHz:+clamp(2600+firingHz*1.5,2200,6400).toFixed(1),
  // Rev-limiter / overrun fuel-cut pops.
  popRateHz:+(fuelCut&&rpm>2200?clamp((rpm-2000)/900,0,9)*tuning.popRateScale*(character.popBoost??1):0).toFixed(2),
  popGain:+(fuelCut&&combustion?clamp((.12+.3*load)*tuning.popScale*Math.min(1.3,character.popBoost??1),0,.8):0).toFixed(3),
  // Misfire: irregular low-frequency pops; zero when healthy.
  misfirePopHz:+(running&&misfire>0?clamp(1.6+4.4*misfire,0,7):0).toFixed(2),
  misfirePopGain:+(running&&misfire>0?clamp((.12+.26*load)*misfire,0,.55):0).toFixed(3),
  // Boost leak: band-limited pressure hiss that follows load and boost.
  boostLeakHissHz:+clamp(2400+boost*900,1800,5200).toFixed(1),
  boostLeakHissGain:+(running&&boostLeak>0?clamp((.045+.12*load)*boostLeak*Math.min(1,.35+.65*boost),0,.16):0).toFixed(4),
  // Turbo whistle follows turbine speed; boost sets its level.
  turboWhistleHz:+turboWhistleHz.toFixed(1),
  turboWhistleGain:+(running?clamp(boost*.05*(.35+.65*load)*tuning.mechScale,0,.11*Math.max(1,tuning.mechScale)):0).toFixed(4),
  // Hybrid inverter whine: motor electrical frequency × pole pairs.
  motorWhineHz:+motorWhineHz.toFixed(1),
  motorWhineGain:+(clamp(motorPower/70,0,1)*.085*tuning.mechScale).toFixed(4),
  // v3.5 exhaust tuning state exported for the player and UI.
  exhaustPreset:tuning.preset,popIntensity:tuning.popIntensity,balance:tuning.balance,exhaustScale:tuning.exhaustScale,mechScale:tuning.mechScale,popScale:tuning.popScale,tuningDrive:tuning.drive,noiseGain:+(running?clamp((.02+.11*load+Math.min(.06,rpm/150000))*tuning.mechScale,0,.5):0).toFixed(4),
  // Master level suggestion (before the user volume slider).
  intensity:+clamp(.45+.55*Math.sqrt(load),0,1)*(running?1:.55).toFixed(3),
 };
}
// Blow-off / wastegate flutter trigger: boost was high and throttle just closed
// (or fuel cut began) — returns the burst intensity 0..1.
export function blowOffEvent(previous={},next={}){
 const prevBoost=clamp(finite(previous.boost,0),0,6),prevThrottle=clamp(finite(previous.throttle,0),0,1);
 const nextThrottle=clamp(finite(next.throttle,0),0,1);
 const cut=!previous.fuelCut&&!!next.fuelCut;
 if(prevBoost<.35)return {trigger:false,intensity:0,duration:0};
 if(prevThrottle<.35&&!cut)return {trigger:false,intensity:0,duration:0};
 if(nextThrottle>.2&&!cut)return {trigger:false,intensity:0,duration:0};
 const intensity=clamp(prevBoost/1.6,0,1);
 return {trigger:intensity>.15,intensity:+intensity.toFixed(3),duration:+(.16+.24*intensity).toFixed(3)};
}
// Safe volume curve: slider 0..1 → master gain 0..1 (compressor downstream).
export function masterGain(volume,intensity=1){
 return +clamp(finite(volume,0),0,1)*clamp(finite(intensity,1),0,1)*.5;
}
