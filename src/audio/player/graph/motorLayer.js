// Module: audio/player/graph/motorLayer — hybrid / EV inverter whine: fundamental saw + upper harmonic, low-passed for a soft hum.
import {smooth} from '../util.js';
export const motorLayer={
 buildMotorLayer(){
  const ctx=this.ctx;
  // Hybrid / EV inverter whir: v4.2.0 triangle fundamental + upper sine harmonic, low-passed and near-silent (gain from ELECTRIC_NOISE).
  this.motorOsc=ctx.createOscillator();this.motorOsc.type='triangle';this.motorOsc2=ctx.createOscillator();this.motorOsc2.type='sine';
  this.motorFilter=ctx.createBiquadFilter();this.motorFilter.type='lowpass';this.motorFilter.frequency.value=2200;this.motorFilter.Q.value=1.4;
  this.motorGain=ctx.createGain();this.motorGain.gain.value=0;this.motorOsc.connect(this.motorFilter);this.motorOsc2.connect(this.motorFilter);this.motorFilter.connect(this.motorGain).connect(this.mix);this.motorOsc.start();this.motorOsc2.start();
 },
 updateMotorLayer(p,ctx){
  // v3.18.0: slower smoothing on the inverter whine so gear shifts and throttle changes glide
  // (no abrupt pitch or gain jolts) and a darker low-pass keeps the electric hum soft.
  smooth(this.motorOsc.frequency,Math.max(1,p.motorWhineHz),ctx,.18);
  smooth(this.motorOsc2.frequency,Math.max(1,p.motorWhineHz*2.02),ctx,.18);
  smooth(this.motorFilter.frequency,Math.max(420,p.motorWhineHz*2+420),ctx,.2);
  smooth(this.motorGain.gain,p.motorWhineGain,ctx,.2);
 },
};
