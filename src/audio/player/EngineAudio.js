// Procedural, physics-driven engine sound (Web Audio API), v3.20.0 modular player.
// The synthesis model is pure (audio/model); this class only builds the
// audio graph (delegated to graph/* modules) and applies its parameters. No recordings are used.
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
import {audioParams,blowOffEvent,shiftCutEvent,bankPattern,richExhaustHarmonics} from '../model/index.js';
import {MAX_POP_VOICES,MAX_BURST_VOICES} from './util.js';
import {roomImpulseMethods} from './roomImpulse.js';
import {masterChain} from './graph/masterChain.js';
import {exhaustSources} from './graph/exhaustSources.js';
import {exhaustBus} from './graph/exhaustBus.js';
import {noiseLayers} from './graph/noiseLayers.js';
import {motorLayer} from './graph/motorLayer.js';
import {voices} from './voices.js';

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
 buildGraph(){
  this.buildMasterChain();
  this.buildExhaustSources();
  this.buildExhaustBus();
  this.buildNoiseLayers();
  this.buildMotorLayer();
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
  this.updateExhaustSources(p,ctx);
  this.updateExhaustBus(p,ctx);
  this.updateMaster(p,ctx);
  this.updateNoiseLayers(p,ctx);
  this.updateMotorLayer(p,ctx);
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
// Graph builders, parameter smoothing and voice scheduling are mixed in from audio/player/{graph/*,voices,roomImpulse}.
Object.assign(EngineAudio.prototype,roomImpulseMethods,masterChain,exhaustSources,exhaustBus,noiseLayers,motorLayer,voices);
