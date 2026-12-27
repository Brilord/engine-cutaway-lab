// Procedural, physics-driven engine sound (Web Audio API), v3.10.0.
// The synthesis model is pure (audioModel.js); this class only builds the
// audio graph and applies its parameters. No recordings are used.
//
// v3.10 graph: combustion oscillators (one PeriodicWave per exhaust bank) feed a
// shared exhaust bus with three parallel layers — low-passed body, a mid-bass
// header/muffler formant (90–350 Hz) and a mid-growl chamber (500–1800 Hz) —
// plus an intake honk noise band, valvetrain tick, idle-lope LFOs, diesel clatter,
// rotary/two-stroke ring, knock, boost hiss, turbo whistle and the hybrid inverter
// whine. A 36 Hz sub-sonic high-pass, warm tanh soft clipper and glue compressor
// keep the mix phone-speaker balanced and clipping-free.
import {audioParams,blowOffEvent,masterGain,bankPattern,exhaustHarmonics} from './audioModel.js';
const MAX_POP_VOICES=3,MAX_BURST_VOICES=6;
const smooth=(param,value,ctx,tc=.05)=>{if(param&&Number.isFinite(value))param.setTargetAtTime(value,ctx.currentTime,tc);};
export class EngineAudio {
 constructor(){this.ctx=null;this.engine=null;this.engineKey='';this.master=null;this.mix=null;this.exhaust=[];this.bankCount=1;this.lastState=null;this.lastParams=null;this.popTimer=null;this.misfireTimer=null;this.popVoices=0;this.burstVoices=0;this.lastBlow=0;}
 async start(engine,rpm,volume){
  if(!this.ctx){
   const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw new Error('Web Audio is unavailable.');
   this.ctx=new AC({latencyHint:'interactive'});
   this.buildGraph();
  }
  await this.ctx.resume();
  this.setEngine(engine,rpm);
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
 buildGraph(){
  const ctx=this.ctx;
  this.noise=this.noiseBuffer(2);
  // ---- Master chain: mix → 36 Hz high-pass → soft clip → glue compressor → master → out
  this.mix=ctx.createGain();this.mix.gain.value=1;
  this.subHP=ctx.createBiquadFilter();this.subHP.type='highpass';this.subHP.frequency.value=36;this.subHP.Q.value=.7;
  this.driveIn=ctx.createGain();this.driveIn.gain.value=1;
  this.drive=ctx.createWaveShaper();this.drive.curve=this.makeDriveCurve(1.35);this.drive.oversample='4x';
  this.limiter=ctx.createDynamicsCompressor();this.limiter.threshold.value=-18;this.limiter.knee.value=12;this.limiter.ratio.value=10;this.limiter.attack.value=.004;this.limiter.release.value=.15;
  this.master=ctx.createGain();this.master.gain.value=0;
  this.mix.connect(this.subHP).connect(this.driveIn).connect(this.drive).connect(this.limiter).connect(this.master).connect(ctx.destination);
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
  // Layer A — exhaust body (low-pass, existing cutoff behaviour).
  this.exhaustFilter=ctx.createBiquadFilter();this.exhaustFilter.type='lowpass';this.exhaustFilter.frequency.value=900;this.exhaustFilter.Q.value=.9;
  this.exhaustBus=ctx.createGain();this.exhaustBus.gain.value=1;
  this.exhaustMod.connect(this.exhaustFilter).connect(this.exhaustBus).connect(this.mix);
  // Layer B — mid-bass header/muffler formant (90–350 Hz): the body a phone speaker can play.
  this.punchFilter=ctx.createBiquadFilter();this.punchFilter.type='bandpass';this.punchFilter.frequency.value=170;this.punchFilter.Q.value=2.2;
  this.punchGain=ctx.createGain();this.punchGain.gain.value=0;
  this.exhaustMod.connect(this.punchFilter).connect(this.punchGain).connect(this.mix);
  // Layer C — mid-growl chamber (500–1800 Hz): harmonics open with rpm and throttle.
  this.growlFilter=ctx.createBiquadFilter();this.growlFilter.type='bandpass';this.growlFilter.frequency.value=760;this.growlFilter.Q.value=1.6;
  this.growlGain=ctx.createGain();this.growlGain.gain.value=0;
  this.exhaustMod.connect(this.growlFilter).connect(this.growlGain).connect(this.mix);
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
 }
 setEngine(engine,rpm){
  if(!this.ctx||!engine)return;
  this.engine=engine;
  const pattern=bankPattern(engine),banks=pattern.banks.map(b=>b.bank);
  const count=banks.length>1?2:1;
  this.bankCount=count;
  for(let i=0;i<2;i++){
   if(i<count){const bank=count>1?banks[i]:null;const h=exhaustHarmonics(engine,{bank});try{this.exhaust[i].osc.setPeriodicWave(this.ctx.createPeriodicWave(h.real,h.imag,{disableNormalization:false}));}catch{/* keep previous wave */}}
  }
  this.lastParams=null;
 }
 update(...args){
  if(!this.ctx||!this.engine)return;
  const state=(typeof args[0]==='object'&&args[0]!==null)?args[0]:{rpm:args[0],turboShaftRPM:args[1],boost:args[2],throttle:args[3]};
  if(state.engine&&state.engine!==this.engine)this.setEngine(state.engine,state.rpm);
  const p=audioParams({...state,engine:this.engine});
  this.lastParams=p;this.state=state;
  const ctx=this.ctx,now=ctx.currentTime;
  const perBank=p.exhaustGain*(this.bankCount>1?.46:.64);
  for(let i=0;i<2;i++){
   const a=this.exhaust[i];
   smooth(a.osc.frequency,Math.max(1,p.cycleHz),ctx,.045);
   smooth(a.gain.gain,this.bankCount>1?perBank:(i===0?perBank:0),ctx,.05);
  }
  // Body layer (low-pass) + parallel formants; smoothing keeps rpm/gear transitions click-free.
  smooth(this.exhaustFilter.frequency,p.cutoffHz,ctx,.07);
  smooth(this.exhaustFilter.Q,p.filterQ,ctx,.1);
  smooth(this.exhaustBus.gain,.82+.18*p.load,ctx,.08);
  smooth(this.punchFilter.frequency,p.midBassHz,ctx,.07);
  smooth(this.punchFilter.Q,p.midBassQ,ctx,.1);
  smooth(this.punchGain.gain,p.punchGain,ctx,.055);
  smooth(this.growlFilter.frequency,p.growlHz,ctx,.07);
  smooth(this.growlFilter.Q,p.growlQ,ctx,.1);
  smooth(this.growlGain.gain,p.growlGain,ctx,.055);
  // Idle lope LFOs (depth fades to zero as revs/load rise).
  for(const l of this.lope){smooth(l.osc.frequency,Math.max(.05,p.lopeRateHz*l.mul),ctx,.15);smooth(l.g.gain,p.lopeDepth*l.share,ctx,.1);}
  smooth(this.rumbleOsc.frequency,Math.max(1,p.cycleHz),ctx,.05);
  smooth(this.rumbleGain.gain,p.rumbleGain*.5,ctx,.06);
  smooth(this.noiseFilter.frequency,140+p.rpm*.045+p.load*260,ctx,.09);
  smooth(this.noiseGain.gain,p.combustion&&p.running?p.noiseGain:0,ctx,.08);
  smooth(this.intakeFilter.frequency,p.intakeHz,ctx,.09);
  smooth(this.intakeGain.gain,p.intakeGain,ctx,.07);
  smooth(this.driveIn.gain,Math.min(2,p.tuningDrive??1),ctx,.12);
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
  smooth(this.knockFilter.frequency,p.knockHz,ctx,.05);
  smooth(this.knockGain.gain,p.knockGain,ctx,.04);
  smooth(this.hissFilter.frequency,p.boostLeakHissHz,ctx,.08);
  smooth(this.hissGain.gain,p.boostLeakHissGain,ctx,.06);
  smooth(this.whistle.frequency,p.turboWhistleHz,ctx,.09);
  smooth(this.whistleGain.gain,p.turboWhistleGain,ctx,.08);
  smooth(this.motorOsc.frequency,Math.max(1,p.motorWhineHz),ctx,.07);
  smooth(this.motorOsc2.frequency,Math.max(1,p.motorWhineHz*2.02),ctx,.07);
  smooth(this.motorFilter.frequency,Math.max(500,p.motorWhineHz*3+500),ctx,.09);
  smooth(this.motorGain.gain,p.motorWhineGain,ctx,.08);
  // Overrun / rev-limiter pops: modest level, natural spacing.
  if(p.popRateHz>.4)this.schedulePop();else if(this.popTimer){clearTimeout(this.popTimer);this.popTimer=null;}
  // Misfire: irregular combustion pops.
  if(p.misfirePopHz>.2)this.scheduleMisfire();else if(this.misfireTimer){clearTimeout(this.misfireTimer);this.misfireTimer=null;}
  // Blow-off / wastegate flutter when the throttle closes under boost.
  const prev=this.lastState;
  const ev=prev?blowOffEvent(prev,{throttle:state.throttle??0,boost:state.boost??0,fuelCut:!!state.fuelCut}):{trigger:false};
  if(ev.trigger&&now-this.lastBlow>.35){this.lastBlow=now;this.emitBurst(ev.intensity*Math.min(1.3,.55+.35*(p.popScale??1)),ev.duration*.9,1500,.22);}
  this.lastState={throttle:state.throttle??0,boost:state.boost??0,fuelCut:!!state.fuelCut};
 }
 schedulePop(){
  if(this.popTimer||!this.ctx)return;
  const loop=()=>{
   this.popTimer=null;
   const p=this.lastParams;
   if(!p||p.popRateHz<=.4||!this.ctx||this.ctx.state!=='running')return;
   this.emitBurst(p.popGain*.72, .07+Math.random()*.05, 240+Math.random()*560, .5, MAX_POP_VOICES,'popVoices');
   const ms=1000/p.popRateHz*(.6+Math.random()*.85);
   this.popTimer=setTimeout(loop,Math.max(70,Math.min(1200,ms)));
  };
  this.popTimer=setTimeout(loop,65);
 }
 scheduleMisfire(){
  if(this.misfireTimer||!this.ctx)return;
  const loop=()=>{
   this.misfireTimer=null;
   const p=this.lastParams;
   if(!p||p.misfirePopHz<=.2||!this.ctx||this.ctx.state!=='running')return;
   this.emitBurst(p.misfirePopGain*.85*(.55+Math.random()*.65),.05+Math.random()*.09,70+Math.random()*220,.9,MAX_POP_VOICES,'popVoices');
   const ms=1000/p.misfirePopHz*(.45+Math.random()*1.1);
   this.misfireTimer=setTimeout(loop,90);
  };
  this.misfireTimer=setTimeout(loop,95);
 }
 // Short filtered-noise transient (pop / blow-off). Bounded by a voice cap.
 emitBurst(intensity,duration,centreHz,gainScale=1,max=MAX_BURST_VOICES,field='burstVoices'){
  if(!this.ctx||this.ctx.state!=='running')return;
  if((this[field]||0)>=max)return;
  const ctx=this.ctx,t=ctx.currentTime,peak=Math.max(.0005,Math.min(.42,intensity*gainScale));
  const src=ctx.createBufferSource();src.buffer=this.noise;src.playbackRate.value=.75+Math.random()*.9;
  const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=centreHz;f.Q.value=1.1;
  const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  src.connect(f).connect(g).connect(this.mix);
  src.start(t,Math.random()*1.2,Math.min(1,duration+.05));
  this[field]=(this[field]||0)+1;
  src.onended=()=>{try{f.disconnect();g.disconnect();}catch{}this[field]=Math.max(0,(this[field]||1)-1);};
 }
 setVolume(v){if(this.master&&this.ctx)smooth(this.master.gain,masterGain(v,1),this.ctx,.06);}
 dispose(){
  if(this.popTimer){clearTimeout(this.popTimer);this.popTimer=null;}
  if(this.misfireTimer){clearTimeout(this.misfireTimer);this.misfireTimer=null;}
  try{for(const a of this.exhaust){a.osc.stop();a.osc.disconnect();a.gain.disconnect();}
   for(const l of this.lope||[]){try{l.osc.stop();}catch{}l.osc.disconnect();l.g.disconnect();}
   for(const n of [this.rumbleOsc,this.noiseSrc,this.clatterSrc,this.tickSrc,this.ringOsc,this.knockSrc,this.hissSrc,this.whistle,this.motorOsc,this.motorOsc2]){try{n?.stop();}catch{}n?.disconnect?.();}
   this.ctx?.close();
  }catch{}
  this.ctx=null;this.engine=null;this.master=null;this.exhaust=[];this.lope=[];
 }
}
