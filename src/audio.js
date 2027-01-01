// Procedural, physics-driven engine sound (Web Audio API), v3.11.0.
// The synthesis model is pure (audioModel.js); this class only builds the
// audio graph and applies its parameters. No recordings are used.
//
// v3.11 graph: rich per-bank PeriodicWave pulses (asymmetric blow-down, tailpipe
// reflection, per-cylinder lope, vehicle character) feed a shared exhaust bus with
// five parallel layers — low-passed body, a mid-bass header/muffler formant
// (90–350 Hz), a mid-growl chamber (500–1800 Hz), a 60–220 Hz backpressure/low
// body band and an 800–3500 Hz metallic howl/rasp band — plus an overrun rumble
// path that keeps the exhaust alive when the throttle is released (fuel cut),
// deceleration burbles, shift-cut cracks, a procedural impulse-response room
// (street/tunnel/dyno) through a ConvolverNode, an intake honk noise band,
// valvetrain tick, idle-lope LFOs, diesel clatter, rotary/two-stroke ring, knock,
// boost hiss, turbo whistle and the hybrid inverter whine.
// A 36 Hz sub-sonic high-pass, warm tanh soft clipper (4× oversample), glue
// compressor and a 2.05× makeup stage keep the mix phone-speaker loud and clipping-free. Every
// parameter is smoothed with setTargetAtTime; the context auto-resumes after
// mobile interruptions.
import {audioParams,blowOffEvent,shiftCutEvent,masterGain,bankPattern,richExhaustHarmonics,EXHAUST_ROOMS} from './audioModel.js';
const MAX_POP_VOICES=4,MAX_BURST_VOICES=8,MAX_BURBLE_VOICES=5;
const smooth=(param,value,ctx,tc=.05)=>{if(param&&Number.isFinite(value))param.setTargetAtTime(value,ctx.currentTime,tc);};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export class EngineAudio {
 constructor(options={}){this.options=options||{};this.ctx=null;this.engine=null;this.engineKey='';this.vehicleId='';this.master=null;this.mix=null;this.exhaust=[];this.bankCount=1;this.lastState=null;this.lastParams=null;this.popTimer=null;this.misfireTimer=null;this.burbleTimer=null;this.popVoices=0;this.burstVoices=0;this.burbleVoices=0;this.lastBlow=0;this.lastShift=0;this.lastResume=0;this.wantSound=false;this.boost=1;this.currentGain=0;this.roomId='';this.onVisibility=null;}
 async start(engine,rpm,volume,vehicleId){
  if(!this.ctx){
   const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw new Error('Web Audio is unavailable.');
   this.ctx=this.options.context||new AC({latencyHint:'interactive'});
   this.ctx.onstatechange=()=>{this.lastParams=null;};
   this.buildGraph();
  }
  if(typeof this.ctx.resume==='function'){try{await this.ctx.resume();}catch{/* blocked by the browser: resumeIfNeeded() retries on the next update */}}
  this.setEngine(engine,rpm,vehicleId||this.vehicleId);
  this.update({rpm:Math.max(1,rpm||0),throttle:0,combustion:true});
  this.setVolume(volume);
 }
 // Warm soft clip: gentle symmetric tanh curve, normalised to the [-1,1] WaveShaper input domain.
 makeDriveCurve(drive=1.35){
  const d=Math.max(.2,Math.min(4,drive)),n=2048,curve=new Float32Array(n),norm=Math.tanh(d);
  for(let i=0;i<n;i++){const x=i/(n-1)*2-1;curve[i]=Math.tanh(x*d)/norm;}
  return curve;
 }
 noiseBuffer(seconds=2){
  const rate=this.ctx.sampleRate,len=Math.floor(rate*seconds),buf=this.ctx.createBuffer(1,len,rate),d=buf.getChannelData(0);
  let seed=0x2f6e2b1;for(let i=0;i<len;i++){seed=(seed*1664525+1013904223)>>>0;d[i]=(seed/4294967296)*2-1;}
  return buf;
 }
 // Procedural stereo impulse response for the selected room (no recordings):
 // exponentially decaying, damped noise with optional flutter echoes (tunnel).
 makeRoomImpulse(room){
  const r=EXHAUST_ROOMS[room]||EXHAUST_ROOMS.street,ctx=this.ctx,rate=ctx.sampleRate;
  const seconds=Math.max(.12,Math.min(1.3,r.decay)),len=Math.max(64,Math.floor(rate*seconds));
  const buf=ctx.createBuffer(2,len,rate),pre=Math.max(0,Math.floor(rate*(r.preDelay||0)));
  const damp=clamp((r.dampHz||4000)/(rate/2),.02,.95);
  for(let ch=0;ch<2;ch++){
   const data=buf.getChannelData(ch);let seed=(0x9e3779b9^(ch*0x51ed27))>>>0,last=0;
   for(let i=0;i<len;i++){
    seed=(seed*1664525+1013904223)>>>0;const white=(seed/4294967296)*2-1;
    last=last+(white-last)*damp; // one-pole low-pass damping of the tail
    const t=i/len,env=Math.pow(1-t,2.2)*Math.exp(-t*1.6);
    let v=i<pre?0:last*env;
    if(r.flutter>0){
     // discrete flutter echoes every ~55 ms with decaying level, slightly offset per channel
     const d=Math.floor(rate*(.052+ch*.006)),tapIndex=Math.floor((i-pre)/d);
     if(i>=pre&&(i-pre)%d<Math.max(1,Math.floor(rate*.004)))v+=r.flutter*.42*Math.pow(.72,tapIndex)*(white>0?.7:-.7)*Math.exp(-t*1.2);
    }
    data[i]=v*(.5+.5*(ch===0?1:.86));
   }
  }
  return buf;
 }
 setRoom(room){
  const resolved=EXHAUST_ROOMS[room]?room:'street';
  if(resolved===this.roomId||!this.convolver)return;
  this.roomId=resolved;
  try{this.convolver.buffer=this.makeRoomImpulse(resolved);}catch{/* keep previous impulse */}
 }
 buildGraph(){
  const ctx=this.ctx;
  this.noise=this.noiseBuffer(2);
  // ---- Master chain: mix → 36 Hz high-pass → soft clip → glue compressor → master → out
  this.mix=ctx.createGain();this.mix.gain.value=1;
  this.subHP=ctx.createBiquadFilter();this.subHP.type='highpass';this.subHP.frequency.value=36;this.subHP.Q.value=.7;
  this.driveIn=ctx.createGain();this.driveIn.gain.value=1;
  this.drive=ctx.createWaveShaper();this.drive.curve=this.makeDriveCurve(1.35);this.drive.oversample='4x';
  this.limiter=ctx.createDynamicsCompressor();this.limiter.threshold.value=-16;this.limiter.knee.value=12;this.limiter.ratio.value=9;this.limiter.attack.value=.004;this.limiter.release.value=.16;
  this.master=ctx.createGain();this.master.gain.value=0;
  this.makeup=ctx.createGain();this.makeup.gain.value=2.05; // v3.11 loudness makeup: louder on phone speakers inside the same safe ceiling
  this.mix.connect(this.subHP).connect(this.driveIn).connect(this.drive).connect(this.limiter).connect(this.makeup).connect(this.master).connect(ctx.destination);
  // ---- Exhaust source bus (bank oscillators + half-order rumble) with idle-lope modulation
  this.exhaustSource=ctx.createGain();this.exhaustSource.gain.value=1;
  this.exhaustMod=ctx.createGain();this.exhaustMod.gain.value=1;
  this.exhaustSource.connect(this.exhaustMod);
  // Three idle-lope LFOs sum into exhaustMod.gain: slow surge, mid wobble, fast per-cycle flutter.
  this.lope=[[1,.6,.0],[2.37,.28,1.7],[5.1,.12,.4]].map(([mul,share,phase])=>{
   const osc=ctx.createOscillator();osc.type='sine';osc.frequency.value=.8*mul;
   const g=ctx.createGain();g.gain.value=0;osc.connect(g);g.connect(this.exhaustMod.gain);osc.start();
   return {osc,g,mul,share,phase};
  });
  for(let i=0;i<2;i++){
   const osc=ctx.createOscillator(),gain=ctx.createGain();gain.gain.value=0;
   osc.connect(gain);
   if(typeof ctx.createStereoPanner==='function'){const pan=ctx.createStereoPanner();pan.pan.value=i===0?-.32:.32;gain.connect(pan).connect(this.exhaustSource);}
   else gain.connect(this.exhaustSource);
   osc.start();this.exhaust.push({osc,gain});
  }
  // Half-order rumble oscillator (odd-cylinder / boxer growl).
  this.rumbleOsc=ctx.createOscillator();this.rumbleOsc.type='sawtooth';this.rumbleGain=ctx.createGain();this.rumbleGain.gain.value=0;this.rumbleOsc.connect(this.rumbleGain).connect(this.exhaustSource);this.rumbleOsc.start();
  // Layer A — exhaust body (low-pass, existing cutoff behaviour), gated to running combustion.
  this.exhaustFilter=ctx.createBiquadFilter();this.exhaustFilter.type='lowpass';this.exhaustFilter.frequency.value=900;this.exhaustFilter.Q.value=.9;
  this.exhaustBus=ctx.createGain();this.exhaustBus.gain.value=0;
  this.exhaustMod.connect(this.exhaustFilter).connect(this.exhaustBus).connect(this.mix);
  // Layer B — mid-bass header/muffler formant (90–350 Hz): the body a phone speaker can play.
  this.punchFilter=ctx.createBiquadFilter();this.punchFilter.type='bandpass';this.punchFilter.frequency.value=170;this.punchFilter.Q.value=2.2;
  this.punchGain=ctx.createGain();this.punchGain.gain.value=0;
  this.exhaustMod.connect(this.punchFilter).connect(this.punchGain).connect(this.mix);
  // Layer C — mid-growl chamber (500–1800 Hz): harmonics open with rpm and throttle.
  this.growlFilter=ctx.createBiquadFilter();this.growlFilter.type='bandpass';this.growlFilter.frequency.value=760;this.growlFilter.Q.value=1.6;
  this.growlGain=ctx.createGain();this.growlGain.gain.value=0;
  this.exhaustMod.connect(this.growlFilter).connect(this.growlGain).connect(this.mix);
  // Layer C2 — v3.17.0 phone presence (200–800 Hz): keeps slow/low-firing engines audible on phone speakers.
  this.presenceFilter=ctx.createBiquadFilter();this.presenceFilter.type='bandpass';this.presenceFilter.frequency.value=340;this.presenceFilter.Q.value=1;
  this.presenceGain=ctx.createGain();this.presenceGain.gain.value=0;
  this.exhaustMod.connect(this.presenceFilter).connect(this.presenceGain).connect(this.mix);
  // Layer D — v3.11 backpressure / low body (60–220 Hz): muffler volume & chesty thump.
  this.lowBodyFilter=ctx.createBiquadFilter();this.lowBodyFilter.type='bandpass';this.lowBodyFilter.frequency.value=110;this.lowBodyFilter.Q.value=1.35;
  this.lowBodyGain=ctx.createGain();this.lowBodyGain.gain.value=0;
  this.exhaustMod.connect(this.lowBodyFilter).connect(this.lowBodyGain).connect(this.mix);
  // Layer E — v3.11 metallic howl / rasp (800–3500 Hz): opens with revs and load.
  this.howlFilter=ctx.createBiquadFilter();this.howlFilter.type='bandpass';this.howlFilter.frequency.value=1200;this.howlFilter.Q.value=1.9;
  this.howlGain=ctx.createGain();this.howlGain.gain.value=0;
  this.exhaustMod.connect(this.howlFilter).connect(this.howlGain).connect(this.mix);
  // Layer F — v3.11 overrun rumble: the exhaust keeps breathing when fuel is cut on lift-off.
  this.overrunFilter=ctx.createBiquadFilter();this.overrunFilter.type='bandpass';this.overrunFilter.frequency.value=220;this.overrunFilter.Q.value=.9;
  this.overrunBus=ctx.createGain();this.overrunBus.gain.value=1;
  this.exhaustMod.connect(this.overrunFilter).connect(this.overrunBus).connect(this.mix);
  // ---- v3.11 room: procedural convolution ambience (street / tunnel / dyno) on an exhaust send.
  this.reverbSend=ctx.createGain();this.reverbSend.gain.value=0;
  this.convolver=ctx.createConvolver();this.convolver.normalize=true;
  this.reverbGain=ctx.createGain();this.reverbGain.gain.value=1;
  this.exhaustMod.connect(this.reverbSend).connect(this.convolver).connect(this.reverbGain).connect(this.driveIn);
  this.setRoom(this.options.room||'street');
  // Combustion / intake roughness noise bed (low-mid texture).
  this.noiseSrc=ctx.createBufferSource();this.noiseSrc.buffer=this.noise;this.noiseSrc.loop=true;
  this.noiseFilter=ctx.createBiquadFilter();this.noiseFilter.type='bandpass';this.noiseFilter.frequency.value=260;this.noiseFilter.Q.value=.8;
  this.noiseGain=ctx.createGain();this.noiseGain.gain.value=0;this.noiseSrc.connect(this.noiseFilter).connect(this.noiseGain).connect(this.mix);
  // Intake honk / induction roar (band noise following rpm and throttle opening).
  this.intakeFilter=ctx.createBiquadFilter();this.intakeFilter.type='bandpass';this.intakeFilter.frequency.value=300;this.intakeFilter.Q.value=.9;
  this.intakeGain=ctx.createGain();this.intakeGain.gain.value=0;this.noiseSrc.connect(this.intakeFilter).connect(this.intakeGain).connect(this.mix);
  this.noiseSrc.start();
  // Diesel combustion clatter (low-mid resonant noise, decorrelated copy).
  this.clatterSrc=ctx.createBufferSource();this.clatterSrc.buffer=this.noise;this.clatterSrc.loop=true;this.clatterSrc.playbackRate.value=1.37;
  this.clatterFilter=ctx.createBiquadFilter();this.clatterFilter.type='bandpass';this.clatterFilter.frequency.value=110;this.clatterFilter.Q.value=2.2;
  this.clatterGain=ctx.createGain();this.clatterGain.gain.value=0;this.clatterSrc.connect(this.clatterFilter).connect(this.clatterGain).connect(this.mix);this.clatterSrc.start();
  // Valvetrain / injector tick band (subtle mechanical texture).
  this.tickSrc=ctx.createBufferSource();this.tickSrc.buffer=this.noise;this.tickSrc.loop=true;this.tickSrc.playbackRate.value=1.61;
  this.tickFilter=ctx.createBiquadFilter();this.tickFilter.type='bandpass';this.tickFilter.frequency.value=1100;this.tickFilter.Q.value=3.2;
  this.tickGain=ctx.createGain();this.tickGain.gain.value=0;this.tickSrc.connect(this.tickFilter).connect(this.tickGain).connect(this.mix);this.tickSrc.start();
  // Two-stroke expansion-chamber ring / rotary buzz oscillator.
  this.ringOsc=ctx.createOscillator();this.ringOsc.type='sine';this.ringGain=ctx.createGain();this.ringGain.gain.value=0;this.ringOsc.connect(this.ringGain).connect(this.mix);this.ringOsc.start();
  // v3.19.0 rotary wing (2×/3× firing multiple whine), V12 high-order sheen and the rotary idle-brap LFO.
  this.wingOsc=ctx.createOscillator();this.wingOsc.type='triangle';this.wingGain=ctx.createGain();this.wingGain.gain.value=0;this.wingOsc.connect(this.wingGain).connect(this.mix);this.wingOsc.start();
  this.sheenOsc=ctx.createOscillator();this.sheenOsc.type='sine';this.sheenGain=ctx.createGain();this.sheenGain.gain.value=0;this.sheenOsc.connect(this.sheenGain).connect(this.mix);this.sheenOsc.start();
  this.brapOsc=ctx.createOscillator();this.brapOsc.type='sine';this.brapGain=ctx.createGain();this.brapGain.gain.value=0;this.brapOsc.connect(this.brapGain);this.brapGain.connect(this.exhaustMod.gain);this.brapOsc.start();
  // Knock ping band (high-frequency noise).
  this.knockSrc=ctx.createBufferSource();this.knockSrc.buffer=this.noise;this.knockSrc.loop=true;this.knockSrc.playbackRate.value=2.31;
  this.knockFilter=ctx.createBiquadFilter();this.knockFilter.type='bandpass';this.knockFilter.frequency.value=3800;this.knockFilter.Q.value=4.5;
  this.knockGain=ctx.createGain();this.knockGain.gain.value=0;this.knockSrc.connect(this.knockFilter).connect(this.knockGain).connect(this.mix);this.knockSrc.start();
  // Boost-leak pressure hiss (v3.6): silent unless the boost-leak fault is on.
  this.hissSrc=ctx.createBufferSource();this.hissSrc.buffer=this.noise;this.hissSrc.loop=true;this.hissSrc.playbackRate.value=1.83;
  this.hissFilter=ctx.createBiquadFilter();this.hissFilter.type='bandpass';this.hissFilter.frequency.value=3200;this.hissFilter.Q.value=1.1;
  this.hissGain=ctx.createGain();this.hissGain.gain.value=0;this.hissSrc.connect(this.hissFilter).connect(this.hissGain).connect(this.mix);this.hissSrc.start();
  // Turbo spool whistle.
  this.whistle=ctx.createOscillator();this.whistle.type='sine';this.whistleGain=ctx.createGain();this.whistleGain.gain.value=0;this.whistle.connect(this.whistleGain).connect(this.mix);this.whistle.start();
  // Hybrid / EV inverter whine: fundamental saw + upper harmonic, low-passed for a soft hum.
  this.motorOsc=ctx.createOscillator();this.motorOsc.type='sawtooth';this.motorOsc2=ctx.createOscillator();this.motorOsc2.type='sine';
  this.motorFilter=ctx.createBiquadFilter();this.motorFilter.type='lowpass';this.motorFilter.frequency.value=2200;this.motorFilter.Q.value=1.4;
  this.motorGain=ctx.createGain();this.motorGain.gain.value=0;this.motorOsc.connect(this.motorFilter);this.motorOsc2.connect(this.motorFilter);this.motorFilter.connect(this.motorGain).connect(this.mix);this.motorOsc.start();this.motorOsc2.start();
  // v3.11: resume after mobile interruptions / tab switches when sound is wanted.
  if(typeof document!=='undefined'&&!this.onVisibility){
   this.onVisibility=()=>{this.lastParams=null;if(!document.hidden&&this.wantSound)this.resumeIfNeeded(true);};
   document.addEventListener('visibilitychange',this.onVisibility);
  }
 }
 resumeIfNeeded(force=false){
  if(!this.ctx||!this.wantSound||this.ctx.state==='closed')return;
  const now=typeof performance!=='undefined'?performance.now():Date.now();
  if(!force&&now-this.lastResume<600)return;
  const state=this.ctx.state;
  if((state==='suspended'||state==='interrupted')&&typeof this.ctx.resume==='function'){this.lastResume=now;try{Promise.resolve(this.ctx.resume()).catch(()=>{});}catch{}}
 }
 setEngine(engine,rpm,vehicleId){
  if(!this.ctx||!engine)return;
  this.engine=engine;
  if(vehicleId!==undefined)this.vehicleId=vehicleId||'';
  const pattern=bankPattern(engine),banks=pattern.banks.map(b=>b.bank);
  const count=banks.length>1?2:1;
  this.bankCount=count;
  for(let i=0;i<2;i++){
   if(i<count){const bank=count>1?banks[i]:null;const h=richExhaustHarmonics(engine,{bank,vehicleId:this.vehicleId});try{this.exhaust[i].osc.setPeriodicWave(this.ctx.createPeriodicWave(h.real,h.imag,{disableNormalization:false}));}catch{/* keep previous wave */}}
  }
  this.lastParams=null;this.lastState=null;
  if(this.popTimer){clearTimeout(this.popTimer);this.popTimer=null;}
  if(this.misfireTimer){clearTimeout(this.misfireTimer);this.misfireTimer=null;}
  if(this.burbleTimer){clearTimeout(this.burbleTimer);this.burbleTimer=null;}
 }
 update(...args){
  if(!this.ctx||!this.engine)return;
  const state=(typeof args[0]==='object'&&args[0]!==null)?args[0]:{rpm:args[0],turboShaftRPM:args[1],boost:args[2],throttle:args[3]};
  if(state.engine&&state.engine!==this.engine)this.setEngine(state.engine,state.rpm,state.vehicleId);
  else if(state.vehicleId!==undefined&&state.vehicleId!==this.vehicleId)this.setEngine(this.engine,state.rpm,state.vehicleId);
  const p=audioParams({...state,engine:this.engine,vehicleId:this.vehicleId});
  this.lastParams=p;this.state=state;
  const ctx=this.ctx,now=ctx.currentTime;
  this.resumeIfNeeded();
  this.boost=p.volumeBoost||1;
  if(this.master)this.applyMaster();
  this.setRoom(p.roomId);
  // The bank oscillators keep running at the higher of the combustion level and the overrun
  // rumble level so releasing the throttle never drops the source to silence mid-ramp.
  const perBank=p.sourceGain*(this.bankCount>1?.46:.64);
  for(let i=0;i<2;i++){
   const a=this.exhaust[i];
   smooth(a.osc.frequency,Math.max(1,p.cycleHz),ctx,.045);
   smooth(a.gain.gain,this.bankCount>1?perBank:(i===0?perBank:0),ctx,.09);
  }
  // Body layer (low-pass) + parallel formants; longer smoothing keeps lift-off transitions click-free.
  smooth(this.exhaustFilter.frequency,p.cutoffHz,ctx,.09);
  smooth(this.exhaustFilter.Q,p.filterQ,ctx,.12);
  smooth(this.exhaustBus.gain,p.running?.82+.18*p.load:0,ctx,.11);
  smooth(this.punchFilter.frequency,p.midBassHz,ctx,.09);
  smooth(this.punchFilter.Q,p.midBassQ,ctx,.12);
  smooth(this.punchGain.gain,p.punchGain,ctx,.085);
  smooth(this.growlFilter.frequency,p.growlHz,ctx,.09);
  smooth(this.growlFilter.Q,p.growlQ,ctx,.12);
  smooth(this.growlGain.gain,p.growlGain,ctx,.085);
  smooth(this.presenceFilter.frequency,p.presenceHz||340,ctx,.09);
  smooth(this.presenceFilter.Q,p.presenceQ||1,ctx,.12);
  smooth(this.presenceGain.gain,p.presenceGain||0,ctx,.085);
  smooth(this.lowBodyFilter.frequency,p.lowBodyHz,ctx,.09);
  smooth(this.lowBodyFilter.Q,p.lowBodyQ,ctx,.12);
  smooth(this.lowBodyGain.gain,p.lowBodyGain,ctx,.085);
  smooth(this.howlFilter.frequency,p.howlHz,ctx,.09);
  smooth(this.howlFilter.Q,p.howlQ,ctx,.12);
  smooth(this.howlGain.gain,p.howlGain,ctx,.085);
  smooth(this.overrunFilter.frequency,p.overrunHz,ctx,.1);
  smooth(this.overrunBus.gain,p.overrunGain>0?.9:.85,ctx,.1);
  smooth(this.reverbSend.gain,p.reverbWet,ctx,.15);
  // Idle lope LFOs (depth fades to zero as revs/load rise).
  for(const l of this.lope){smooth(l.osc.frequency,Math.max(.05,p.lopeRateHz*l.mul),ctx,.15);smooth(l.g.gain,p.lopeDepth*l.share,ctx,.1);}
  smooth(this.rumbleOsc.frequency,Math.max(1,p.cycleHz),ctx,.05);
  smooth(this.rumbleGain.gain,p.rumbleGain*.5,ctx,.09);
  smooth(this.noiseFilter.frequency,140+p.rpm*.045+p.load*260,ctx,.09);
  smooth(this.noiseGain.gain,p.running?p.noiseGain:0,ctx,.09);
  smooth(this.intakeFilter.frequency,p.intakeHz,ctx,.09);
  smooth(this.intakeGain.gain,p.intakeGain,ctx,.085);
  smooth(this.driveIn.gain,Math.min(2.4,p.tuningDrive??1)*(1+.22*((p.volumeBoost??1)-1)),ctx,.12);
  smooth(this.subHP.frequency,p.subCutHz,ctx,.15);
  smooth(this.clatterFilter.frequency,p.dieselClatterHz+p.rpm*.02,ctx,.08);
  smooth(this.clatterSrc.playbackRate,Math.max(.5,Math.min(3.4,p.rpm/1200+1)),ctx,.2);
  smooth(this.clatterGain.gain,p.dieselClatterGain,ctx,.05);
  smooth(this.tickFilter.frequency,p.mechTickHz,ctx,.08);
  smooth(this.tickSrc.playbackRate,Math.max(.6,Math.min(2.8,.9+p.rpm/5000)),ctx,.2);
  smooth(this.tickGain.gain,p.mechTickGain,ctx,.06);
  const ringHz=p.twoStrokeGain>0?p.twoStrokeHz:p.rotaryHz;
  smooth(this.ringOsc.frequency,Math.max(1,ringHz),ctx,.05);
  smooth(this.ringGain.gain,Math.max(p.twoStrokeGain,p.rotaryGain),ctx,.06);
  // v3.19.0: rotary wing + idle brap (amplitude flutter on the exhaust bus) and V12 high-order sheen.
  smooth(this.wingOsc.frequency,Math.max(1,p.rotaryWingHz||280),ctx,.06);
  smooth(this.wingGain.gain,p.rotaryWingGain||0,ctx,.07);
  smooth(this.sheenOsc.frequency,Math.max(1,p.v12SheenHz||600),ctx,.06);
  smooth(this.sheenGain.gain,p.v12SheenGain||0,ctx,.07);
  smooth(this.brapOsc.frequency,Math.max(1,p.rotaryBrapHz||8),ctx,.12);
  smooth(this.brapGain.gain,p.rotaryBrapGain||0,ctx,.1);
  smooth(this.knockFilter.frequency,p.knockHz,ctx,.05);
  smooth(this.knockGain.gain,p.knockGain,ctx,.04);
  smooth(this.hissFilter.frequency,p.boostLeakHissHz,ctx,.08);
  smooth(this.hissGain.gain,p.boostLeakHissGain,ctx,.06);
  smooth(this.whistle.frequency,p.turboWhistleHz,ctx,.09);
  smooth(this.whistleGain.gain,p.turboWhistleGain,ctx,.08);
  // v3.18.0: slower smoothing on the inverter whine so gear shifts and throttle changes glide
  // (no abrupt pitch or gain jolts) and a darker low-pass keeps the electric hum soft.
  smooth(this.motorOsc.frequency,Math.max(1,p.motorWhineHz),ctx,.18);
  smooth(this.motorOsc2.frequency,Math.max(1,p.motorWhineHz*2.02),ctx,.18);
  smooth(this.motorFilter.frequency,Math.max(420,p.motorWhineHz*2+420),ctx,.2);
  smooth(this.motorGain.gain,p.motorWhineGain,ctx,.2);
  // Overrun / rev-limiter pops: modest level, natural spacing.
  if(p.popRateHz>.4)this.schedulePop();else if(this.popTimer){clearTimeout(this.popTimer);this.popTimer=null;}
  // v3.11 deceleration burbles at lower rpm during overrun.
  if(p.burbleRateHz>.3)this.scheduleBurble();else if(this.burbleTimer){clearTimeout(this.burbleTimer);this.burbleTimer=null;}
  // Misfire: irregular combustion pops.
  if(p.misfirePopHz>.2)this.scheduleMisfire();else if(this.misfireTimer){clearTimeout(this.misfireTimer);this.misfireTimer=null;}
  // Blow-off / wastegate flutter when the throttle closes under boost.
  const prev=this.lastState;
  const ev=prev?blowOffEvent(prev,{throttle:state.throttle??0,boost:state.boost??0,fuelCut:!!state.fuelCut}):{trigger:false};
  if(ev.trigger&&now-this.lastBlow>.35){this.lastBlow=now;this.emitBurst(ev.intensity*Math.min(1.3,.55+.35*(p.popScale??1)),ev.duration*.9,1500,.22,MAX_BURST_VOICES,'burstVoices','hiss');}
  // v3.11 shift-cut / ignition-cut transient (upshift or fuel cut under power).
  const cut=prev?shiftCutEvent({rpm:prev.rpm,throttle:prev.throttle,fuelCut:prev.fuelCut},{rpm:state.rpm??0,throttle:state.throttle??0,fuelCut:!!state.fuelCut}):{trigger:false};
  if(cut.trigger&&now-this.lastShift>.18){
   this.lastShift=now;
   const g=.5+(p.popScale??1)*.22;
   this.emitBurst(cut.intensity*g,.05+Math.random()*.04,cut.kind==='ignition-cut'?1500:420,.42,MAX_POP_VOICES,'popVoices',cut.kind==='ignition-cut'?'crack':'thump');
  }
  this.lastState={rpm:state.rpm??0,throttle:state.throttle??0,boost:state.boost??0,fuelCut:!!state.fuelCut};
 }
 schedulePop(){
  if(this.popTimer||!this.ctx)return;
  const loop=()=>{
   this.popTimer=null;
   const p=this.lastParams;
   if(!p||p.popRateHz<=.4||!this.ctx||this.ctx.state!=='running')return;
   const heavy=Math.random()<.42;
   this.emitBurst(p.popGain*.72*(heavy?1.15:.8), heavy?.085+Math.random()*.07:.045+Math.random()*.04, heavy?70+Math.random()*180:280+Math.random()*620, .55, MAX_POP_VOICES,'popVoices',heavy?'thump':'pop');
   const ms=1000/p.popRateHz*(.6+Math.random()*.85);
   this.popTimer=setTimeout(loop,Math.max(70,Math.min(1200,ms)));
  };
  this.popTimer=setTimeout(loop,65);
 }
 scheduleBurble(){
  if(this.burbleTimer||!this.ctx)return;
  const loop=()=>{
   this.burbleTimer=null;
   const p=this.lastParams;
   if(!p||p.burbleRateHz<=.3||!this.ctx||this.ctx.state!=='running')return;
   this.emitBurst(p.burbleGain*(.55+Math.random()*.7),.035+Math.random()*.05,150+Math.random()*360,1,MAX_BURBLE_VOICES,'burbleVoices','burble');
   const ms=1000/p.burbleRateHz*(.55+Math.random()*.95);
   this.burbleTimer=setTimeout(loop,Math.max(90,Math.min(1600,ms)));
  };
  this.burbleTimer=setTimeout(loop,90);
 }
 scheduleMisfire(){
  if(this.misfireTimer||!this.ctx)return;
  const loop=()=>{
   this.misfireTimer=null;
   const p=this.lastParams;
   if(!p||p.misfirePopHz<=.2||!this.ctx||this.ctx.state!=='running')return;
   this.emitBurst(p.misfirePopGain*.85*(.55+Math.random()*.65),.05+Math.random()*.09,70+Math.random()*220,.9,MAX_POP_VOICES,'popVoices');
   const ms=1000/p.misfirePopHz*(.45+Math.random()*1.1);
   // v3.14.0 fix: the computed misfire interval was discarded and every misfire pop fired on a fixed 90 ms retry (~11 Hz).
   this.misfireTimer=setTimeout(loop,Math.max(70,Math.min(1200,ms)));
  };
  this.misfireTimer=setTimeout(loop,95);
 }
 // Short filtered-noise transient (pop / burble / crack / blow-off). Bounded by a voice cap.
 emitBurst(intensity,duration,centreHz,gainScale=1,max=MAX_BURST_VOICES,field='burstVoices',type='pop'){
  if(!this.ctx||this.ctx.state!=='running')return;
  if((this[field]||0)>=max)return;
  const ctx=this.ctx,t=ctx.currentTime,peak=Math.max(.0005,Math.min(.42,intensity*gainScale));
  const src=ctx.createBufferSource();src.buffer=this.noise;src.playbackRate.value=.75+Math.random()*.9;
  const f=ctx.createBiquadFilter();f.frequency.value=Math.max(40,centreHz);
  f.type=type==='crack'?'bandpass':type==='hiss'?'highpass':'bandpass';f.Q.value=type==='crack'?2.6:type==='burble'?1.4:1.1;
  const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  src.connect(f).connect(g).connect(this.mix);
  const len=this.noise.duration||2,offset=Math.random()*Math.max(.05,len-duration-.1);
  src.start(t,offset,Math.min(len-offset,duration+.05));
  this[field]=(this[field]||0)+1;
  src.onended=()=>{try{f.disconnect();g.disconnect();}catch{}this[field]=Math.max(0,(this[field]||1)-1);};
 }
 applyMaster(){if(this.master&&this.ctx)smooth(this.master.gain,this.currentGain*clamp(this.boost,1,2),this.ctx,.08);}
 setVolume(v){if(!this.master||!this.ctx)return;this.wantSound=Number.isFinite(v)&&v>.0001;this.currentGain=masterGain(v,1);this.applyMaster();}
 dispose(){
  if(this.popTimer){clearTimeout(this.popTimer);this.popTimer=null;}
  if(this.misfireTimer){clearTimeout(this.misfireTimer);this.misfireTimer=null;}
  if(this.burbleTimer){clearTimeout(this.burbleTimer);this.burbleTimer=null;}
  if(typeof document!=='undefined'&&this.onVisibility){document.removeEventListener('visibilitychange',this.onVisibility);this.onVisibility=null;}
  try{for(const a of this.exhaust){a.osc.stop();a.osc.disconnect();a.gain.disconnect();}
   for(const l of this.lope||[]){try{l.osc.stop();}catch{}l.osc.disconnect();l.g.disconnect();}
   for(const n of [this.rumbleOsc,this.noiseSrc,this.clatterSrc,this.tickSrc,this.ringOsc,this.wingOsc,this.sheenOsc,this.brapOsc,this.knockSrc,this.hissSrc,this.whistle,this.motorOsc,this.motorOsc2]){try{n?.stop();}catch{}n?.disconnect?.();}
   if(this.ctx)this.ctx.onstatechange=null;
   this.convolver?.disconnect?.();this.ctx?.close();
  }catch{}
  this.ctx=null;this.engine=null;this.master=null;this.exhaust=[];this.lope=[];
 }
}
