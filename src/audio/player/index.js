// Module: audio/player — public barrel for the WebAudio engine player.
// Responsibility: build the procedural exhaust/inverter graph and apply pure-model parameters.
// Depends on: core (indirect), audio/model, platform/storage (via prefs), browser WebAudio.
// Public API: EngineAudio. Tests: tests/audio-model.test.js, tests/v3130-bugs-detail.test.js, tests/v3140-bugs.test.js.
export {EngineAudio} from './EngineAudio.js';
