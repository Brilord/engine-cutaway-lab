// 모듈: audio/model/firing — 책임: 점화 간격·뱅크 패턴·톤 프로파일·펄스 형상(순수). 의존: core만. 공개: audio/model/index.js. 테스트: tests/audio-model.test.js
import {cylinders} from '../../core/engine/engine.js';

export const finite=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
export const MAX_HARMONICS=256;
export const REFERENCE_RPM=1200;
const isDieselEngine=engine=>/diesel|truck13|marine100/i.test(engine?.id||'');
export const engineHasDieselNote=engine=>isDieselEngine(engine);

// Firing events per crankshaft revolution: 4-stroke = n/2, 2-stroke = n,
// twin-rotor Wankel = n (each rotor fires once per eccentric-shaft revolution).
export function eventsPerRevolution(engine){
 const n=engine?.order?.length||1;
 return engine?.twoStroke||engine?.rotary?n:n/2;
}
// Fundamental cycle frequency of the repeating exhaust waveform (Hz).
export function cycleFrequency(rpm,engine){
 const r=Math.max(0,finite(rpm,0));
 return r/60/(engine?.twoStroke||engine?.rotary?1:2);
}
// Mechanical firing (power-stroke) frequency in Hz: f = RPM·n/120 (4-stroke),
// RPM·n/60 (2-stroke) and RPM·n/60 for the twin-rotor rotary.
export function firingFrequency(rpm,engine){
 const r=Math.max(0,finite(rpm,0));
 const n=engine?.order?.length||1;
 const perRev=engine?.twoStroke||engine?.rotary?n:n/2;
 return r/60*perRev;
}
export function cycleDegrees(engine){return engine?.twoStroke||engine?.rotary?360:720;}
// Firing schedule in crank degrees 0..cycleDeg, in firing order.
export function firingSchedule(engine){
 const n=engine?.order?.length||1,cyc=cycleDegrees(engine);
 const cs=cylinders(engine),order=engine?.order||[1];
 return order.map((num,slot)=>{
  const c=cs.find(x=>x.number===num)||{number:num,bank:0};
  return {slot,cylinder:num,bank:c.bank,phaseDeg:slot/n*cyc};
 });
}
// Per-bank exhaust pulse pattern: the spacing of pulses that arrive at one
// exhaust manifold. Crossplane V8 banks receive uneven intervals
// (270/180/90/180°) while a flat-plane V8 alternates banks so every bank sees
// even 180° pulses; a boxer pairs two pulses per bank then a gap.
export function bankPattern(engine){
 const sched=firingSchedule(engine),cyc=cycleDegrees(engine);
 const ids=[...new Set(sched.map(e=>e.bank))];
 const banks=ids.map(bank=>{
  const phases=sched.filter(e=>e.bank===bank).map(e=>e.phaseDeg).sort((a,b)=>a-b);
  const intervals=phases.map((p,i)=>{const next=i+1<phases.length?phases[i+1]:phases[0]+cyc;return +(next-p).toFixed(3);});
  const min=Math.min(...intervals),max=Math.max(...intervals);
  return {bank,phases,intervals,irregular:max-min>1e-6,irregularity:intervals.length?+((max-min)/Math.max(1e-6,cyc/intervals.length)).toFixed(3):0};
 });
 const schedBanks=sched.map(e=>e.bank);
 const alternates=schedBanks.length>2&&schedBanks.every((b,i)=>i===0||b!==schedBanks[i-1]);
 return {banks,alternates};
}
// Acoustic pulse shape (in crank degrees) per engine architecture.
export function toneProfile(engine){
 const n=engine?.order?.length||1,twoStroke=!!engine?.twoStroke,rotary=!!engine?.rotary,diesel=isDieselEngine(engine);
 const cyc=cycleDegrees(engine),spacing=cyc/n;
 const boxer=!!engine?.boxer||/boxer/i.test(engine?.id||'');
 const odd=!twoStroke&&!rotary&&n>1&&n%2===1;
 return {
  cycleDeg:cyc,spacingDeg:spacing,twoStroke,rotary,diesel,
  riseDeg:Math.max(1.2,spacing*(diesel?.05:.07)),
  decayDeg:spacing*(diesel?.42:twoStroke?.5:rotary?.38:.55),
  ringDeg:spacing/(diesel?2.0:twoStroke?2.8:rotary?3.2:2.4),
  ringDepth:diesel?.55:twoStroke?.5:rotary?.45:.32,
  // Half-order rumble added for odd-cylinder 4-strokes (I3/I5/radial), boxers
  // and the coupled pairs of boxer layouts — the barrel/cross-plane growl.
  rumble:(odd||boxer||engine?.radial)?((n===3||/boxer4/i.test(engine?.id||'')||engine?.boxer)?.3:n===5?.16:.2):0,
  harmonicTilt:diesel?.7:twoStroke?.45:rotary?.55:.85,
 };
}
export function pulseShape(d,deg,profile){
 let x=d%deg;if(x<0)x+=deg;
 const env=(1-Math.exp(-x/profile.riseDeg))*Math.exp(-x/profile.decayDeg);
 const ring=Math.sin(2*Math.PI*x/profile.ringDeg+.6);
 return env*(1+profile.ringDepth*ring);
}
