// 모듈: audio/model/events — 책임: 시프트컷·아이들 롤·소프트클립·블로오프·마스터게인(순수). 의존: core, audio/model/firing.
import {clamp} from '../../core/math/physicsMath.js';
import {finite} from './firing.js';

// Shift-cut / ignition-cut transient: fuel cut beginning under power (upshift, quick throttle dip at
// high rpm) or a large rpm drop while on the throttle (gear change) emits a short crack/fart.
export function shiftCutEvent(previous={},next={}){
 const prevRpm=Math.max(0,finite(previous.rpm,0)),rpm=Math.max(0,finite(next.rpm,0));
 const throttle=clamp(finite(next.throttle,0),0,1),prevThrottle=clamp(finite(previous.throttle,0),0,1);
 const cut=!previous.fuelCut&&!!next.fuelCut;
 const drop=prevRpm-rpm;
 const underPower=cut&&(throttle>.3||prevThrottle>.3)&&prevRpm>1500;
 const upshift=prevRpm>1500&&drop>Math.max(700,prevRpm*.22)&&throttle>.15;
 if(!underPower&&!upshift)return {trigger:false,intensity:0,kind:'none'};
 const strength=clamp(underPower?(.35+.5*prevThrottle)*(prevRpm/7000+.25):drop/3000,.2,1);
 return {trigger:true,intensity:+strength.toFixed(3),kind:underPower?'ignition-cut':'shift-drop'};
}
// Idle life: a subtle cyclic lope (slow surge + faster per-cycle wobble) so a settled
// idle is never a perfectly steady drone. Deterministic (no RNG state) and bounded.
export function idleLope(engine,{rpm=800,load=0,time=0,seed=0}={}){
 const r=clamp(finite(rpm,0),0,20000),l=clamp(finite(load,0),0,1),t=finite(time,0);
 const idle=clamp(1-(r-700)/1400,0,1)*clamp(1-l*2.2,0,1);
 const depth=clamp(.11*idle,0,.12);
 const rate=.55+(engine?.order?.length||4)*.08;
 const slow=Math.sin(2*Math.PI*rate*t+seed);
 const mid=Math.sin(2*Math.PI*rate*2.37*t+1.7+seed*.5);
 const fast=Math.sin(2*Math.PI*rate*5.1*t+.4+seed*1.3);
 const wave=.6*slow+.28*mid+.12*fast;
 return {depth:+depth.toFixed(4),lope:+wave.toFixed(4),gainMod:+(1+depth*wave).toFixed(4),pitchMod:+(1+depth*.15*mid).toFixed(4),rateHz:+rate.toFixed(2)};
}
// Warm soft clipper (tanh saturation normalised so ±1 input maps to ±1, never above).
export function softClip(x,drive=1.35){
 const d=clamp(finite(drive,1.35),.2,4),v=clamp(finite(x,0),-1,1);
 return Math.tanh(v*d)/Math.tanh(d);
}
// Blow-off / wastegate flutter trigger: boost was high and throttle just closed
// (or fuel cut began) — returns the burst intensity 0..1.
export function blowOffEvent(previous={},next={}){
 const prevBoost=clamp(finite(previous.boost,0),0,6),prevThrottle=clamp(finite(previous.throttle,0),0,1);
 const nextThrottle=clamp(finite(next.throttle,0),0,1);
 const cut=!previous.fuelCut&&!!next.fuelCut;
 if(prevBoost<.35)return {trigger:false,intensity:0,duration:0};
 if(prevThrottle<.35&&!cut)return {trigger:false,intensity:0,duration:0};
 if(nextThrottle>.2&&!cut)return {trigger:false,intensity:0,duration:0};
 const intensity=clamp(prevBoost/1.6,0,1);
 return {trigger:intensity>.15,intensity:+intensity.toFixed(3),duration:+(.16+.24*intensity).toFixed(3)};
}
// Safe volume curve: slider 0..1 → master gain 0..1 (compressor downstream).
export function masterGain(volume,intensity=1){
 return +clamp(finite(volume,0),0,1)*clamp(finite(intensity,1),0,1)*.5;
}
