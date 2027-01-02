// v4.5.0 muffler tuning & 3-band sound EQ (pure). Muffler presets (Stock / Sport / Titanium /
// Straight-pipe) plus low/mid/high EQ (dB), resonance and pop & bang strength layer on top of the
// v3.5 exhaust tuning. Safety clamps keep the v4.4.0 turbo high-frequency budget (whistle ceiling,
// warm low-pass) and the v4.2.0 ultra-quiet electric motor budget intact: the high shelf is trimmed
// on forced-induction engines and the exhaust low-pass can never run away past a small ceiling.
import {clamp} from '../../core/math/physicsMath.js';
import {TURBO_AUDIO} from './turboTone.js';

import {MUFFLER_PRESET_IDS,MUFFLER_LIMITS,MUFFLER_PRESETS,MUFFLER_DEFAULTS,MUFFLER_BANDS,normalizeMuffler,mufflerPresetValues} from '../../core/data/mufflerSpecs.js';
export {MUFFLER_PRESET_IDS,MUFFLER_LIMITS,MUFFLER_PRESETS,MUFFLER_DEFAULTS,MUFFLER_BANDS,normalizeMuffler,mufflerPresetValues};

const num=(v,f)=>Number.isFinite(+v)?+v:f;
// Resolve a muffler state into bounded audio multipliers and filter settings.
// `forcedInduction` trims the high shelf and caps the low-pass ceiling (v4.4.0 turbo warmth).
export function mufflerTuning(input={}, {forcedInduction=false}={}){
  const m=normalizeMuffler(input),p=MUFFLER_PRESETS[m.preset];
  const lowDb=clamp(m.eqLow+(forcedInduction?0:0),MUFFLER_LIMITS.eqDbMin,forcedInduction?MUFFLER_LIMITS.turboEQLowMaxDb:MUFFLER_LIMITS.eqDbMax);
  const midDb=clamp(m.eqMid,MUFFLER_LIMITS.eqDbMin,MUFFLER_LIMITS.eqDbMax);
  const highDb=clamp(m.eqHigh,MUFFLER_LIMITS.eqDbMin,forcedInduction?MUFFLER_LIMITS.turboEqHighMaxDb:MUFFLER_LIMITS.eqDbMax);
  const cutoffRaw=p.cutoff*(1+midDb*.006+highDb*.0035);
  const cutoffScale=clamp(cutoffRaw,MUFFLER_LIMITS.minCutoffScale,MUFFLER_LIMITS.maxCutoffScale);
  const level=clamp(p.level*(1+lowDb*.012+midDb*.006),MUFFLER_LIMITS.minLevel,MUFFLER_LIMITS.maxLevel);
  const drive=clamp(p.drive*(1+m.resonance*.08+Math.max(0,midDb)*.01),.8,MUFFLER_LIMITS.maxDrive);
  const pop=clamp(p.pop*(1+.25*Math.max(0,midDb)*.1),.8,MUFFLER_LIMITS.maxPop);
  const resonance=m.resonance;
  const resonanceHz=MUFFLER_LIMITS.resonanceHzMin+resonance*MUFFLER_LIMITS.resonanceHzSpan;
  const resonanceQ=MUFFLER_LIMITS.resonanceQMin+resonance*MUFFLER_LIMITS.resonanceQSpan;
  const resonanceDb=resonance<=0?0:+(resonance*MUFFLER_LIMITS.maxResonanceDb).toFixed(2);
  return {...m,forcedInduction:!!forcedInduction,
    lowDb:+lowDb.toFixed(2),midDb:+midDb.toFixed(2),highDb:+highDb.toFixed(2),
    level:+level.toFixed(4),cutoffScale:+cutoffScale.toFixed(4),drive:+drive.toFixed(3),pop:+pop.toFixed(3),
    resonanceHz:+resonanceHz.toFixed(1),resonanceQ:+resonanceQ.toFixed(2),resonanceDb,
    turboEqTrimmed:!!forcedInduction&&m.eqHigh>MUFFLER_LIMITS.turboEqHighMaxDb};
}
// Low-pass ceiling for a turbo/supercharged engine given the muffler cutoff multiplier.
// Stock muffler (1.0) → exactly the v4.4.0 ceiling; never above ceiling × turboCutoffCeilingScale.
export function turboCutoffCeiling(cutoffScale=1){
  const k=clamp((clamp(num(cutoffScale,1),MUFFLER_LIMITS.minCutoffScale,MUFFLER_LIMITS.maxCutoffScale)-1)/.24,0,1);
  return TURBO_AUDIO.cutoffCeilingHz*(1+(MUFFLER_LIMITS.turboCutoffCeilingScale-1)*k);
}
