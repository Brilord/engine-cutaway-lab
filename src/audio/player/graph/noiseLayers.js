// Module: audio/player/graph/noiseLayers — roughness noise bed, intake honk, diesel clatter, valvetrain tick,
// two-stroke/rotary ring, rotary wing/brap, V12 sheen, knock, boost-leak hiss and turbo whistle.
import {smooth} from '../util.js';
export const noiseLayers={
 buildNoiseLayers(){
  const ctx=this.ctx;
  this.noise=this.noiseBuffer(2);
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
  // Turbo spool whistle (v4.4.0: lowered/warm sine) and a warm band-passed spool-air whoosh underneath it.
  this.whistle=ctx.createOscillator();this.whistle.type='sine';this.whistleGain=ctx.createGain();this.whistleGain.gain.value=0;this.whistle.connect(this.whistleGain).connect(this.mix);this.whistle.start();
  this.spoolSrc=ctx.createBufferSource();this.spoolSrc.buffer=this.noise;this.spoolSrc.loop=true;this.spoolSrc.playbackRate.value=.92;
  this.spoolFilter=ctx.createBiquadFilter();this.spoolFilter.type='bandpass';this.spoolFilter.frequency.value=620;this.spoolFilter.Q.value=.8;
  this.spoolGain=ctx.createGain();this.spoolGain.gain.value=0;this.spoolSrc.connect(this.spoolFilter).connect(this.spoolGain).connect(this.mix);this.spoolSrc.start();
 },
 updateNoiseLayers(p,ctx){
  smooth(this.noiseFilter.frequency,140+p.rpm*.045+p.load*260,ctx,.09);
  smooth(this.noiseGain.gain,p.running?p.noiseGain:0,ctx,.09);
  smooth(this.intakeFilter.frequency,p.intakeHz,ctx,.09);
  smooth(this.intakeGain.gain,p.intakeGain,ctx,.085);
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
  smooth(this.spoolFilter.frequency,p.turboSpoolHz||620,ctx,.1);
  smooth(this.spoolGain.gain,p.turboSpoolGain||0,ctx,.09);
 },
};
