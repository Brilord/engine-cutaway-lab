// 모듈: audio/model — 책임: 엔진 지오메트리+상태→배기 파형/고조파/합성 파라미터(순수). 의존: core만. 공개: 이 파일. 테스트: tests/audio-model.test.js
// 공개 계약(안정): 내부 파일 구성이 바뀌어도 아래 이름은 유지한다. (v3.11.0 audioModel.js와 동일 33개 + v3.13.0 audioTelemetryInput = 34개)
export {MAX_HARMONICS,REFERENCE_RPM,engineHasDieselNote,eventsPerRevolution,cycleFrequency,firingFrequency,cycleDegrees,firingSchedule,bankPattern,toneProfile} from './firing.js';
export {exhaustSamples,exhaustHarmonics,harmonicSpectrum,richExhaustSamples,richExhaustHarmonics} from './waveform.js';
export {EXHAUST_PRESETS,EXHAUST_TUNING_DEFAULTS,exhaustTuning,exhaustCharacter,EXHAUST_ROOMS,EXHAUST_SPACE_DEFAULTS,exhaustSpace} from './character.js';
export {shiftCutEvent,idleLope,softClip,blowOffEvent,masterGain} from './events.js';
export {popTraits,overrunPopEvent,antiLagEvent,ANTILAG_LIMITS,turboBlowOffEvent,BOV_LIMITS} from './pops.js';
export {AUDIO_MIX,formantBands,bandpassMagnitude,exhaustBandEnergy,audioAudibility} from './mix.js';
export {audioActive,audioParams,audioTelemetryInput} from './params.js';
export {TURBO_AUDIO,isForcedInductionEngine,FORCED_INDUCTION_TYPES} from './turboTone.js';
export {MUFFLER_PRESET_IDS,MUFFLER_LIMITS,MUFFLER_PRESETS,MUFFLER_DEFAULTS,MUFFLER_BANDS,normalizeMuffler,mufflerPresetValues,mufflerTuning,turboCutoffCeiling} from './muffler.js';
