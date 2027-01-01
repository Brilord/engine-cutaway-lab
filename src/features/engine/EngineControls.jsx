// Module: features/engine/EngineControls — public barrel for engine console controls (kept import path for callers).
// v3.20.0: split into constants/HybridPanel/Accelerator/SpecPanel/FuelPanel/TurboControls/CustomBuilder; Icon moved to features/shared.
export {fmt,PHASE,TABS} from './constants.js';
export {Icon} from '../shared/Icon.jsx';
export {Gauge} from '../cluster/AnalogCluster.jsx';
export {HybridPanel} from './HybridPanel.jsx';
export {Accelerator} from './Accelerator.jsx';
export {SpecPanel} from './SpecPanel.jsx';
export {FuelPanel} from './FuelPanel.jsx';
export {TurboControls} from './TurboControls.jsx';
export {CustomBuilder} from './CustomBuilder.jsx';
