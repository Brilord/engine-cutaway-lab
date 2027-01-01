// Module: audio/player — transient voice scheduling (rev-limiter pops, deceleration burbles, misfire pops, blow-off / shift-cut bursts).
import {MAX_POP_VOICES,MAX_BURST_VOICES,MAX_BURBLE_VOICES} from './util.js';
export const voices={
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
 },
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
 },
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
 },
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
 },
};
