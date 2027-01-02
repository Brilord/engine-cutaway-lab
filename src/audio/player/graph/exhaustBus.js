// Module: audio/player/graph/exhaustBus — layered exhaust filters (body, punch, growl, presence, low body, howl, overrun) and room convolution send.
import {smooth} from '../util.js';
import {EXHAUST_ROOMS,MUFFLER_BANDS} from '../../model/index.js';
export const exhaustBus={
 buildExhaustBus(){
  const ctx=this.ctx;
  // v4.5.0 muffler & 3-band EQ chain: every exhaust layer feeds the tone bus (low shelf 140 Hz →
  // resonance peak → high shelf 3.6 kHz) before the mix. The electric motor/inverter layer and the
  // intake/tick noise bypass it, so the v4.2.0 ultra-quiet EV budget is untouched by EQ settings.
  this.toneIn=ctx.createGain();this.toneIn.gain.value=1;
  this.eqLow=ctx.createBiquadFilter();this.eqLow.type='lowshelf';this.eqLow.frequency.value=MUFFLER_BANDS.lowHz;this.eqLow.gain.value=0;
  this.eqRes=ctx.createBiquadFilter();this.eqRes.type='peaking';this.eqRes.frequency.value=150;this.eqRes.Q.value=1;this.eqRes.gain.value=0;
  this.eqHigh=ctx.createBiquadFilter();this.eqHigh.type='highshelf';this.eqHigh.frequency.value=MUFFLER_BANDS.highHz;this.eqHigh.gain.value=0;
  this.toneOut=ctx.createGain();this.toneOut.gain.value=1;
  this.toneIn.connect(this.eqLow).connect(this.eqRes).connect(this.eqHigh).connect(this.toneOut).connect(this.mix);
  // Layer A — exhaust body (low-pass, existing cutoff behaviour), gated to running combustion.
  this.exhaustFilter=ctx.createBiquadFilter();this.exhaustFilter.type='lowpass';this.exhaustFilter.frequency.value=900;this.exhaustFilter.Q.value=.9;
  this.exhaustBus=ctx.createGain();this.exhaustBus.gain.value=0;
  this.exhaustMod.connect(this.exhaustFilter).connect(this.exhaustBus).connect(this.toneIn);
  // Layer B — mid-bass header/muffler formant (90–350 Hz): the body a phone speaker can play.
  this.punchFilter=ctx.createBiquadFilter();this.punchFilter.type='bandpass';this.punchFilter.frequency.value=170;this.punchFilter.Q.value=2.2;
  this.punchGain=ctx.createGain();this.punchGain.gain.value=0;
  this.exhaustMod.connect(this.punchFilter).connect(this.punchGain).connect(this.toneIn);
  // Layer C — mid-growl chamber (500–1800 Hz): harmonics open with rpm and throttle.
  this.growlFilter=ctx.createBiquadFilter();this.growlFilter.type='bandpass';this.growlFilter.frequency.value=760;this.growlFilter.Q.value=1.6;
  this.growlGain=ctx.createGain();this.growlGain.gain.value=0;
  this.exhaustMod.connect(this.growlFilter).connect(this.growlGain).connect(this.toneIn);
  // Layer C2 — v3.17.0 phone presence (200–800 Hz): keeps slow/low-firing engines audible on phone speakers.
  this.presenceFilter=ctx.createBiquadFilter();this.presenceFilter.type='bandpass';this.presenceFilter.frequency.value=340;this.presenceFilter.Q.value=1;
  this.presenceGain=ctx.createGain();this.presenceGain.gain.value=0;
  this.exhaustMod.connect(this.presenceFilter).connect(this.presenceGain).connect(this.toneIn);
  // Layer D — v3.11 backpressure / low body (60–220 Hz): muffler volume & chesty thump.
  this.lowBodyFilter=ctx.createBiquadFilter();this.lowBodyFilter.type='bandpass';this.lowBodyFilter.frequency.value=110;this.lowBodyFilter.Q.value=1.35;
  this.lowBodyGain=ctx.createGain();this.lowBodyGain.gain.value=0;
  this.exhaustMod.connect(this.lowBodyFilter).connect(this.lowBodyGain).connect(this.toneIn);
  // Layer E — v3.11 metallic howl / rasp (800–3500 Hz): opens with revs and load.
  this.howlFilter=ctx.createBiquadFilter();this.howlFilter.type='bandpass';this.howlFilter.frequency.value=1200;this.howlFilter.Q.value=1.9;
  this.howlGain=ctx.createGain();this.howlGain.gain.value=0;
  this.exhaustMod.connect(this.howlFilter).connect(this.howlGain).connect(this.toneIn);
  // Layer F — v3.11 overrun rumble: the exhaust keeps breathing when fuel is cut on lift-off.
  this.overrunFilter=ctx.createBiquadFilter();this.overrunFilter.type='bandpass';this.overrunFilter.frequency.value=220;this.overrunFilter.Q.value=.9;
  this.overrunBus=ctx.createGain();this.overrunBus.gain.value=1;
  this.exhaustMod.connect(this.overrunFilter).connect(this.overrunBus).connect(this.toneIn);
  // ---- v3.11 room: procedural convolution ambience (street / tunnel / dyno) on an exhaust send.
  this.reverbSend=ctx.createGain();this.reverbSend.gain.value=0;
  this.convolver=ctx.createConvolver();this.convolver.normalize=true;
  this.reverbGain=ctx.createGain();this.reverbGain.gain.value=1;
  this.exhaustMod.connect(this.reverbSend).connect(this.convolver).connect(this.reverbGain).connect(this.driveIn);
  this.setRoom(this.options.room||'street');
 },
 setRoom(room){
  const resolved=EXHAUST_ROOMS[room]?room:'street';
  if(resolved===this.roomId||!this.convolver)return;
  this.roomId=resolved;
  try{this.convolver.buffer=this.makeRoomImpulse(resolved);}catch{/* keep previous impulse */}
 },
 updateExhaustBus(p,ctx){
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
  // v4.5.0 muffler tone: 3-band EQ (dB) + resonance peak (params are already clamped in audioParams).
  smooth(this.eqLow.gain,p.eqLowDb||0,ctx,.12);
  smooth(this.eqRes.frequency,p.resonanceHz||150,ctx,.12);
  smooth(this.eqRes.Q,p.resonanceQ||1,ctx,.12);
  smooth(this.eqRes.gain,p.resonanceDb||0,ctx,.12);
  smooth(this.eqHigh.gain,p.eqHighDb||0,ctx,.12);
 },
};
