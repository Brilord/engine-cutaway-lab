// v3.12.0 shim — runtime.js was split into src/platform/{clock.js,keyboard.js} (see ARCHITECTURE.md).
export {FIXED_STEP,advanceClock,startSimulationClock} from './platform/clock.js';
export {bindDrivingKeys} from './platform/keyboard.js';
