// Module: audio/player/graph/exhaustSources — bank PeriodicWave oscillators, idle-lope LFOs and half-order rumble.
import {smooth} from '../util.js';
export const exhaustSources={
 buildExhaustSources(){
  const ctx=this.ctx;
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
 },
 updateExhaustSources(p,ctx){
  // The bank oscillators keep running at the higher of the combustion level and the overrun
  // rumble level so releasing the throttle never drops the source to silence mid-ramp.
  const perBank=p.sourceGain*(this.bankCount>1?.46:.64);
  for(let i=0;i<2;i++){
   const a=this.exhaust[i];
   smooth(a.osc.frequency,Math.max(1,p.cycleHz),ctx,.045);
   smooth(a.gain.gain,this.bankCount>1?perBank:(i===0?perBank:0),ctx,.09);
  }
  // Idle lope LFOs (depth fades to zero as revs/load rise).
  for(const l of this.lope){smooth(l.osc.frequency,Math.max(.05,p.lopeRateHz*l.mul),ctx,.15);smooth(l.g.gain,p.lopeDepth*l.share,ctx,.1);}
  smooth(this.rumbleOsc.frequency,Math.max(1,p.cycleHz),ctx,.05);
  smooth(this.rumbleGain.gain,p.rumbleGain*.5,ctx,.09);
 },
};
