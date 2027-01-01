// Module: audio/player — procedural room impulse response, white-noise buffer and soft-clip curve.
import {EXHAUST_ROOMS} from '../model/index.js';
import {clamp} from './util.js';

// Warm soft clip: gentle symmetric tanh curve, normalised to the [-1,1] WaveShaper input domain.
export function makeDriveCurve(drive=1.35){
 const d=Math.max(.2,Math.min(4,drive)),n=2048,curve=new Float32Array(n),norm=Math.tanh(d);
 for(let i=0;i<n;i++){const x=i/(n-1)*2-1;curve[i]=Math.tanh(x*d)/norm;}
 return curve;
}
export function createNoiseBuffer(ctx,seconds=2){
 const rate=ctx.sampleRate,len=Math.floor(rate*seconds),buf=ctx.createBuffer(1,len,rate),d=buf.getChannelData(0);
 let seed=0x2f6e2b1;for(let i=0;i<len;i++){seed=(seed*1664525+1013904223)>>>0;d[i]=(seed/4294967296)*2-1;}
 return buf;
}
// Procedural stereo impulse response for the selected room (no recordings):
// exponentially decaying, damped noise with optional flutter echoes (tunnel).
export function createRoomImpulse(ctx,room){
 const r=EXHAUST_ROOMS[room]||EXHAUST_ROOMS.street,rate=ctx.sampleRate;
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
export const roomImpulseMethods={
 makeDriveCurve(drive=1.35){return makeDriveCurve(drive);},
 noiseBuffer(seconds=2){return createNoiseBuffer(this.ctx,seconds);},
 makeRoomImpulse(room){return createRoomImpulse(this.ctx,room);},
};
