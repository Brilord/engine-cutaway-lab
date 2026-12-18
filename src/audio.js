import {cylinders} from './engine.js';
// A procedural exhaust waveform, not recordings of actual vehicles.
export class EngineAudio {
 constructor(){this.ctx=null;this.source=null;this.gain=null;this.filter=null;this.whistle=null;this.whistleGain=null;}
 async start(engine,rpm,volume){
  if(!this.ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw new Error('Web Audio is unavailable.');this.ctx=new AC();this.gain=this.ctx.createGain();this.gain.gain.value=0;this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=2500;const limiter=this.ctx.createDynamicsCompressor();this.filter.connect(this.gain).connect(limiter).connect(this.ctx.destination);this.whistle=this.ctx.createOscillator();this.whistle.type='sine';this.whistle.frequency.value=300;this.whistleGain=this.ctx.createGain();this.whistleGain.gain.value=0;this.whistle.connect(this.whistleGain).connect(this.gain);this.whistle.start();}
  await this.ctx.resume();this.setEngine(engine,rpm);this.setVolume(volume);
 }
 setEngine(engine,rpm){
  if(!this.ctx)return;this.source?.stop();this.source?.disconnect();
  const rate=this.ctx.sampleRate, duration=(engine.twoStroke||engine.rotary?60:120)/1800, len=Math.round(duration*rate), buffer=this.ctx.createBuffer(2,len,rate), cs=cylinders(engine);
  for(let ch=0;ch<2;ch++){
   const data=buffer.getChannelData(ch);let peak=0;
   for(let i=0;i<len;i++){
    let v=0;const t=i/len;
    for(const c of cs){const offset=engine.order.indexOf(c.number)/cs.length;const dt=((t-offset+1)%1)*duration;
     const weight=c.bank===0?1:((ch===0&&c.bank===1)||(ch===1&&c.bank===-1)?1:.42);
     const resonance=engine.id.includes('diesel')||engine.id==='truck13'||engine.id==='marine100'?82:engine.id==='v8c'?105:engine.id==='v8f'?185:125+cs.length*8;
     const envelope=Math.exp(-dt*480)*(1-Math.exp(-dt*3500));
     v+=weight*envelope*(Math.sin(2*Math.PI*resonance*dt)+.42*Math.sin(2*Math.PI*resonance*2.6*dt)+.16*Math.sin(2*Math.PI*980*dt));
    }data[i]=v;peak=Math.max(peak,Math.abs(v));
   }
   for(let i=0;i<len;i++)data[i]*=.65/Math.max(1,peak);
  }
  this.source=this.ctx.createBufferSource();this.source.buffer=buffer;this.source.loop=true;this.source.playbackRate.value=rpm/1800;this.source.connect(this.filter);this.source.start();
 }
 update(rpm,turboRPM=0,boost=0,load=0){if(!this.ctx||!this.source)return;this.source.playbackRate.setTargetAtTime(rpm/1800,this.ctx.currentTime,.045);this.filter.frequency.setTargetAtTime(Math.min(6500,550+rpm*.40+load*1800),this.ctx.currentTime,.05);this.whistle?.frequency.setTargetAtTime(300+turboRPM*.018,this.ctx.currentTime,.08);this.whistleGain?.gain.setTargetAtTime(Math.min(.11,boost*.055),this.ctx.currentTime,.08);}
 setVolume(v){if(this.gain)this.gain.gain.setTargetAtTime(v*.32,this.ctx.currentTime,.05);}
 dispose(){try{this.whistle?.stop();}catch{}if(this.source){try{this.source.stop();}catch{}this.source.disconnect();}this.ctx?.close();this.ctx=null;this.source=null;}
}
