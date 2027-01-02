// Module: audio/model/turboTone — v4.4.0 forced-induction tone budget (pure). Shared by params/waveform/pops/player.
// User issue: "for some turbo engines the engine sound is so high pitch can you fix this issue".
// v3.x mapped turbine speed straight into a piercing 2.8–3 kHz sine whistle (300 + shaftRPM*0.018, ceiling 6,200 Hz)
// and let turbo exhaust (high-rev F1 V6T, rotary 13B, V12/W16) run through the full bright cutoff/howl/sheen path.
// v4.4.0 keeps the same physics inputs but lowers the whistle ceiling/slope/gain, adds a warm band-passed spool
// whoosh, rolls off the upper exhaust harmonics and applies a warmer low-pass/howl trim + low-mid body lift.
import {baselineInduction} from '../../core/data/engineOperatingProfiles.js';
export const FORCED_INDUCTION_TYPES=Object.freeze(['single','twin','sequential','quad','roots','screw','centrifugal']);
export const TURBO_AUDIO=Object.freeze({
  // turbo/supercharger whistle (sine) — was base 300 Hz, .018 Hz per shaft rpm, ceiling 6200 Hz, gain .05 (ceiling .11)
  whistleBaseHz:180,
  whistleRpmScale:.0042,
  whistleMaxHz:1150,
  whistleBaseGain:.018,
  whistleGainCeiling:.04,
  // warm spool air whoosh (band-passed noise) layered under the whistle
  spoolHz:620,
  spoolMaxHz:900,
  spoolGain:.05,
  // warm exhaust: lower low-pass scale/ceiling, softer howl and high-order sheen, stronger low-mid body
  cutoffScale:0.7,
  cutoffCeilingHz:3800,
  howlScale:.55,
  sheenScale:.45,
  lowBodyBoost:1.22,
  punchBoost:1.15,
  // rich-exhaust harmonic roll-off above the 20th order for built-in forced-induction engines
  harmonicRolloffHz:3000,
  harmonicRolloffStart:24,
  harmonicRolloffPower:0.3,
  // blow-off valve / flutter band (was 1500 Hz high-pass hiss + 620–1140 Hz cracks)
  bovWhooshHz:720,
  bovFlutterMinHz:420,
  bovFlutterMaxHz:900,
});
// True when the engine is a built-in/custom forced-induction design (stock vehicles, custom builds, hybrid/operating presets).
// A generic engine with a runtime turbo chosen in the UI is handled separately via input.turboOn / boost in params.js.
export function isForcedInductionEngine(engine){
 try{
  const direct=engine?.vehicleProfile?.induction||engine?.boostConfig?.type;
  const type=direct||(engine&&!engine.ev?baselineInduction(engine).type:'none');
  return FORCED_INDUCTION_TYPES.includes(type);
 }catch{return false;}
}
