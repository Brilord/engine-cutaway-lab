// v4.5.0 muffler & 3-band EQ constants (pure data, core layer) so the UI (features) can read the
// preset ids/limits without importing the audio model. audio/model/muffler.js builds on these.
export const MUFFLER_PRESET_IDS=Object.freeze(['stock','sport','titanium','straight']);
export const MUFFLER_LIMITS=Object.freeze({
  eqDbMin:-9, eqDbMax:9,
  resonanceMin:0, resonanceMax:1,
  turboEqHighMaxDb:2,          // high-shelf boost allowed on forced-induction engines (NA: +9 dB)
  turboEQLowMaxDb:6,
  maxCutoffScale:1.26,         // absolute low-pass multiplier ceiling (straight-pipe) for NA engines
  minCutoffScale:.8,
  turboCutoffCeilingScale:1.08, // turbo low-pass ceiling: at most 3800 Hz × 1.08 = 4104 Hz
  minLevel:.8, maxLevel:1.5,
  maxDrive:1.55, maxPop:1.9,
  resonanceHzMin:110, resonanceHzSpan:170,   // 110–280 Hz muffler/header resonance
  resonanceQMin:1, resonanceQSpan:5,          // 1–6
  maxResonanceDb:6,
});
export const MUFFLER_PRESETS=Object.freeze({
  stock:Object.freeze({id:'stock',level:1,cutoff:1,drive:1,pop:1,resonance:0,eqLow:0,eqMid:0,eqHigh:0}),
  sport:Object.freeze({id:'sport',level:1.12,cutoff:1.1,drive:1.08,pop:1.25,resonance:.28,eqLow:.5,eqMid:1.5,eqHigh:1}),
  titanium:Object.freeze({id:'titanium',level:1.2,cutoff:1.17,drive:1.12,pop:1.35,resonance:.5,eqLow:-.5,eqMid:2,eqHigh:2.5}),
  straight:Object.freeze({id:'straight',level:1.32,cutoff:1.24,drive:1.2,pop:1.6,resonance:.22,eqLow:1,eqMid:1,eqHigh:3}),
});
export const MUFFLER_DEFAULTS=Object.freeze({preset:'stock',eqLow:0,eqMid:0,eqHigh:0,resonance:0});
export const MUFFLER_BANDS=Object.freeze({lowHz:140,midHz:750,highHz:3600});
// Preset baseline for the EQ/resonance sliders when the user picks a muffler.
export function mufflerPresetValues(id){
  const p=MUFFLER_PRESETS[id]||MUFFLER_PRESETS.stock;
  return {preset:p.id,eqLow:p.eqLow,eqMid:p.eqMid,eqHigh:p.eqHigh,resonance:p.resonance};
}
// Shortest state for storage: preset + the user's EQ/resonance values (already absolute dB).
export function normalizeMuffler(input={}){
  const preset=MUFFLER_PRESET_IDS.includes(input?.preset)?input.preset:'stock';
  const c=(v,f,lo,hi)=>{const n=Number.isFinite(+v)?+v:f;return +Math.max(lo,Math.min(hi,n)).toFixed(2);};
  return {preset,
    eqLow:c(input?.eqLow,MUFFLER_DEFAULTS.eqLow,MUFFLER_LIMITS.eqDbMin,MUFFLER_LIMITS.eqDbMax),
    eqMid:c(input?.eqMid,MUFFLER_DEFAULTS.eqMid,MUFFLER_LIMITS.eqDbMin,MUFFLER_LIMITS.eqDbMax),
    eqHigh:c(input?.eqHigh,MUFFLER_DEFAULTS.eqHigh,MUFFLER_LIMITS.eqDbMin,MUFFLER_LIMITS.eqDbMax),
    resonance:c(input?.resonance,MUFFLER_DEFAULTS.resonance,MUFFLER_LIMITS.resonanceMin,MUFFLER_LIMITS.resonanceMax)};
}
