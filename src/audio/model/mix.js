// 모듈: audio/model/mix — 책임: A/V 밴드·포먼트·밴드패스 응답·밴드 에너지(순수). 의존: core, audio/model/firing, audio/model/waveform.
import {clamp} from '../../core/math/physicsMath.js';
import {finite,MAX_HARMONICS,toneProfile,firingFrequency,cycleFrequency} from './firing.js';
import {exhaustHarmonics} from './waveform.js';

// ===== v3.10.0 tone engine: exhaust/header formants, idle life, load dynamics, soft clipping =====
// Mix bands tuned for phone speakers: keep the body in the mid-bass (90–350 Hz) and
// mid-growl (500–1800 Hz) instead of spending headroom on inaudible sub-bass.
export const AUDIO_MIX=Object.freeze({subCutHz:36,midBassLow:90,midBassHigh:350,growlLow:500,growlHigh:1800});
// Resonance centres (Hz) of the muffler/header mid-bass chamber, the mid-growl chamber
// and the intake honk, derived from the engine architecture, rpm and load.
export function formantBands(engine,{rpm=1000,load=0}={}){
 const profile=toneProfile(engine);
 const r=clamp(finite(rpm,0),0,20000),l=clamp(finite(load,0),0,1),firing=firingFrequency(r,engine);
 const midBassHz=clamp(profile.diesel?104+firing*.95+r*.014+l*40:82+firing*.90+r*.010+l*35,90,350);
 const growlHz=clamp(520+r*.10+l*420+(profile.twoStroke?180:profile.rotary?110:profile.diesel?-90:0),420,1800);
 const intakeHz=clamp(170+r*.075+l*300+(profile.diesel?0:25),160,1500);
 return {firingHz:+firing.toFixed(2),midBassHz:+midBassHz.toFixed(1),growlHz:+growlHz.toFixed(1),intakeHz:+intakeHz.toFixed(1),midBassQ:profile.diesel?2.4:2.0,growlQ:profile.diesel?1.4:1.3};
}
// Approximate magnitude response of a 2nd-order band-pass at `freq`.
export function bandpassMagnitude(freq,centre,q=1.6){
 const f=Math.max(1e-3,freq),c=Math.max(1,centre),qq=Math.max(.1,q);
 return 1/Math.sqrt(1+Math.pow(qq*(f/c-c/f),2));
}
// Offline spectral balance check: shares of the exhaust harmonics landing in each mix band
// after the formant weighting (used by tests to verify the mobile balance and layout differences).
export function exhaustBandEnergy(engine,{rpm=3000,load=.5,bank=null,harmonics=24}={}){
 const H=clamp(Math.round(harmonics),4,MAX_HARMONICS),h=exhaustHarmonics(engine,{bank,harmonics:H});
 const cf=cycleFrequency(rpm,engine)||1,f=formantBands(engine,{rpm,load});
 const bands={sub:0,midBass:0,growl:0,high:0};
 for(let k=1;k<=H;k++){
  const hz=k*cf,mag=Math.hypot(h.real[k],h.imag[k]);
  if(!(mag>1e-7))continue;
  if(hz<90)bands.sub+=mag*(1-hz/90*.5);
  bands.midBass+=mag*bandpassMagnitude(hz,f.midBassHz,f.midBassQ);
  bands.growl+=mag*bandpassMagnitude(hz,f.growlHz,f.growlQ);
  if(hz>1500)bands.high+=mag*clamp((hz-1500)/2500,0,1);
 }
 const total=bands.sub+bands.midBass+bands.growl+bands.high||1;
 return {midBassShare:+(bands.midBass/total).toFixed(4),growlShare:+(bands.growl/total).toFixed(4),subShare:+(bands.sub/total).toFixed(4),highShare:+(bands.high/total).toFixed(4),bands};
}
