// Procedural, physics-driven engine sound (Web Audio API), v3.3.0.
// The synthesis model is pure (audioModel.js); this class only builds the
// audio graph and applies its parameters. No recordings are used.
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
 makeDriveCurve(){const n=1024,curve=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;curve[i]=Math.tanh(x*1.6)/Math.tanh(1.6);}return curve;}
 noiseBuffer(seconds=2){
  const rate=this.ctx.sampleRate,len=Math.floor(rate*seconds),buf=this.ctx.createBuffer(1,len,rate),d=buf.getChannelData(0);
  let seed=0x2f6e2b1;for(let i=0;i<len;i++){seed=(seed*1664525+1013904223)>>>0;d[i]=(seed/4294967296)*2-1;}
  return buf;
 }
 buildGraph(){
  const ctx=this.ctx;
  this.noise=this.noiseBuffer(2);
  this.mix=ctx.createGain();this.mix.gain.value=1;
  // Gentle saturation then a hard limiter/compressor keeps impulsive exhaust peaks from clipping.
  this.drive=ctx.createWaveShaper();this.drive.curve=this.makeDriveCurve();this.drive.oversample='2x';
  this.limiter=ctx.createDynamicsCompressor();this.limiter.threshold.value=-16;this.limiter.knee.value=10;this.limiter.ratio.value=12;this.limiter.attack.value=.003;this.limiter.release.value=.12;
  this.master=ctx.createGain();this.master.gain.value=0;
  this.driveIn=ctx.createGain();this.driveIn.gain.value=1;
  this.mix.connect(this.driveIn).connect(this.drive).connect(this.limiter).connect(this.master).connect(ctx.destination);
  // Exhaust banks (up to two exhaust manifolds, panned left/right).
  this.exhaustFilter=ctx.createBiquadFilter();this.exhaustFilter.type='lowpass';this.exhaustFilter.frequency.value=900;this.exhaustFilter.Q.value=.9;
  this.exhaustBus=ctx.createGain();this.exhaustBus.gain.value=1;
  this.exhaustFilter.connect(this.exhaustBus).connect(this.mix);
  for(let i=0;i<2;i++){
   const osc=ctx.createOscillator(),gain=ctx.createGain();gain.gain.value=0;
   osc.connect(gain);
   if(typeof ctx.createStereoPanner==='function'){const pan=ctx.createStereoPanner();pan.pan.value=i===0?-.35:.35;gain.connect(pan).connect(this.exhaustFilter);}
   else gain.connect(this.exhaustFilter);
   osc.start();this.exhaust.push({osc,gain});
  }
  // Half-order rumble oscillator (odd-cylinder / boxer growl).
  this.rumbleOsc=ctx.createOscillator();this.rumbleOsc.type='sawtooth';this.rumbleGain=ctx.createGain();this.rumbleGain.gain.value=0;this.rumbleOsc.connect(this.rumbleGain).connect(this.exhaustFilter);this.rumbleOsc.start();
  // Combustion / intake roughness noise bed.
  this.noiseSrc=ctx.createBufferSource();this.noiseSrc.buffer=this.noise;this.noiseSrc.loop=true;
  this.noiseFilter=ctx.createBiquadFilter();this.noiseFilter.type='bandpass';this.noiseFilter.frequency.value=260;this.noiseFilter.Q.value=.8;
  this.noiseGain=ctx.createGain();this.noiseGain.gain.value=0;this.noiseSrc.connect(this.noiseFilter).connect(this.noiseGain).connect(this.mix);this.noiseSrc.start();
  // Diesel combustion clatter (low-mid resonant noise, decorrelated copy).
  this.clatterSrc=ctx.createBufferSource();this.clatterSrc.buffer=this.noise;this.clatterSrc.loop=true;this.clatterSrc.playbackRate.value=1.37;
  this.clatterFilter=ctx.createBiquadFilter();this.clatterFilter.type='bandpass';this.clatterFilter.frequency.value=110;this.clatterFilter.Q.value=2.2;
  this.clatterGain=ctx.createGain();this.clatterGain.gain.value=0;this.clatterSrc.connect(this.clatterFilter).connect(this.clatterGain).connect(this.mix);this.clatterSrc.start();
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
  // Hybrid / EV inverter whine: fundamental saw + upper harmonic.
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
  const perBank=p.exhaustGain*(this.bankCount>1?.46:.7);
  for(let i=0;i<2;i++){
   const a=this.exhaust[i];
   smooth(a.osc.frequency,Math.max(1,p.cycleHz),ctx,.04);
   smooth(a.gain.gain,this.bankCount>1?perBank:(i===0?p.exhaustGain*.7:0),ctx,.045);
  }
  smooth(this.exhaustFilter.frequency,p.cutoffHz,ctx,.06);
  smooth(this.exhaustFilter.Q,p.filterQ,ctx,.08);
  smooth(this.rumbleOsc.frequency,Math.max(1,p.cycleHz),ctx,.05);
  smooth(this.rumbleGain.gain,p.rumbleGain*.5,ctx,.06);
  smooth(this.noiseFilter.frequency,140+p.rpm*.045+p.load*260,ctx,.08);
  smooth(this.noiseGain.gain,p.combustion&&p.running?p.noiseGain:0,ctx,.08);
  smooth(this.driveIn.gain,p.tuningDrive??1,ctx,.1);
  smooth(this.clatterFilter.frequency,p.dieselClatterHz+p.rpm*.02,ctx,.08);
  smooth(this.clatterSrc.playbackRate,Math.max(.5,Math.min(3.4,p.rpm/1200+1)),ctx,.2);
  smooth(this.clatterGain.gain,p.dieselClatterGain,ctx,.05);
  const ringHz=p.twoStrokeGain>0?p.twoStrokeHz:p.rotaryHz;
  smooth(this.ringOsc.frequency,Math.max(1,ringHz),ctx,.05);
  smooth(this.ringGain.gain,Math.max(p.twoStrokeGain,p.rotaryGain),ctx,.06);
  smooth(this.knockFilter.frequency,p.knockHz,ctx,.05);
  smooth(this.knockGain.gain,p.knockGain,ctx,.04);
  smooth(this.hissFilter.frequency,p.boostLeakHissHz,ctx,.08);
  smooth(this.hissGain.gain,p.boostLeakHissGain,ctx,.06);
  smooth(this.whistle.frequency,p.turboWhistleHz,ctx,.09);
  smooth(this.whistleGain.gain,p.turboWhistleGain,ctx,.08);
  smooth(this.motorOsc.frequency,Math.max(1,p.motorWhineHz),ctx,.06);
  smooth(this.motorOsc2.frequency,Math.max(1,p.motorWhineHz*2.02),ctx,.06);
  smooth(this.motorFilter.frequency,Math.max(500,p.motorWhineHz*3+500),ctx,.08);
  smooth(this.motorGain.gain,p.motorWhineGain,ctx,.07);
  // Overrun / rev-limiter pops.
  if(p.popRateHz>.4)this.schedulePop();else if(this.popTimer){clearTimeout(this.popTimer);this.popTimer=null;}
  // Misfire: irregular combustion pops.
  if(p.misfirePopHz>.2)this.scheduleMisfire();else if(this.misfireTimer){clearTimeout(this.misfireTimer);this.misfireTimer=null;}
  // Blow-off / wastegate flutter when the throttle closes under boost.
  const prev=this.lastState;
  const ev=prev?blowOffEvent(prev,{throttle:state.throttle??0,boost:state.boost??0,fuelCut:!!state.fuelCut}):{trigger:false};
  if(ev.trigger&&now-this.lastBlow>.35){this.lastBlow=now;this.emitBurst(ev.intensity*Math.min(1.6,.6+.4*(p.popScale??1)),ev.duration,1500,.24);}
  this.lastState={throttle:state.throttle??0,boost:state.boost??0,fuelCut:!!state.fuelCut};
 }
 schedulePop(){
  if(this.popTimer||!this.ctx)return;
  const loop=()=>{
   this.popTimer=null;
   const p=this.lastParams;
   if(!p||p.popRateHz<=.4||!this.ctx||this.ctx.state!=='running')return;
   this.emitBurst(p.popGain, .07+Math.random()*.05, 240+Math.random()*560, .5, MAX_POP_VOICES,'popVoices');
   const ms=1000/p.popRateHz*(.55+Math.random()*.9);
   this.popTimer=setTimeout(loop,Math.max(55,Math.min(1200,ms)));
  };
  this.popTimer=setTimeout(loop,60);
 }
 scheduleMisfire(){
  if(this.misfireTimer||!this.ctx)return;
  const loop=()=>{
   this.misfireTimer=null;
   const p=this.lastParams;
   if(!p||p.misfirePopHz<=.2||!this.ctx||this.ctx.state!=='running')return;
   this.emitBurst(p.misfirePopGain*(.55+Math.random()*.7),.05+Math.random()*.09,70+Math.random()*220,.9,MAX_POP_VOICES,'popVoices');
   const ms=1000/p.misfirePopHz*(.45+Math.random()*1.1);
   this.misfireTimer=setTimeout(loop,Math.max(45,Math.min(900,ms)));
  };
  this.misfireTimer=setTimeout(loop,90);
 }
 // Short filtered-noise transient (pop / blow-off). Bounded by a voice cap.
 emitBurst(intensity,duration,centreHz,gainScale=1,max=MAX_BURST_VOICES,field='burstVoices'){
  if(!this.ctx||this.ctx.state!=='running')return;
  if((this[field]||0)>=max)return;
  const ctx=this.ctx,t=ctx.currentTime,peak=Math.max(.0005,Math.min(.55,intensity*gainScale));
  const src=ctx.createBufferSource();src.buffer=this.noise;src.playbackRate.value=.75+Math.random()*.9;
  const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=centreHz;f.Q.value=1.2;
  const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  src.connect(f).connect(g).connect(this.mix);
  src.start(t,Math.random()*1.2,Math.min(1,duration+.05));
  this[field]=(this[field]||0)+1;
  src.onended=()=>{try{f.disconnect();g.disconnect();}catch{}this[field]=Math.max(0,(this[field]||1)-1);};
 }
 setVolume(v){if(this.master&&this.ctx)smooth(this.master.gain,masterGain(v,1),this.ctx,.05);}
 dispose(){
  if(this.popTimer){clearTimeout(this.popTimer);this.popTimer=null;}
  if(this.misfireTimer){clearTimeout(this.misfireTimer);this.misfireTimer=null;}
  try{for(const a of this.exhaust){a.osc.stop();a.osc.disconnect();a.gain.disconnect();}
   for(const n of [this.rumbleOsc,this.noiseSrc,this.clatterSrc,this.ringOsc,this.knockSrc,this.hissSrc,this.whistle,this.motorOsc,this.motorOsc2]){try{n?.stop();}catch{}n?.disconnect?.();}
   this.ctx?.close();
  }catch{}
  this.ctx=null;this.engine=null;this.master=null;this.exhaust=[];
 }
}
